-- Super-admin task list (Admin → Tasks). Not tenant data: one shared list for
-- the people in super_admins. RLS is on with no policies, so only the
-- service-role client (used by the admin server actions after the
-- super-admin check) can read or write it.
create table if not exists public.admin_tasks (
  id uuid primary key default gen_random_uuid(),
  number integer generated always as identity,
  title text not null check (length(btrim(title)) > 0),
  description text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_admin_tasks_status on public.admin_tasks (status, created_at desc);

alter table public.admin_tasks enable row level security;
