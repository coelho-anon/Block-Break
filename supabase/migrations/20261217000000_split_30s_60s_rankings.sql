-- Separa os rankings de 30s e 60s sem apagar os registros existentes.
-- A API antiga (CrazyGames) continua consultando apenas 30s.
-- A API v2 (GitHub Pages) consulta a duração informada pelo jogo.

drop index if exists public.block_break_leaderboard_player_uidx;
create unique index if not exists block_break_leaderboard_player_duration_uidx
  on public.block_break_leaderboard (player_id, duration_seconds);

-- Grava uma melhor pontuação independente para cada duração.
create or replace function public.bb_submit_score(
  p_player_id uuid, p_secret text, p_nickname text, p_score bigint,
  p_match_id uuid, p_events jsonb, p_duration integer default 60)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c_max_score constant bigint := 300000;
  c_max_bonus constant bigint := 3000;
  c_max_events constant integer := 600;
  c_min_gap constant interval := interval '40 seconds';
  c_max_writes constant integer := 1500;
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
  if p_duration is null or p_duration not in (30, 60) or p_match_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_match'); end if;

  v_events := coalesce(p_events, '[]'::jsonb);
  if jsonb_typeof(v_events) <> 'array' or jsonb_array_length(v_events) > c_max_events then
    return jsonb_build_object('ok', false, 'error', 'bad_events'); end if;
  begin
    select coalesce(bool_or(not ok), false) into v_bad from (
      select (t between 0 and p_duration + 1 and s >= 0 and s <= p_score
              and t >= coalesce(lag(t) over w, 0) and s >= coalesce(lag(s) over w, 0)) as ok
      from (select (e->>'t')::numeric as t, (e->>'s')::numeric as s, ord
            from jsonb_array_elements(v_events) with ordinality as x(e, ord)) q
      window w as (order by ord)) z;
    if jsonb_array_length(v_events) > 0 then
      v_last := (v_events -> -1 ->> 's')::numeric;
    else
      v_last := 0;
    end if;
  exception when others then
    v_bad := true;
  end;
  if v_bad or p_score - v_last > c_max_bonus or p_score < v_last then
    return jsonb_build_object('ok', false, 'error', 'bad_events'); end if;

  if (select count(*) from public.block_break_leaderboard
      where last_submit_at > now() - interval '1 minute') >= c_max_writes then
    return jsonb_build_object('ok', false, 'error', 'busy'); end if;

  v_hash := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  select * into r from public.block_break_leaderboard
    where player_id = p_player_id and duration_seconds = p_duration for update;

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
        duration_seconds = p_duration,
        created_at = case when v_improved then now() else created_at end
      where id = r.id;
    else
      v_improved := true;
      insert into public.block_break_leaderboard
        (nickname, score, player_id, match_id, score_events, duration_seconds, secret_hash, last_submit_at)
      values (v_nick, p_score, p_player_id, p_match_id, v_events, p_duration, v_hash, now());
    end if;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'conflict');
  end;

  select * into r from public.block_break_leaderboard
    where player_id = p_player_id and duration_seconds = p_duration;
  select 1 + count(*) into v_rank from public.block_break_leaderboard t
    where t.duration_seconds = p_duration
      and (t.score > r.score or (t.score = r.score and (t.created_at, t.id) < (r.created_at, r.id)));
  select count(*) into v_total from public.block_break_leaderboard where duration_seconds = p_duration;
  return jsonb_build_object('ok', true, 'improved', v_improved, 'score', r.score,
                            'nickname', r.nickname, 'rank', v_rank, 'total', v_total);
end $$;

-- Nome continua sincronizado entre os dois registros do mesmo jogador.
create or replace function public.bb_rename(p_player_id uuid, p_secret text, p_nickname text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_nick text; v_hash text; r public.block_break_leaderboard%rowtype;
begin
  if p_player_id is null or p_secret is null or char_length(p_secret) not between 32 and 128 then
    return jsonb_build_object('ok', false, 'error', 'bad_identity'); end if;
  v_nick := public.bb_clean_nickname(p_nickname);
  if v_nick is null then return jsonb_build_object('ok', false, 'error', 'bad_nickname'); end if;
  v_hash := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  select * into r from public.block_break_leaderboard where player_id = p_player_id limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_record'); end if;
  if r.secret_hash is not null and r.secret_hash <> v_hash then
    return jsonb_build_object('ok', false, 'error', 'not_owner'); end if;
  update public.block_break_leaderboard set nickname = v_nick, secret_hash = v_hash
    where player_id = p_player_id;
  return jsonb_build_object('ok', true, 'nickname', v_nick);
end $$;

-- Endpoint novo: GitHub Pages consulta 60s (ou a duração solicitada).
create or replace function public.bb_get_ranking_v2(p_player_id uuid default null, p_limit integer default 100, p_duration integer default 60)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 200);
  v_total bigint; v_rank bigint; v_off integer; r public.block_break_leaderboard%rowtype;
  v_top jsonb; v_around jsonb; v_me jsonb;
begin
  if p_duration is null or p_duration not in (30, 60) then
    return jsonb_build_object('total', 0, 'limit', v_limit, 'me', null, 'top', '[]'::jsonb, 'around', '[]'::jsonb);
  end if;
  select count(*) into v_total from public.block_break_leaderboard where duration_seconds = p_duration;
  if p_player_id is not null then
    select * into r from public.block_break_leaderboard
      where player_id = p_player_id and duration_seconds = p_duration;
    if found then
      select 1 + count(*) into v_rank from public.block_break_leaderboard t
        where t.duration_seconds = p_duration
          and (t.score > r.score or (t.score = r.score and (t.created_at, t.id) < (r.created_at, r.id)));
      v_me := jsonb_build_object('rank', v_rank, 'nickname', r.nickname, 'score', r.score);
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('rank', rn, 'nickname', nickname, 'score', score,
    'me', (player_id is not null and player_id = p_player_id)) order by rn), '[]'::jsonb)
    into v_top
  from (select nickname, score, player_id,
    row_number() over (order by score desc, created_at asc, id asc) as rn
    from public.block_break_leaderboard where duration_seconds = p_duration
    order by score desc, created_at asc, id asc limit v_limit) x;
  v_around := '[]'::jsonb;
  if v_rank is not null and v_rank > v_limit then
    v_off := greatest(v_rank - 4, 0);
    select coalesce(jsonb_agg(jsonb_build_object('rank', v_off + rn, 'nickname', nickname, 'score', score,
      'me', (player_id is not null and player_id = p_player_id)) order by rn), '[]'::jsonb)
      into v_around
    from (select nickname, score, player_id,
      row_number() over (order by score desc, created_at asc, id asc) as rn
      from (select * from public.block_break_leaderboard where duration_seconds = p_duration
        order by score desc, created_at asc, id asc offset v_off limit 7) s) x;
  end if;
  return jsonb_build_object('total', v_total, 'limit', v_limit, 'me', v_me, 'top', v_top, 'around', v_around);
end $$;

-- Endpoint legado: CrazyGames recebe exclusivamente o ranking de 30 segundos.
create or replace function public.bb_get_ranking(p_player_id uuid default null, p_limit integer default 100)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select public.bb_get_ranking_v2(p_player_id, p_limit, 30)
$$;

create or replace function public.bb_get_rivals_v2(
  p_player_id uuid, p_target bigint default 0, p_nickname text default null,
  p_limit integer default 12, p_duration integer default 60)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_n integer := least(greatest(coalesce(p_limit, 12), 1), 30);
  v_t bigint; v_out jsonb;
begin
  if p_duration is null or p_duration not in (30, 60) then return '[]'::jsonb; end if;
  v_t := coalesce(nullif(p_target, 0),
    (select score from public.block_break_leaderboard
     where player_id = p_player_id and duration_seconds = p_duration), 0);
  with cand as (
    select * from (
      select id, nickname, score, created_at, score_events from public.block_break_leaderboard
      where duration_seconds = p_duration and player_id is distinct from p_player_id
        and p_nickname is null and score >= v_t
      order by score asc, id asc limit v_n
    ) up
    union all
    select * from (
      select id, nickname, score, created_at, score_events from public.block_break_leaderboard
      where duration_seconds = p_duration and player_id is distinct from p_player_id
        and p_nickname is null and score < v_t
      order by score desc, id asc limit v_n
    ) down
    union all
    select * from (
      select id, nickname, score, created_at, score_events from public.block_break_leaderboard
      where duration_seconds = p_duration and player_id is distinct from p_player_id
        and p_nickname is not null and nickname = p_nickname
      order by score desc, id asc limit 1
    ) byname
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'nickname', c.nickname, 'score', c.score, 'score_events', c.score_events,
    'rank', (select 1 + count(*) from public.block_break_leaderboard t
      where t.duration_seconds = p_duration
        and (t.score > c.score or (t.score = c.score and (t.created_at, t.id) < (c.created_at, c.id))))
  )), '[]'::jsonb) into v_out from cand c;
  return v_out;
end $$;

-- Endpoint legado: rivais somente do ranking de 30 segundos.
create or replace function public.bb_get_rivals(
  p_player_id uuid, p_target bigint default 0, p_nickname text default null, p_limit integer default 12)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select public.bb_get_rivals_v2(p_player_id, p_target, p_nickname, p_limit, 30)
$$;

revoke all on function public.bb_submit_score(uuid, text, text, bigint, uuid, jsonb, integer) from public;
revoke all on function public.bb_get_ranking_v2(uuid, integer, integer) from public;
revoke all on function public.bb_get_rivals_v2(uuid, bigint, text, integer, integer) from public;
grant execute on function public.bb_submit_score(uuid, text, text, bigint, uuid, jsonb, integer) to anon, authenticated;
grant execute on function public.bb_get_ranking(uuid, integer) to anon, authenticated;
grant execute on function public.bb_get_ranking_v2(uuid, integer, integer) to anon, authenticated;
grant execute on function public.bb_get_rivals(uuid, bigint, text, integer) to anon, authenticated;
grant execute on function public.bb_get_rivals_v2(uuid, bigint, text, integer, integer) to anon, authenticated;

notify pgrst, 'reload schema';
