-- Function to log unknown ingredients found during analysis
CREATE OR REPLACE FUNCTION public.log_unknown_ingredients(ingredient_names text[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.unknown_ingredients (name, occurrences)
  SELECT name, 1
  FROM unnest(ingredient_names) AS name
  ON CONFLICT (name)
  DO UPDATE SET 
    occurrences = unknown_ingredients.occurrences + 1,
    last_seen_at = now();
END;
$$;
