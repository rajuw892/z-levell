-- Leads: form submissions captured from published sites (forms/leads sprint).
-- Inserted ONLY by the server (service role) via the public lead endpoint —
-- there is deliberately no anon insert policy. Owners read/manage their own.

create table if not exists public.leads (
  id         uuid primary key default gen_random_uuid(),
  project_id text not null references public.projects(id) on delete cascade,
  name       text not null default '',
  email      text not null default '',
  message    text not null default '',
  page       text not null default '',          -- which page the form was on
  read       boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists leads_project_idx on public.leads (project_id, created_at desc);

alter table public.leads enable row level security;

-- Owner of the project can view / mark read / delete their leads.
drop policy if exists "leads owner select" on public.leads;
create policy "leads owner select" on public.leads for select
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

drop policy if exists "leads owner update" on public.leads;
create policy "leads owner update" on public.leads for update
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

drop policy if exists "leads owner delete" on public.leads;
create policy "leads owner delete" on public.leads for delete
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));
