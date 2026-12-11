-- Block Break: histórico de partidas, ritmo do rival e base segura para desafios.
-- Execute depois de 20261211000000_block_break_leaderboard.sql.

alter table public.block_break_leaderboard
  add column if not exists player_id uuid,
  add column if not exists match_id uuid,
  add column if not exists score_events jsonb not null default '[]'::jsonb,
  add column if not exists duration_seconds integer not null default 30;

alter table public.block_break_leaderboard
  drop constraint if exists block_break_score_events_is_array;
alter table public.block_break_leaderboard
  add constraint block_break_score_events_is_array
  check (jsonb_typeof(score_events) = 'array');

create index if not exists block_break_leaderboard_player_idx
  on public.block_break_leaderboard (player_id, created_at desc);
create index if not exists block_break_leaderboard_created_idx
  on public.block_break_leaderboard (created_at desc, score desc);
create unique index if not exists block_break_leaderboard_match_idx
  on public.block_break_leaderboard (match_id) where match_id is not null;

-- Relações e desafios dependem de contas autenticadas do Supabase Auth.
-- A tabela pública de pontuações continua independente do 2048.
create table if not exists public.block_break_friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint block_break_friend_distinct check (requester_id <> recipient_id),
  constraint block_break_friend_pair unique (requester_id, recipient_id)
);

create table if not exists public.block_break_challenges (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references auth.users(id) on delete cascade,
  challenged_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','completed','expired')),
  challenger_score bigint,
  challenged_score bigint,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  completed_at timestamptz,
  constraint block_break_challenge_distinct check (challenger_id <> challenged_id)
);

create index if not exists block_break_friend_recipient_idx
  on public.block_break_friend_requests (recipient_id, status, created_at desc);
create index if not exists block_break_challenge_participants_idx
  on public.block_break_challenges (challenger_id, challenged_id, created_at desc);

alter table public.block_break_friend_requests enable row level security;
alter table public.block_break_challenges enable row level security;

drop policy if exists "Users can read their Block Break friend requests" on public.block_break_friend_requests;
create policy "Users can read their Block Break friend requests"
  on public.block_break_friend_requests for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = recipient_id);

drop policy if exists "Users can send Block Break friend requests" on public.block_break_friend_requests;
create policy "Users can send Block Break friend requests"
  on public.block_break_friend_requests for insert to authenticated
  with check (auth.uid() = requester_id and requester_id <> recipient_id);

drop policy if exists "Recipients can respond to Block Break friend requests" on public.block_break_friend_requests;
create policy "Recipients can respond to Block Break friend requests"
  on public.block_break_friend_requests for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id and status in ('accepted','rejected'));

drop policy if exists "Participants can read Block Break challenges" on public.block_break_challenges;
create policy "Participants can read Block Break challenges"
  on public.block_break_challenges for select to authenticated
  using (auth.uid() = challenger_id or auth.uid() = challenged_id);

drop policy if exists "Users can create Block Break challenges" on public.block_break_challenges;
create policy "Users can create Block Break challenges"
  on public.block_break_challenges for insert to authenticated
  with check (auth.uid() = challenger_id and challenger_id <> challenged_id);

drop policy if exists "Challenged users can respond to Block Break challenges" on public.block_break_challenges;
create policy "Challenged users can respond to Block Break challenges"
  on public.block_break_challenges for update to authenticated
  using (auth.uid() = challenged_id)
  with check (auth.uid() = challenged_id and status in ('accepted','declined'));

grant select, insert on public.block_break_friend_requests to authenticated;
grant update (status) on public.block_break_friend_requests to authenticated;
grant select, insert on public.block_break_challenges to authenticated;
grant update (status) on public.block_break_challenges to authenticated;
