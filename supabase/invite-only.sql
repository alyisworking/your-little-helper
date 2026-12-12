-- Invite only, with one-time codes. Already set up on the little-steps project.
-- Make codes in the app (Invite people, visible only to the owner). Each code works for one sign-up.

-- who can make invite codes (the owner)
create table if not exists public.app_admin (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.app_admin enable row level security;
revoke all on public.app_admin from anon, authenticated;
-- add the owner once:  insert into public.app_admin (user_id) select id from auth.users where email = 'you@example.com';

create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.app_admin where user_id = (select auth.uid())) $$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create table if not exists public.invite_codes (
  code text primary key check (char_length(code) between 6 and 60),
  note text check (char_length(note) <= 60),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  used_by uuid,
  used_email text
);
alter table public.invite_codes enable row level security;
revoke all on public.invite_codes from anon;
drop policy if exists "admin manages invites" on public.invite_codes;
create policy "admin manages invites" on public.invite_codes for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert, update, delete on public.invite_codes to authenticated;

-- sign-up check: a code works once, then it's used up
create or replace function public.check_invite_code() returns trigger
  language plpgsql security definer set search_path = public
as $$
declare typed text := regexp_replace(lower(trim(coalesce(new.raw_user_meta_data->>'invite_code', ''))), '\s+', ' ', 'g');
begin
  update public.invite_codes set used_at = now(), used_by = new.id, used_email = new.email
   where code = typed and used_at is null;
  if not found then raise exception 'INVITE_CODE_INVALID'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';   -- don't keep the code on the account
  return new;
end $$;
revoke execute on function public.check_invite_code() from public, anon, authenticated;
drop trigger if exists invite_code_required on auth.users;
create trigger invite_code_required before insert on auth.users for each row execute function public.check_invite_code();
