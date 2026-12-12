-- Invite only: people need the invite code to create an account.
-- Already set up on the little-steps project. To change the code, run this in Supabase > SQL Editor:
--   update public.invite set code = 'your-new-code';
-- People who already have an account are not affected by a new code.

create table if not exists public.invite (
  id int primary key default 1 check (id = 1),
  code text not null check (char_length(code) between 6 and 80)
);
alter table public.invite enable row level security;          -- no policies: nobody can read the code through the app
revoke all on public.invite from anon, authenticated;
insert into public.invite (id, code) values (1, 'CHANGE-ME') on conflict (id) do nothing;

create or replace function public.check_invite_code() returns trigger
  language plpgsql security definer set search_path = public
as $$
begin
  if not exists (
    select 1 from public.invite
    where regexp_replace(lower(trim(code)), '\s+', ' ', 'g')
        = regexp_replace(lower(trim(coalesce(new.raw_user_meta_data->>'invite_code', ''))), '\s+', ' ', 'g')
  ) then
    raise exception 'INVITE_CODE_INVALID';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';   -- don't keep the code on the account
  return new;
end $$;
revoke execute on function public.check_invite_code() from public, anon, authenticated;
drop trigger if exists invite_code_required on auth.users;
create trigger invite_code_required before insert on auth.users for each row execute function public.check_invite_code();
