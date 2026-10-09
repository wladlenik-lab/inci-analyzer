-- 009: Add index on source column for faster filtering
-- This dramatically speeds up queries like WHERE source = 'json_import'

CREATE INDEX IF NOT EXISTS idx_ingredients_source ON public.ingredients(source);
CREATE INDEX IF NOT EXISTS idx_ingredients_tier ON public.ingredients(tier);
