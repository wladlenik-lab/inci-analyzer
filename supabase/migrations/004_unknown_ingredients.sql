-- ---------------------------------------------------------------------------
-- Unknown ingredients tracking for Phase 5 (Lazy Loading)
-- ---------------------------------------------------------------------------

create table if not exists public.unknown_ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  occurrences int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for sorting by occurrences (to process the most common first)
create index if not exists idx_unknown_ingredients_occurrences on public.unknown_ingredients(occurrences desc);

-- RPC to log unknown ingredients safely
create or replace function log_unknown_ingredients(ingredient_names text[])
returns void
language plpgsql
security definer
as $$
declare
  name_text text;
begin
  foreach name_text in array ingredient_names loop
    insert into public.unknown_ingredients (name, occurrences, updated_at)
    values (name_text, 1, now())
    on conflict (name) do update
    set occurrences = public.unknown_ingredients.occurrences + 1,
        updated_at = now();
  end loop;
end;
$$;
