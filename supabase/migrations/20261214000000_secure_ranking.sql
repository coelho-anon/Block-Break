-- Fruit Break: ranking seguro.
-- COMO USAR: abra o Supabase > SQL Editor > New query, cole TUDO e clique em Run. Pode rodar mais de uma vez.
-- Veja o passo a passo completo em INSTRUCOES_SUPABASE.md.
--
-- O que muda:
--  1. Ninguém (anon/authenticated) escreve direto na tabela: INSERT/UPDATE/DELETE são revogados.
--  2. Toda gravação passa por bb_submit_score(), que valida: dono (segredo do aparelho), nome, teto de
--     pontuação, coerência dos eventos, frequência e a regra "só substitui se for maior".
--  3. A chave do dono (secret_hash) nunca é exposta; o player_id também deixa de ser público.
--  4. Leitura do ranking, posição exata do jogador e escolha de rivais passam por funções leves
--     (antes o jogo baixava 1000 linhas com os eventos de cada uma a cada consulta).

------------------------------------------------------------------------------------------------------
-- 1) Colunas, índices e limpeza de duplicados
------------------------------------------------------------------------------------------------------
alter table public.block_break_leaderboard
  add column if not exists secret_hash text,
  add column if not exists last_submit_at timestamptz;

-- Mantém só a maior pontuação de cada player_id (necessário para o índice único abaixo).
with ranked as (
  select id, row_number() over (partition by player_id order by score desc, created_at desc, id desc) as pos
  from public.block_break_leaderboard
  where player_id is not null
)
delete from public.block_break_leaderboard t using ranked r where t.id = r.id and r.pos > 1;

create unique index if not exists block_break_leaderboard_player_uidx
  on public.block_break_leaderboard (player_id);
create index if not exists block_break_leaderboard_rank_idx
  on public.block_break_leaderboard (score desc, created_at asc, id asc);
create index if not exists block_break_leaderboard_submit_idx
  on public.block_break_leaderboard (last_submit_at);

-- Teto de pontuação e de eventos também no banco (NOT VALID: não reclama de linhas antigas, só vale para novas).
alter table public.block_break_leaderboard drop constraint if exists block_break_score_cap;
alter table public.block_break_leaderboard
  add constraint block_break_score_cap check (score between 0 and 300000) not valid;
alter table public.block_break_leaderboard drop constraint if exists block_break_events_len;
alter table public.block_break_leaderboard
  add constraint block_break_events_len check (jsonb_array_length(score_events) <= 600) not valid;

------------------------------------------------------------------------------------------------------
-- 2) Fecha a tabela: leitura só das colunas públicas, nenhuma escrita direta
------------------------------------------------------------------------------------------------------
drop policy if exists "Public can submit Block Break scores" on public.block_break_leaderboard;
drop policy if exists "Public can update Block Break player scores" on public.block_break_leaderboard;
drop policy if exists "Public can read Block Break ranking" on public.block_break_leaderboard;
create policy "Public can read Block Break ranking"
  on public.block_break_leaderboard for select to anon, authenticated using (true);

revoke all on table public.block_break_leaderboard from anon, authenticated;
grant select (id, nickname, score, created_at, match_id, score_events, duration_seconds)
  on public.block_break_leaderboard to anon, authenticated;
revoke all on sequence public.block_break_leaderboard_id_seq from anon, authenticated;

------------------------------------------------------------------------------------------------------
-- 3) Funções (rodam com permissão do dono da tabela; o público só pode executá-las)
------------------------------------------------------------------------------------------------------

-- Normaliza e valida o nome. Devolve NULL se for inválido.
create or replace function public.bb_clean_nickname(p_nick text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case
    when n is null then null
    when char_length(n) < 2 or char_length(n) > 12 then null
    when n ~ '[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]' then null
    when n ~ '[<>&"''`\\]' then null
    else n end
  from (select btrim(regexp_replace(coalesce(p_nick, ''), '\s+', ' ', 'g')) as n) s
$$;

-- Grava (ou atualiza) a pontuação do jogador. Única porta de entrada de escrita.
create or replace function public.bb_submit_score(
  p_player_id uuid, p_secret text, p_nickname text, p_score bigint,
  p_match_id uuid, p_events jsonb, p_duration integer default 60)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c_max_score  constant bigint   := 300000;           -- teto de pontos em 1 minuto (ajuste aqui se o jogo mudar)
  c_max_bonus  constant bigint   := 3000;             -- bônus da contagem final (frutas/especiais/maior grupo)
  c_max_events constant integer  := 600;
  c_min_gap    constant interval := interval '40 seconds';  -- uma partida dura 1 minuto
  c_max_writes constant integer  := 1500;             -- gravações por minuto no jogo inteiro (proteção contra enxurrada)
  v_nick text; v_hash text; v_events jsonb; v_bad boolean; v_last numeric;
  r public.block_break_leaderboard%rowtype;
  v_improved boolean := false; v_rank bigint; v_total bigint;
begin
  if p_player_id is null or p_secret is null or char_length(p_secret) not between 32 and 128 then
    return jsonb_build_object('ok', false, 'error', 'bad_identity'); end if;
  v_nick := public.bb_clean_nickname(p_nickname);
  if v_nick is null then return jsonb_build_object('ok', false, 'error', 'bad_nickname'); end if;
  if p_score is null or p_score < 0 or p_score > c_max_score then
    return jsonb_build_object('ok', false, 'error', 'bad_score'); end if;
  if p_duration is distinct from 60 or p_match_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_match'); end if;

  v_events := coalesce(p_events, '[]'::jsonb);
  if jsonb_typeof(v_events) <> 'array' or jsonb_array_length(v_events) > c_max_events then
    return jsonb_build_object('ok', false, 'error', 'bad_events'); end if;
  begin
    -- tempos entre 0 e 31 s, pontos que só sobem e nunca passam do total final
    select coalesce(bool_or(not ok), false) into v_bad from (
      select (t between 0 and 61 and s >= 0 and s <= p_score
              and t >= coalesce(lag(t) over w, 0) and s >= coalesce(lag(s) over w, 0)) as ok
      from (select (e->>'t')::numeric as t, (e->>'s')::numeric as s, ord
            from jsonb_array_elements(v_events) with ordinality as x(e, ord)) q
      window w as (order by ord)) z;
    if jsonb_array_length(v_events) > 0 then v_last := (v_events -> -1 ->> 's')::numeric; else v_last := 0; end if;
  exception when others then v_bad := true;
  end;
  -- o total final = último evento + bônus da contagem; sem eventos só vale 0 a 2000 (bônus)
  if v_bad or p_score - v_last > c_max_bonus or p_score < v_last then
    return jsonb_build_object('ok', false, 'error', 'bad_events'); end if;

  if (select count(*) from public.block_break_leaderboard where last_submit_at > now() - interval '1 minute') >= c_max_writes then
    return jsonb_build_object('ok', false, 'error', 'busy'); end if;

  v_hash := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  select * into r from public.block_break_leaderboard where player_id = p_player_id for update;
  begin
    if found then
      if r.secret_hash is not null and r.secret_hash <> v_hash then
        return jsonb_build_object('ok', false, 'error', 'not_owner'); end if;
      if r.last_submit_at is not null and r.last_submit_at > now() - c_min_gap then
        return jsonb_build_object('ok', false, 'error', 'too_fast'); end if;
      v_improved := p_score > r.score;
      update public.block_break_leaderboard set
        nickname = v_nick, secret_hash = v_hash, last_submit_at = now(),
        score = case when v_improved then p_score else score end,
        match_id = case when v_improved then p_match_id else match_id end,
        score_events = case when v_improved then v_events else score_events end,
        duration_seconds = case when v_improved then 60 else duration_seconds end,
        created_at = case when v_improved then now() else created_at end
      where id = r.id;
    else
      v_improved := true;
      insert into public.block_break_leaderboard
        (nickname, score, player_id, match_id, score_events, duration_seconds, secret_hash, last_submit_at)
      values (v_nick, p_score, p_player_id, p_match_id, v_events, 60, v_hash, now());
    end if;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'conflict');
  end;

  select * into r from public.block_break_leaderboard where player_id = p_player_id;
  select 1 + count(*) into v_rank from public.block_break_leaderboard t
    where t.score > r.score or (t.score = r.score and (t.created_at, t.id) < (r.created_at, r.id));
  select count(*) into v_total from public.block_break_leaderboard;
  return jsonb_build_object('ok', true, 'improved', v_improved, 'score', r.score,
                            'nickname', r.nickname, 'rank', v_rank, 'total', v_total);
end $$;

-- Troca de nome (só o dono do aparelho).
create or replace function public.bb_rename(p_player_id uuid, p_secret text, p_nickname text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_nick text; v_hash text; r public.block_break_leaderboard%rowtype;
begin
  if p_player_id is null or p_secret is null or char_length(p_secret) not between 32 and 128 then
    return jsonb_build_object('ok', false, 'error', 'bad_identity'); end if;
  v_nick := public.bb_clean_nickname(p_nickname);
  if v_nick is null then return jsonb_build_object('ok', false, 'error', 'bad_nickname'); end if;
  v_hash := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  select * into r from public.block_break_leaderboard where player_id = p_player_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_record'); end if;
  if r.secret_hash is not null and r.secret_hash <> v_hash then
    return jsonb_build_object('ok', false, 'error', 'not_owner'); end if;
  update public.block_break_leaderboard set nickname = v_nick, secret_hash = v_hash where id = r.id;
  return jsonb_build_object('ok', true, 'nickname', v_nick);
end $$;

-- Ranking: total de jogadores, posição EXATA do jogador, top N e vizinhos quando ele está fora do top.
create or replace function public.bb_get_ranking(p_player_id uuid default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 200);
  v_total bigint; v_rank bigint; v_off integer; r public.block_break_leaderboard%rowtype;
  v_top jsonb; v_around jsonb; v_me jsonb;
begin
  select count(*) into v_total from public.block_break_leaderboard;
  if p_player_id is not null then
    select * into r from public.block_break_leaderboard where player_id = p_player_id;
    if found then
      select 1 + count(*) into v_rank from public.block_break_leaderboard t
        where t.score > r.score or (t.score = r.score and (t.created_at, t.id) < (r.created_at, r.id));
      v_me := jsonb_build_object('rank', v_rank, 'nickname', r.nickname, 'score', r.score);
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('rank', rn, 'nickname', nickname, 'score', score,
                                               'me', (player_id is not null and player_id = p_player_id)) order by rn), '[]'::jsonb)
    into v_top
  from (select nickname, score, player_id,
               row_number() over (order by score desc, created_at asc, id asc) as rn
        from public.block_break_leaderboard order by score desc, created_at asc, id asc limit v_limit) x;

  v_around := '[]'::jsonb;
  if v_rank is not null and v_rank > v_limit then
    v_off := greatest(v_rank - 4, 0);
    select coalesce(jsonb_agg(jsonb_build_object('rank', v_off + rn, 'nickname', nickname, 'score', score,
                                                 'me', (player_id is not null and player_id = p_player_id)) order by rn), '[]'::jsonb)
      into v_around
    from (select nickname, score, player_id,
                 row_number() over (order by score desc, created_at asc, id asc) as rn
          from (select * from public.block_break_leaderboard
                order by score desc, created_at asc, id asc offset v_off limit 7) s) x;
  end if;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'me', v_me, 'top', v_top, 'around', v_around);
end $$;

-- Candidatos a rival: os mais próximos da pontuação-alvo (metade acima, metade abaixo), já com a posição de cada um.
-- Se p_nickname vier preenchido (revanche), devolve só aquele jogador.
create or replace function public.bb_get_rivals(
  p_player_id uuid, p_target bigint default 0, p_nickname text default null, p_limit integer default 12)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_n integer := least(greatest(coalesce(p_limit, 12), 1), 30);
  v_t bigint; v_out jsonb;
begin
  -- alvo 0/nulo = "perto do meu recorde" (ou perto de zero, se o jogador ainda não tem registro)
  v_t := coalesce(nullif(p_target, 0), (select score from public.block_break_leaderboard where player_id = p_player_id), 0);
  with cand as (
    select * from (
      select id, nickname, score, created_at, score_events from public.block_break_leaderboard
      where player_id is distinct from p_player_id and p_nickname is null and score >= v_t
      order by score asc, id asc limit v_n) up
    union all
    select * from (
      select id, nickname, score, created_at, score_events from public.block_break_leaderboard
      where player_id is distinct from p_player_id and p_nickname is null and score < v_t
      order by score desc, id asc limit v_n) down
    union all
    select * from (
      select id, nickname, score, created_at, score_events from public.block_break_leaderboard
      where player_id is distinct from p_player_id and p_nickname is not null and nickname = p_nickname
      order by score desc, id asc limit 1) byname
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'nickname', c.nickname, 'score', c.score, 'score_events', c.score_events,
      'rank', (select 1 + count(*) from public.block_break_leaderboard t
               where t.score > c.score or (t.score = c.score and (t.created_at, t.id) < (c.created_at, c.id))))), '[]'::jsonb)
    into v_out from cand c;
  return v_out;
end $$;

-- Só estas funções ficam abertas ao público (o resto da tabela está fechado).
revoke all on function public.bb_clean_nickname(text) from public, anon, authenticated;
revoke all on function public.bb_submit_score(uuid, text, text, bigint, uuid, jsonb, integer) from public;
revoke all on function public.bb_rename(uuid, text, text) from public;
revoke all on function public.bb_get_ranking(uuid, integer) from public;
revoke all on function public.bb_get_rivals(uuid, bigint, text, integer) from public;
grant execute on function public.bb_submit_score(uuid, text, text, bigint, uuid, jsonb, integer) to anon, authenticated;
grant execute on function public.bb_rename(uuid, text, text) to anon, authenticated;
grant execute on function public.bb_get_ranking(uuid, integer) to anon, authenticated;
grant execute on function public.bb_get_rivals(uuid, bigint, text, integer) to anon, authenticated;

notify pgrst, 'reload schema';

------------------------------------------------------------------------------------------------------
-- OPCIONAL (rode separado, só se quiser): limpeza antes do lançamento
------------------------------------------------------------------------------------------------------
-- A) Apagar TODOS os registros e começar o ranking do zero (OBRIGATÓRIO ao passar de 30 s para 1 minuto: as pontuações antigas não são comparáveis):
--    delete from public.block_break_leaderboard;
-- B) Manter os registros atuais, mas impedir que alguém "assuma" um player_id antigo:
--    update public.block_break_leaderboard set secret_hash = 'travado-' || gen_random_uuid()::text where secret_hash is null;
-- C) Remover pontuações impossíveis:
--    delete from public.block_break_leaderboard where score > 300000;
-- D) Remover um trapaceiro pelo nome:
--    delete from public.block_break_leaderboard where nickname = 'NomeDoTrapaceiro';
