-- ================================================
# Intern Management System — Database Schema
# ================================================

-- 1. Enable UUID extension
create extension if not exists "uuid-oss";

-- 2. Interns table (linked to auth.users via id)
create table if not exists interns (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text unique not null,
  hire_date text,
  status text default 'active'
);

-- 3. Tasks table
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  assigned_to uuid references interns(id) on delete set null,
  due_date text,
  status text default 'open'
);

-- 4. Submissions table
create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid references interns(id) on delete cascade,
  task_id uuid references tasks(id) on delete cascade,
  file_path text,
  submitted_at text default now(),
  graded boolean default false,
  feedback text
);

-- 5. Enable Row Level Security on all tables
alter table if exists interns enable row level security;
alter table if exists tasks enable row level security;
alter table if exists submissions enable row level security;

-- 6. RLS Policies

-- Interns can only access their own row
create policy if not exists "interns_own_data" on interns
  using (auth.uid() = id);

-- Tasks: interns can access tasks assigned to them
create policy if not exists "tasks_intern_own" on tasks
  using (assigned_to = auth.uid());

-- Submissions: interns can access their own submissions
create policy if not exists "submissions_intern_own" on submissions
  using (intern_id = auth.uid());

-- Supervisors (service_role) have full access — handled via JWT claims