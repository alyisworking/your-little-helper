-- Little Steps: database setup.
-- Every row belongs to one signed-in person, and row-level security makes sure
-- people can only ever read or change their own tasks, journal and settings.

create table if not exists public.tasks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null check (char_length(id) between 6 and 40),
  data jsonb not null default '{}' check (pg_column_size(data) < 64000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.journal (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  data jsonb not null default '{}' check (pg_column_size(data) < 64000),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}' check (pg_column_size(data) < 16000),
  updated_at timestamptz not null default now()
);

alter table public.tasks    enable row level security;
alter table public.journal  enable row level security;
alter table public.settings enable row level security;

-- Own rows only, for every action.
drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own journal" on public.journal;
create policy "own journal" on public.journal for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.tasks, public.journal, public.settings from anon;
grant select, insert, update, delete on public.tasks, public.journal, public.settings to authenticated;

-- Money tracker: bills paid and spending you log. Own rows only.
create table if not exists public.money (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null check (char_length(id) between 6 and 40),
  day date not null,
  data jsonb not null default '{}' check (pg_column_size(data) < 8000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists money_user_day on public.money (user_id, day);
alter table public.money enable row level security;
drop policy if exists "own money" on public.money;
create policy "own money" on public.money for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.money from anon;
grant select, insert, update, delete on public.money to authenticated;
