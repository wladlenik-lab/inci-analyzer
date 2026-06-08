-- Update resolve_ingredients_by_names to return all professional analysis fields
DROP FUNCTION IF EXISTS public.resolve_ingredients_by_names(text[]);

create or replace function public.resolve_ingredients_by_names(search_names text[])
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
  notes         text,
  aliases       text[],
  skin_type_fit jsonb,
  hair_functions text[],
  sulfate_free  boolean,
  water_soluble boolean,
  silicone_free boolean,
  fungal_scalp_safe boolean
)
language sql
stable
as $$
  -- exact match by primary name
  -- 1. Exact match by primary name
  select
    n as search_name,
    i.id, i.name, i.rating, i.category, i.description, i.functions,
    i.pregnancy_safe, i.comedogenic, i.conflicts, i.synergies, 
    i.typical_concentration, i.notes, i.aliases, i.skin_type_fit,
    i.hair_functions, i.sulfate_free, i.water_soluble, i.silicone_free, i.fungal_scalp_safe
  from unnest(search_names) as n
  join ingredients i on lower(i.name) = lower(n)

  union all -- UNION ALL is faster than UNION

  -- 2. Match by aliases (using the GIN index)
  select
    n as search_name,
    i.id, i.name, i.rating, i.category, i.description, i.functions,
    i.pregnancy_safe, i.comedogenic, i.conflicts, i.synergies, 
    i.typical_concentration, i.notes, i.aliases, i.skin_type_fit,
    i.hair_functions, i.sulfate_free, i.water_soluble, i.silicone_free, i.fungal_scalp_safe
  from unnest(search_names) as n
  join ingredients i on i.aliases @> array[n] -- This uses the GIN index
  where not exists (select 1 from ingredients i2 where lower(i2.name) = lower(n)); -- Avoid duplicates with primary name
$$;
