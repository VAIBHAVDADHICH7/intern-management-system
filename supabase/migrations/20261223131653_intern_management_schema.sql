-- Intern Management System: Email-Based Supervisor vs. Intern Differentiation + Restricted Intern Portal
-- Precedence guarantee:
-- 1. Any email present in `public.interns` ALWAYS resolves to the restricted Intern Portal (never Supervisor).
-- 2. Emails in `public.supervisors` or matching `public.supervisor_email_rules` (and not in `interns`) resolve to Supervisor.
-- 3. Any other email defaults safely to restricted `'intern'` access.

create schema if not exists private;
revoke all on schema private from public;

-- 1. User roles table (read-only for authenticated users on their own row)
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text not null default 'intern' check (role in ('supervisor', 'admin', 'intern')),
  created_at timestamptz not null default now()
);

grant select on public.user_roles to authenticated;
alter table public.user_roles enable row level security;

drop policy if exists "Users can read own role" on public.user_roles;
create policy "Users can read own role"
  on public.user_roles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Authorized Supervisor email IDs
create table if not exists public.supervisors (
  email text primary key check (email = lower(trim(email))),
  name text,
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.supervisors to authenticated;
alter table public.supervisors enable row level security;

-- 3. Automatic email domain / prefix rules for differentiating supervisors by email ID
create table if not exists public.supervisor_email_rules (
  id uuid primary key default gen_random_uuid(),
  match_type text not null check (match_type in ('domain', 'prefix')),
  pattern text not null check (pattern = lower(trim(pattern)) and length(trim(pattern)) > 0),
  description text,
  created_at timestamptz not null default now()
);

create unique index if not exists supervisor_email_rules_unique_idx
  on public.supervisor_email_rules (match_type, pattern);

grant select, insert, update, delete on public.supervisor_email_rules to authenticated;
alter table public.supervisor_email_rules enable row level security;

-- 4. Interns roster table (managed from the Supervisor UI / bulk import)
create table if not exists public.interns (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  name text not null,
  email text unique not null,
  hire_date text,
  status text not null default 'active' check (status in ('active', 'graduated', 'inactive')),
  created_at timestamptz not null default now()
);

create index if not exists interns_auth_user_id_idx on public.interns (auth_user_id);
create index if not exists interns_lower_email_idx on public.interns (lower(trim(email)));

grant select, insert, update, delete on public.interns to authenticated;
alter table public.interns enable row level security;

-- Private helpers: check intern roster first, then supervisor allowlist/rules
create or replace function private.email_is_intern(candidate_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(trim(candidate_email), '') <> ''
    and exists (
      select 1
      from public.interns i
      where lower(trim(i.email)) = lower(trim(candidate_email))
    );
$$;

create or replace function private.email_is_supervisor(candidate_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(trim(candidate_email), '') <> ''
    and not private.email_is_intern(candidate_email)
    and (
      exists (
        select 1
        from public.supervisors s
        where s.email = lower(trim(candidate_email))
      )
      or exists (
        select 1
        from public.supervisor_email_rules rule
        where (
          rule.match_type = 'domain'
          and split_part(lower(trim(candidate_email)), '@', 2) = rule.pattern
        ) or (
          rule.match_type = 'prefix'
          and lower(trim(candidate_email)) like rule.pattern || '%'
        )
      )
    );
$$;

create or replace function private.is_supervisor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and not private.email_is_intern((select auth.jwt()) ->> 'email')
    and not exists (
      select 1
      from public.interns i
      where i.auth_user_id = (select auth.uid())
    )
    and (
      coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('supervisor', 'admin')
      or exists (
        select 1
        from public.user_roles r
        where r.user_id = (select auth.uid())
          and r.role in ('supervisor', 'admin')
      )
      or private.email_is_supervisor((select auth.jwt()) ->> 'email')
    );
$$;

-- RLS policies for supervisors & email rules
drop policy if exists "Supervisors manage all supervisors" on public.supervisors;
create policy "Supervisors manage all supervisors"
  on public.supervisors
  for all
  to authenticated
  using (private.is_supervisor())
  with check (private.is_supervisor());

drop policy if exists "Users check own supervisor email" on public.supervisors;
create policy "Users check own supervisor email"
  on public.supervisors
  for select
  to authenticated
  using (email = lower(trim(coalesce((select auth.jwt()) ->> 'email', ''))));

drop policy if exists "Supervisors manage email rules" on public.supervisor_email_rules;
create policy "Supervisors manage email rules"
  on public.supervisor_email_rules
  for all
  to authenticated
  using (private.is_supervisor())
  with check (private.is_supervisor());

-- RLS policies for interns
drop policy if exists "Admins manage all interns" on public.interns;
drop policy if exists "Supervisors manage all interns" on public.interns;
create policy "Supervisors manage all interns"
  on public.interns
  for all
  to authenticated
  using (private.is_supervisor())
  with check (private.is_supervisor());

drop policy if exists "Interns read own roster profile" on public.interns;
create policy "Interns read own roster profile"
  on public.interns
  for select
  to authenticated
  using (
    auth_user_id = (select auth.uid())
    or lower(trim(email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
  );

-- 5. Tasks table
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  assigned_to uuid references public.interns(id) on delete set null,
  due_date text,
  status text not null default 'open' check (status in ('open', 'in-progress', 'completed')),
  created_at timestamptz not null default now()
);

create index if not exists tasks_assigned_to_idx on public.tasks (assigned_to);
create index if not exists tasks_status_idx on public.tasks (status);

grant select, insert, update, delete on public.tasks to authenticated;
alter table public.tasks enable row level security;

drop policy if exists "Admins manage all tasks" on public.tasks;
drop policy if exists "Supervisors manage all tasks" on public.tasks;
create policy "Supervisors manage all tasks"
  on public.tasks
  for all
  to authenticated
  using (private.is_supervisor())
  with check (private.is_supervisor());

drop policy if exists "Interns read own assigned tasks" on public.tasks;
create policy "Interns read own assigned tasks"
  on public.tasks
  for select
  to authenticated
  using (
    exists (
      select 1 from public.interns i
      where i.id = tasks.assigned_to
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  );

drop policy if exists "Interns update own task status" on public.tasks;
create policy "Interns update own task status"
  on public.tasks
  for update
  to authenticated
  using (
    exists (
      select 1 from public.interns i
      where i.id = tasks.assigned_to
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  )
  with check (
    exists (
      select 1 from public.interns i
      where i.id = tasks.assigned_to
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  );

-- 6. Submissions table
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid not null references public.interns(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  file_path text not null,
  notes text,
  submitted_at timestamptz not null default now(),
  graded boolean not null default false,
  feedback text
);

create index if not exists submissions_intern_id_idx on public.submissions (intern_id);
create index if not exists submissions_task_id_idx on public.submissions (task_id);

grant select, insert, update, delete on public.submissions to authenticated;
alter table public.submissions enable row level security;

drop policy if exists "Admins manage all submissions" on public.submissions;
drop policy if exists "Supervisors manage all submissions" on public.submissions;
create policy "Supervisors manage all submissions"
  on public.submissions
  for all
  to authenticated
  using (private.is_supervisor())
  with check (private.is_supervisor());

drop policy if exists "Interns read own submissions" on public.submissions;
create policy "Interns read own submissions"
  on public.submissions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.interns i
      where i.id = submissions.intern_id
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  );

drop policy if exists "Interns insert own ungraded submissions" on public.submissions;
create policy "Interns insert own ungraded submissions"
  on public.submissions
  for insert
  to authenticated
  with check (
    graded = false
    and feedback is null
    and exists (
      select 1 from public.interns i
      where i.id = submissions.intern_id
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
    and exists (
      select 1 from public.tasks t
      join public.interns i on i.id = t.assigned_to
      where t.id = submissions.task_id
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  );

-- 7. Attendance logs table (intern check-in & check-off)
create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid not null references public.interns(id) on delete cascade,
  work_date date not null default current_date,
  checked_in_at timestamptz not null default now(),
  checked_out_at timestamptz,
  check_in_note text,
  check_out_note text,
  status text not null default 'checked-in' check (status in ('checked-in', 'checked-out')),
  created_at timestamptz not null default now()
);

create index if not exists attendance_logs_intern_date_idx
  on public.attendance_logs (intern_id, work_date desc, checked_in_at desc);
create index if not exists attendance_logs_status_idx
  on public.attendance_logs (status);
create unique index if not exists attendance_logs_one_open_shift_idx
  on public.attendance_logs (intern_id)
  where (status = 'checked-in' and checked_out_at is null);

grant select, insert, update, delete on public.attendance_logs to authenticated;
alter table public.attendance_logs enable row level security;

drop policy if exists "Admins manage all attendance logs" on public.attendance_logs;
drop policy if exists "Supervisors manage all attendance logs" on public.attendance_logs;
create policy "Supervisors manage all attendance logs"
  on public.attendance_logs
  for all
  to authenticated
  using (private.is_supervisor())
  with check (private.is_supervisor());

drop policy if exists "Interns read own attendance logs" on public.attendance_logs;
create policy "Interns read own attendance logs"
  on public.attendance_logs
  for select
  to authenticated
  using (
    exists (
      select 1 from public.interns i
      where i.id = attendance_logs.intern_id
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  );

drop policy if exists "Interns check in for self" on public.attendance_logs;
create policy "Interns check in for self"
  on public.attendance_logs
  for insert
  to authenticated
  with check (
    status = 'checked-in'
    and checked_out_at is null
    and exists (
      select 1 from public.interns i
      where i.id = attendance_logs.intern_id
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  );

drop policy if exists "Interns check off own open session" on public.attendance_logs;
create policy "Interns check off own open session"
  on public.attendance_logs
  for update
  to authenticated
  using (
    exists (
      select 1 from public.interns i
      where i.id = attendance_logs.intern_id
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  )
  with check (
    exists (
      select 1 from public.interns i
      where i.id = attendance_logs.intern_id
        and (
          i.auth_user_id = (select auth.uid())
          or lower(trim(i.email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', '')))
        )
    )
  );

-- 8. Private triggers for role syncing by email ID, intern linking, and field protection
create or replace function private.handle_auth_user_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_role text;
begin
  if new.email is not null then
    resolved_role := case
      when private.email_is_intern(new.email) then 'intern'
      when private.email_is_supervisor(new.email) then 'supervisor'
      else 'intern'
    end;

    insert into public.user_roles (user_id, email, role)
    values (new.id, lower(trim(new.email)), resolved_role)
    on conflict (user_id) do update
      set email = excluded.email,
          role = case
            when resolved_role = 'intern' then 'intern'
            when public.user_roles.role = 'admin' then 'admin'
            else excluded.role
          end;

    if new.email_confirmed_at is not null and resolved_role = 'intern' then
      update public.interns
      set auth_user_id = new.id
      where lower(trim(email)) = lower(trim(new.email))
        and auth_user_id is null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_sync on auth.users;
create trigger on_auth_user_sync
  after insert or update of email, email_confirmed_at on auth.users
  for each row
  execute function private.handle_auth_user_sync();

create or replace function private.sync_roles_from_email_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_roles r
  set role = case
    when private.email_is_intern(r.email) then 'intern'
    when r.role = 'admin' then 'admin'
    when private.email_is_supervisor(r.email) then 'supervisor'
    else 'intern'
  end;
  return null;
end;
$$;

drop trigger if exists on_supervisors_changed on public.supervisors;
create trigger on_supervisors_changed
  after insert or update or delete on public.supervisors
  for each statement
  execute function private.sync_roles_from_email_rules();

drop trigger if exists on_supervisor_rules_changed on public.supervisor_email_rules;
create trigger on_supervisor_rules_changed
  after insert or update or delete on public.supervisor_email_rules
  for each statement
  execute function private.sync_roles_from_email_rules();

create or replace function private.link_intern_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  matched_uid uuid;
begin
  if new.email is not null then
    new.email := lower(trim(new.email));

    if exists (
      select 1 from public.supervisors s
      where s.email = new.email
    ) then
      raise exception 'Email % is currently authorized as a Supervisor. Remove it from Supervisors first.', new.email;
    end if;

    if new.auth_user_id is null then
      select u.id into matched_uid
      from auth.users u
      where lower(trim(u.email)) = new.email
        and u.email_confirmed_at is not null
      limit 1;

      if matched_uid is not null then
        new.auth_user_id := matched_uid;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_intern_link_auth_user on public.interns;
create trigger on_intern_link_auth_user
  before insert or update of email on public.interns
  for each row
  execute function private.link_intern_auth_user();

create or replace function private.sync_intern_user_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null then
    update public.user_roles
    set role = 'intern'
    where lower(trim(email)) = lower(trim(new.email));
  end if;
  return null;
end;
$$;

drop trigger if exists on_intern_sync_user_role on public.interns;
create trigger on_intern_sync_user_role
  after insert or update of email on public.interns
  for each row
  execute function private.sync_intern_user_role();

create or replace function private.protect_intern_task_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  if not private.is_supervisor() then
    if new.title is distinct from old.title
       or new.description is distinct from old.description
       or new.assigned_to is distinct from old.assigned_to
       or new.due_date is distinct from old.due_date then
      raise exception 'Interns may only update task status';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_task_protect_fields on public.tasks;
create trigger on_task_protect_fields
  before update on public.tasks
  for each row
  execute function private.protect_intern_task_fields();

-- Bootstrap initial supervisor only if supervisors table is empty and a confirmed user exists who is not an intern
insert into public.supervisors (email, name)
select lower(trim(u.email)), coalesce(u.raw_user_meta_data ->> 'name', 'Supervisor')
from auth.users u
where u.email is not null
  and u.email_confirmed_at is not null
  and not exists (select 1 from public.supervisors)
  and not exists (
    select 1 from public.interns i
    where lower(trim(i.email)) = lower(trim(u.email))
  )
order by u.created_at asc
limit 1
on conflict (email) do nothing;

-- Backfill user_roles for existing auth.users rows using intern-first precedence
insert into public.user_roles (user_id, email, role)
select
  u.id,
  lower(trim(u.email)),
  case
    when private.email_is_intern(u.email) then 'intern'
    when private.email_is_supervisor(u.email) then 'supervisor'
    else 'intern'
  end
from auth.users u
where u.email is not null
on conflict (user_id) do update
  set email = excluded.email,
      role = case
        when private.email_is_intern(excluded.email) then 'intern'
        when public.user_roles.role = 'admin' then 'admin'
        else excluded.role
      end;
