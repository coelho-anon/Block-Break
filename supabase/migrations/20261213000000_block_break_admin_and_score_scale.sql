-- Block Break: painel administrativo do leaderboard e ajuste de escala legado.
-- Execute no SQL Editor do Supabase. Pode ser executada novamente sem reaplicar a conversão.

-- 1) Normaliza uma única vez as pontuações já existentes (escala antiga -> escala atual /10).
create table if not exists public.block_break_data_migrations (
  migration_key text primary key,
  applied_at timestamptz not null default now()
);
revoke all on public.block_break_data_migrations from anon, authenticated;

do $$
begin
  if not exists (
    select 1 from public.block_break_data_migrations
    where migration_key = 'score_scale_divide_by_10_v1'
  ) then
    update public.block_break_leaderboard as lb
    set
      score = greatest(0, round(lb.score::numeric / 10)::bigint),
      score_events = coalesce((
        select jsonb_agg(
          case
            when jsonb_typeof(item.event) = 'object' and item.event ? 's'
              and (item.event->>'s') ~ '^-?[0-9]+([.][0-9]+)?$'
            then jsonb_set(
              item.event,
              '{s}',
              to_jsonb(round((item.event->>'s')::numeric / 10)),
              false
            )
            else item.event
          end
          order by item.ordinality
        )
        from jsonb_array_elements(coalesce(lb.score_events, '[]'::jsonb))
          with ordinality as item(event, ordinality)
      ), '[]'::jsonb)
    where lb.score > 0;

    insert into public.block_break_data_migrations(migration_key)
    values ('score_scale_divide_by_10_v1');
  end if;
end $$;

-- 2) Lista privada de administradores. A conta precisa existir em Supabase Auth.
create table if not exists public.block_break_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.block_break_admins enable row level security;
revoke all on public.block_break_admins from anon, authenticated;

create or replace function public.is_block_break_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.block_break_admins
    where user_id = auth.uid()
  );
$$;
revoke all on function public.is_block_break_admin() from public;
grant execute on function public.is_block_break_admin() to authenticated;

-- Administradores autenticados podem alterar apelido/pontuação e excluir entradas.
drop policy if exists "Block Break admins can update leaderboard" on public.block_break_leaderboard;
create policy "Block Break admins can update leaderboard"
  on public.block_break_leaderboard
  for update to authenticated
  using (public.is_block_break_admin())
  with check (public.is_block_break_admin());

drop policy if exists "Block Break admins can delete leaderboard" on public.block_break_leaderboard;
create policy "Block Break admins can delete leaderboard"
  on public.block_break_leaderboard
  for delete to authenticated
  using (public.is_block_break_admin());

grant update (nickname, score) on public.block_break_leaderboard to authenticated;
grant delete on public.block_break_leaderboard to authenticated;

-- Bloqueio básico também no banco: o filtro do navegador pode ser contornado
-- por chamadas diretas à API, então apelidos explícitos são barrados aqui.
create or replace function public.block_break_reject_offensive_nickname()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $
declare
  normalized text;
begin
  normalized := lower(regexp_replace(coalesce(new.nickname, ''), '[^[:alnum:]]+', ' ', 'g'));
  if normalized ~ '(^| )(cu|buceta|caralho|corno|fdp|filhadaputa|merda|piranha|porra|puta|puto|bosta|viado|nigger|nigga|macaco|macaca|macacos|macacas)($| )' then
    raise exception 'Apelido não permitido para o leaderboard.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$;

drop trigger if exists block_break_nickname_moderation on public.block_break_leaderboard;
create trigger block_break_nickname_moderation
before insert or update of nickname on public.block_break_leaderboard
for each row execute function public.block_break_reject_offensive_nickname();


-- Depois de criar sua conta em Authentication > Users, execute no SQL Editor:
-- insert into public.block_break_admins(user_id)
-- select id from auth.users where email = 'SEU_EMAIL_DE_LOGIN'
-- on conflict (user_id) do nothing;
