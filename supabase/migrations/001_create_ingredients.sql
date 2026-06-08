-- =============================================================================
-- INCI Analyzer — Supabase schema for 20 000+ ingredient database
-- =============================================================================
-- Enable pg_trgm for fuzzy / similarity search (required)
-- Run this first in Supabase SQL Editor if not already enabled:
--   create extension if not exists pg_trgm;
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Core ingredients table
-- ---------------------------------------------------------------------------
create table if not exists public.ingredients (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  rating          text not null check (rating in ('good','warning','bad')),
  category        text not null default 'unknown',
  description     text not null default '',
  functions       text[] not null default '{}',
  pregnancy_safe  boolean not null default true,
  comedogenic     int null,
  conflicts       text[] not null default '{}',
  synergies       text[] not null default '{}',
  typical_concentration text not null default '',
  notes           text not null default '',
  source          text null,           -- e.g. 'cosing', 'pubchem', 'manual'
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Aliases (many-to-one) — critical for INCI matching
-- ---------------------------------------------------------------------------
create table if not exists public.ingredient_aliases (
  id              uuid primary key default gen_random_uuid(),
  ingredient_id   uuid not null references public.ingredients(id) on delete cascade,
  alias           text not null,
  unique (ingredient_id, alias)
);

-- ---------------------------------------------------------------------------
-- 3. Performance indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_ingredients_name_lower
  on public.ingredients using btree (lower(name));

create index if not exists idx_ingredients_category
  on public.ingredients (category);

create index if not exists idx_ingredient_aliases_alias_lower
  on public.ingredient_aliases using btree (lower(alias));

-- GIN trigram index for fast fuzzy search (requires pg_trgm)
create index if not exists idx_ingredients_name_trgm
  on public.ingredients using gin (name gin_trgm_ops);

create index if not exists idx_ingredient_aliases_alias_trgm
  on public.ingredient_aliases using gin (alias gin_trgm_ops);

-- Полнотекстовый поиск для русского и английского языков (TSVECTOR)
ALTER TABLE public.ingredients ADD COLUMN if not exists search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('russian', coalesce(description, '')), 'B') ||
    setweight(to_tsvector('russian', array_to_string(functions, ' ')), 'C')
) STORED;

CREATE INDEX if not exists idx_ingredients_search_vector ON public.ingredients USING GIN (search_vector);


-- ---------------------------------------------------------------------------
-- 4. Row Level Security — public read, admin write
-- ---------------------------------------------------------------------------
alter table public.ingredients enable row level security;
alter table public.ingredient_aliases enable row level security;

create policy if not exists "ingredients_select_all"
  on public.ingredients for select to anon, authenticated
  using (true);

create policy if not exists "ingredient_aliases_select_all"
  on public.ingredient_aliases for select to anon, authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- 5. RPC: batch exact-resolve by name + aliases (used by frontend parser)
-- ---------------------------------------------------------------------------
create or replace function resolve_ingredients_by_names(search_names text[])
returns table (
  search_name   text,
  matched_id    uuid,
  matched_name  text,
  rating        text,
  category      text,
  description   text,
  functions     text[],
  pregnancy_safe boolean,
  comedogenic   int,
  conflicts     text[],
  synergies     text[],
  typical_concentration text,
  notes         text
)
language sql
stable
as $$
  -- exact match by primary name
  select
    n as search_name,
    i.id,
    i.name,
    i.rating,
    i.category,
    i.description,
    i.functions,
    i.pregnancy_safe,
    i.comedogenic,
    i.conflicts,
    i.synergies,
    i.typical_concentration,
    i.notes
  from unnest(search_names) as n
  join ingredients i on lower(i.name) = lower(n)

  union

  -- exact match by alias
  select
    n as search_name,
    i.id,
    i.name,
    i.rating,
    i.category,
    i.description,
    i.functions,
    i.pregnancy_safe,
    i.comedogenic,
    i.conflicts,
    i.synergies,
    i.typical_concentration,
    i.notes
  from unnest(search_names) as n
  join ingredient_aliases a on lower(a.alias) = lower(n)
  join ingredients i on i.id = a.ingredient_id;
$$;

-- ---------------------------------------------------------------------------
-- 6. RPC: fuzzy search (fallback when exact match fails)
-- ---------------------------------------------------------------------------
create or replace function search_ingredient_fuzzy(query text, result_limit int default 5)
returns table (
  id              uuid,
  name            text,
  rating          text,
  category        text,
  description     text,
  functions         text[],
  pregnancy_safe  boolean,
  comedogenic     int,
  conflicts       text[],
  synergies       text[],
  typical_concentration text,
  notes           text,
  similarity_score float
)
language sql
stable
as $$
  select
    i.id,
    i.name,
    i.rating,
    i.category,
    i.description,
    i.functions,
    i.pregnancy_safe,
    i.comedogenic,
    i.conflicts,
    i.synergies,
    i.typical_concentration,
    i.notes,
    greatest(
      similarity(lower(i.name), lower(query)),
      coalesce((
        select max(similarity(lower(a.alias), lower(query)))
        from ingredient_aliases a where a.ingredient_id = i.id
      ), 0)
    ) as similarity_score
  from ingredients i
  where
    lower(i.name) % lower(query)
    or exists (
      select 1 from ingredient_aliases a
      where a.ingredient_id = i.id and lower(a.alias) % lower(query)
    )
  order by similarity_score desc
  limit result_limit;
$$;
