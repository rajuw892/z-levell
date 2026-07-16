-- Durable job queue for long-running generation work (Veo / ffmpeg), so jobs
-- survive process restarts on a long-lived server / container instead of being
-- lost when a fire-and-forget setImmediate handler dies.
--
-- Jobs are claimed atomically with FOR UPDATE SKIP LOCKED. A 'running' job whose
-- worker has gone silent for longer than p_stale_seconds (a crashed/restarted
-- worker) is re-claimed for crash recovery. Server-only: RLS is enabled with no
-- policies, so only the service role (the worker / API routes) can touch it.

create table if not exists public.jobs (
  id           uuid        primary key default gen_random_uuid(),
  project_id   text        not null references public.projects(id) on delete cascade,
  type         text        not null check (type in ('generate','video-build','regenerate-image')),
  status       text        not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts     int         not null default 0,
  max_attempts int         not null default 3,
  last_error   text,
  locked_at    timestamptz,
  locked_by    text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists jobs_runnable_idx on public.jobs (created_at) where status in ('queued','running');
create index if not exists jobs_project_idx  on public.jobs (project_id);

alter table public.jobs enable row level security;

-- Atomically claim the next runnable job: a queued job, or a 'running' job whose
-- worker has been silent past the stale window (crash recovery). Returns 0 or 1 rows.
create or replace function public.claim_job(p_worker text, p_stale_seconds int default 1800)
returns setof public.jobs
language plpgsql
as $$
begin
  return query
  update public.jobs j
     set status     = 'running',
         locked_at  = now(),
         locked_by  = p_worker,
         attempts   = j.attempts + 1,
         updated_at = now()
   where j.id = (
     select id
       from public.jobs
      where status = 'queued'
         or (status = 'running' and locked_at < now() - make_interval(secs => p_stale_seconds))
      order by created_at
       for update skip locked
      limit 1
   )
  returning j.*;
end;
$$;
