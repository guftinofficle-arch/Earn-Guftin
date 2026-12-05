-- Earn Guftin database. Run in a NEW Supabase project.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 4 and 100),
  description text not null check (char_length(description) between 12 and 4000),
  category text not null default 'General',
  reward_points integer not null default 100 check (reward_points between 1 and 10000),
  estimated_minutes integer not null default 30 check (estimated_minutes between 1 and 600),
  status text not null default 'draft' check (status in ('draft','published','paused','closed')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  proof_text text not null check (char_length(proof_text) between 12 and 5000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_id uuid references public.profiles(id),
  reviewer_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- A member may retry a rejected task, but cannot submit duplicates while pending or after approval.
alter table public.submissions drop constraint if exists submissions_task_id_user_id_key;
create unique index if not exists submissions_one_active_per_task_idx
  on public.submissions(task_id, user_id) where status in ('pending','approved');

create table if not exists public.points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  points integer not null check (points > 0 and points <= 10000),
  reason text not null,
  submission_id uuid unique references public.submissions(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists tasks_status_created_idx on public.tasks(status, created_at desc);
create index if not exists tasks_created_by_idx on public.tasks(created_by);
create index if not exists submissions_user_created_idx on public.submissions(user_id, created_at desc);
create index if not exists submissions_status_created_idx on public.submissions(status, created_at);
create index if not exists submissions_task_idx on public.submissions(task_id);
create index if not exists points_ledger_user_created_idx on public.points_ledger(user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.submissions enable row level security;
alter table public.points_ledger enable row level security;

create or replace function public.is_earn_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.handle_new_earn_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, display_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)),
    case
      when lower(coalesce(new.email, '')) = 'earnguftinofficial@gmail.com'
       and new.email_confirmed_at is not null then 'admin'
      else 'member'
    end
  )
  on conflict (id) do update
    set role = case
      when lower(coalesce(new.email, '')) = 'earnguftinofficial@gmail.com'
       and new.email_confirmed_at is not null then 'admin'
      else public.profiles.role
    end,
    display_name = coalesce(public.profiles.display_name, excluded.display_name);
  return new;
end;
$$;

drop trigger if exists on_earn_auth_user_created on auth.users;
create trigger on_earn_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_earn_user();

create or replace function public.promote_verified_earn_owner()
returns trigger language plpgsql security definer
set search_path = public
as $owner$
begin
  if lower(coalesce(new.email, '')) = 'earnguftinofficial@gmail.com'
     and new.email_confirmed_at is not null then
    update public.profiles set role = 'admin' where id = new.id;
  end if;
  return new;
end;
$owner$;

drop trigger if exists on_earn_owner_email_verified on auth.users;
create trigger on_earn_owner_email_verified
after update of email_confirmed_at on auth.users
for each row execute procedure public.promote_verified_earn_owner();

drop policy if exists "profiles read self or admin" on public.profiles;
create policy "profiles read self or admin" on public.profiles
for select to authenticated using (id = auth.uid() or public.is_earn_admin());
-- Profile role changes are deliberately not exposed to members.
-- Promote the owner through the SQL Editor as documented in README.md.

drop policy if exists "published tasks readable" on public.tasks;
create policy "published tasks readable" on public.tasks
for select to authenticated using (status = 'published' or public.is_earn_admin());
drop policy if exists "admins create tasks" on public.tasks;
create policy "admins create tasks" on public.tasks
for insert to authenticated with check (public.is_earn_admin() and created_by = auth.uid());
drop policy if exists "admins update tasks" on public.tasks;
create policy "admins update tasks" on public.tasks
for update to authenticated using (public.is_earn_admin()) with check (public.is_earn_admin());

drop policy if exists "members create own submissions" on public.submissions;
create policy "members create own submissions" on public.submissions
for insert to authenticated with check (
  user_id = auth.uid()
  and status = 'pending'
  and exists (select 1 from public.tasks t where t.id = task_id and t.status = 'published')
);
drop policy if exists "members read own submissions or admin" on public.submissions;
create policy "members read own submissions or admin" on public.submissions
for select to authenticated using (user_id = auth.uid() or public.is_earn_admin());
drop policy if exists "admins review submissions" on public.submissions;
create policy "admins review submissions" on public.submissions
for update to authenticated using (public.is_earn_admin()) with check (public.is_earn_admin() and reviewer_id = auth.uid());

drop policy if exists "members read own points or admin" on public.points_ledger;
create policy "members read own points or admin" on public.points_ledger
for select to authenticated using (user_id = auth.uid() or public.is_earn_admin());
drop policy if exists "admins credit points" on public.points_ledger;
create policy "admins credit points" on public.points_ledger
for insert to authenticated with check (public.is_earn_admin());

-- Promote the verified owner account if it already exists when this schema is installed.
update public.profiles p
set role = 'admin'
from auth.users u
where u.id = p.id
  and lower(coalesce(u.email, '')) = 'earnguftinofficial@gmail.com'
  and u.email_confirmed_at is not null;

-- No sample or demo tasks are inserted. The owner must publish real tasks.


-- Review and credit in one transaction so a failed credit cannot leave a submission half-reviewed.
create or replace function public.review_earn_submission(
  p_submission_id uuid,
  p_approve boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_submission public.submissions%rowtype;
  v_reward integer;
  v_title text;
begin
  if not public.is_earn_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_submission
  from public.submissions
  where id = p_submission_id
  for update;

  if not found or v_submission.status <> 'pending' then
    raise exception 'Submission not found or already reviewed';
  end if;

  select reward_points, title into v_reward, v_title
  from public.tasks where id = v_submission.task_id;

  update public.submissions
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewer_id = auth.uid(),
      reviewer_note = p_note,
      reviewed_at = now()
  where id = p_submission_id;

  if p_approve then
    insert into public.points_ledger(user_id, points, reason, submission_id)
    values (v_submission.user_id, coalesce(v_reward, 0), 'Approved task: ' || coalesce(v_title, 'Task'), p_submission_id)
    on conflict (submission_id) do nothing;
  end if;
end;
$$;

revoke all on function public.review_earn_submission(uuid, boolean, text) from public;
grant execute on function public.review_earn_submission(uuid, boolean, text) to authenticated;
