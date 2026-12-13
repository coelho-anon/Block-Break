-- Block Break: um único registro por jogador, mantendo a melhor pontuação.
-- Execute no SQL Editor do projeto Supabase antes de publicar a versão do jogo.

-- Remove registros duplicados antigos: conserva a maior pontuação de cada player_id.
with ranked as (
  select id,
         row_number() over (
           partition by player_id
           order by score desc, created_at desc, id desc
         ) as position
  from public.block_break_leaderboard
  where player_id is not null
)
delete from public.block_break_leaderboard as scores
using ranked
where scores.id = ranked.id
  and ranked.position > 1;

-- Restrição UNIQUE explícita para garantir um único registro por jogador.
-- O código atual salva por consulta + PATCH/INSERT, mas a constraint também
-- protege contra duplicações concorrentes e permite futuros upserts.
drop index if exists public.block_break_leaderboard_player_unique;
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.block_break_leaderboard'::regclass
      and conname = 'block_break_leaderboard_player_unique'
  ) then
    alter table public.block_break_leaderboard
      add constraint block_break_leaderboard_player_unique unique (player_id);
  end if;
end $$;

-- O cliente pode atualizar o registro existente para refletir o nome atual
-- e substituir a pontuação somente quando for melhor (regra aplicada pelo jogo).
drop policy if exists "Public can update Block Break player scores"
  on public.block_break_leaderboard;

create policy "Public can update Block Break player scores"
  on public.block_break_leaderboard
  for update to anon, authenticated
  using (player_id is not null)
  with check (
    player_id is not null
    and char_length(nickname) between 2 and 12
    and score >= 0
  );

grant update (nickname, score, match_id, score_events, duration_seconds, created_at)
  on public.block_break_leaderboard to anon, authenticated;

-- Atualiza o cache de metadados do PostgREST após a alteração do schema.
notify pgrst, 'reload schema';
