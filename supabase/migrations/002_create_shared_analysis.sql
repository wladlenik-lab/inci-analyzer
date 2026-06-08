create table if not exists public.shared_analysis (
  share_id text primary key,
  created_by uuid references auth.users(id) on delete set null,
  analysis_data jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create index if not exists idx_shared_analysis_created_at
  on public.shared_analysis (created_at desc);

alter table public.shared_analysis enable row level security;

create policy "shared_analysis_public_read"
  on public.shared_analysis
  for select
  using (true);

create policy "shared_analysis_owner_insert"
  on public.shared_analysis
  for insert
  with check (auth.uid() = created_by);

create policy "shared_analysis_owner_update"
  on public.shared_analysis
  for update
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);
