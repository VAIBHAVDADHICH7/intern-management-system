create table if not exists public.todos (
  id bigint primary key generated always as identity,
  title text not null,
  created_at timestamptz not null default now()
);

grant select on public.todos to anon, authenticated;

alter table public.todos enable row level security;

create policy "Anyone can read todos"
  on public.todos
  for select
  to anon, authenticated
  using (true);

insert into public.todos (title)
select 'Connected to Supabase!'
where not exists (select 1 from public.todos);
