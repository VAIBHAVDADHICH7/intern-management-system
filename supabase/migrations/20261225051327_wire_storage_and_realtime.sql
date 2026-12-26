-- Wire Supabase Storage (`submissions` private bucket) and Realtime publication

insert into storage.buckets (id, name, public, file_size_limit)
values ('submissions', 'submissions', false, 10485760)
on conflict (id) do nothing;

drop policy if exists "Users upload submission files to own folder" on storage.objects;
create policy "Users upload submission files to own folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
      or private.is_supervisor()
    )
  );

drop policy if exists "Users and supervisors read submission files" on storage.objects;
create policy "Users and supervisors read submission files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
      or private.is_supervisor()
    )
  );

drop policy if exists "Users and supervisors update submission files" on storage.objects;
create policy "Users and supervisors update submission files"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
      or private.is_supervisor()
    )
  )
  with check (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
      or private.is_supervisor()
    )
  );

drop policy if exists "Users and supervisors delete submission files" on storage.objects;
create policy "Users and supervisors delete submission files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
      or private.is_supervisor()
    )
  );

alter table public.interns replica identity full;
alter table public.tasks replica identity full;
alter table public.submissions replica identity full;
alter table public.attendance_logs replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'interns'
  ) then
    alter publication supabase_realtime add table public.interns;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'submissions'
  ) then
    alter publication supabase_realtime add table public.submissions;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'attendance_logs'
  ) then
    alter publication supabase_realtime add table public.attendance_logs;
  end if;
end $$;
