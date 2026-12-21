-- Validate admin-published knowledge before the partial JSONB upsert.
-- The public read policy remains unchanged; writes stay behind this RPC.
CREATE OR REPLACE FUNCTION public.admin_upsert_knowledge(p_name text, p_data jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
  v_key text;
  v_value jsonb;
  v_min numeric;
  v_max numeric;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  v_name := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_name, '')));
  IF pg_catalog.length(v_name) < 3 OR pg_catalog.length(v_name) > 160 THEN
    RAISE EXCEPTION 'name must be between 3 and 160 characters';
  END IF;
  IF pg_catalog.jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'data must be a JSON object';
  END IF;
  IF pg_catalog.octet_length(p_data::text) > 32768 THEN
    RAISE EXCEPTION 'data exceeds 32 KB';
  END IF;

  FOR v_key, v_value IN SELECT key, value FROM pg_catalog.jsonb_each(p_data) LOOP
    IF v_key <> ALL (ARRAY[
      'descriptionRu', 'descriptionEn', 'mechanismRu', 'mechanismEn',
      'funFactRu', 'funFactEn', 'usageTiming', 'usageTimingEn',
      'foundInRu', 'foundInEn', 'actionRu', 'actionEn', 'rating',
      'pregnancySafe', 'comedogenic', 'functions', 'bestFor', 'avoidIf',
      'alternatives', 'conflicts', 'synergies', 'workingConcentrations',
      'source', 'evidenceGrade', 'lastReviewed', 'classInferred'
    ]::text[]) THEN
      RAISE EXCEPTION 'unsupported knowledge field: %', v_key;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_each(p_data) AS field(key, value)
    WHERE field.key = ANY (ARRAY[
      'descriptionRu', 'descriptionEn', 'mechanismRu', 'mechanismEn',
      'funFactRu', 'funFactEn', 'usageTiming', 'usageTimingEn',
      'foundInRu', 'foundInEn', 'actionRu', 'actionEn', 'source', 'lastReviewed'
    ]::text[])
      AND pg_catalog.jsonb_typeof(field.value) NOT IN ('string', 'null')
  ) THEN
    RAISE EXCEPTION 'knowledge text fields must be strings or null';
  END IF;

  IF p_data ? 'rating' THEN
    IF pg_catalog.jsonb_typeof(p_data->'rating') <> 'string'
      OR p_data->>'rating' NOT IN ('good', 'warning', 'bad', 'unknown', 'neutral') THEN
      RAISE EXCEPTION 'rating must be good, warning, bad, unknown, or neutral';
    END IF;
  END IF;
  IF p_data ? 'pregnancySafe' AND pg_catalog.jsonb_typeof(p_data->'pregnancySafe') NOT IN ('boolean', 'null') THEN
    RAISE EXCEPTION 'pregnancySafe must be boolean or null';
  END IF;
  IF p_data ? 'classInferred' AND pg_catalog.jsonb_typeof(p_data->'classInferred') NOT IN ('boolean', 'null') THEN
    RAISE EXCEPTION 'classInferred must be boolean or null';
  END IF;
  IF p_data ? 'comedogenic' THEN
    IF pg_catalog.jsonb_typeof(p_data->'comedogenic') NOT IN ('number', 'null')
      OR (pg_catalog.jsonb_typeof(p_data->'comedogenic') = 'number'
        AND ((p_data->>'comedogenic')::numeric < 0 OR (p_data->>'comedogenic')::numeric > 5)) THEN
      RAISE EXCEPTION 'comedogenic must be a number from 0 to 5 or null';
    END IF;
  END IF;

  IF p_data ? 'evidenceGrade' THEN
    IF pg_catalog.jsonb_typeof(p_data->'evidenceGrade') <> 'string'
      OR p_data->>'evidenceGrade' NOT IN ('A', 'B', 'C') THEN
      RAISE EXCEPTION 'evidenceGrade must be A, B, or C';
    END IF;
  END IF;
  IF p_data ? 'source' AND pg_catalog.length(COALESCE(p_data->>'source', '')) > 2000 THEN
    RAISE EXCEPTION 'source must be at most 2000 characters';
  END IF;
  IF COALESCE(p_data->>'source', '') ~* '(patsnap|specialchem|boldpurity|ataman|dermalogica|healthline|veoli|luxejoie|corquimia|chenlang|elchemy|typology|researchgate|sincere[[:space:]]*skincare|ory[[:space:]]+skincare|zxchem|gw[[:space:]]+united|clean[[:space:]]+formulation|retailer|shop(ping)?[[:space:]]+site|product[[:space:]]+page|inci analyzer curation)' THEN
    RAISE EXCEPTION 'source contains a blocked commercial, blog, or self-citation';
  END IF;
  IF p_data->>'evidenceGrade' = 'A'
    AND COALESCE(p_data->>'source', '') !~* '(PMC[0-9]{4,}|PMID[[:space:]:#-]*[0-9]{5,}|10\.[0-9]{4,9}/[A-Z0-9._();/:+-]+|CELEX[[:space:]:#]*(02009R1223|3[0-9]{4}R[0-9]{4})|SCCS/[0-9]{4}/[0-9]{2,4}|NBK[0-9]{4,}|(REGULATION|REG\.)[[:space:]]+\((EU|EC)\)[[:space:]]+[0-9]{4}/[0-9]+|IARC[[:space:]]+MONOGRAPHS?[[:space:]]+(VOL(UME)?\.?[[:space:]]*)?[0-9]+)' THEN
    RAISE EXCEPTION 'evidenceGrade A requires a structured citation ID';
  END IF;

  IF p_data ? 'workingConcentrations' THEN
    IF pg_catalog.jsonb_typeof(p_data->'workingConcentrations') NOT IN ('object', 'null') THEN
      RAISE EXCEPTION 'workingConcentrations must be an object or null';
    END IF;
    IF pg_catalog.jsonb_typeof(p_data->'workingConcentrations') = 'object' THEN
      IF EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_object_keys(p_data->'workingConcentrations') AS k(key)
        WHERE k.key <> ALL (ARRAY['min', 'max', 'typical']::text[])
      ) THEN
        RAISE EXCEPTION 'workingConcentrations supports only min, max, and typical';
      END IF;
      IF EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_each(p_data->'workingConcentrations') AS field(key, value)
        WHERE (field.key IN ('min', 'max') AND pg_catalog.jsonb_typeof(field.value) NOT IN ('number', 'null'))
          OR (field.key = 'typical' AND pg_catalog.jsonb_typeof(field.value) NOT IN ('string', 'null'))
      ) THEN
        RAISE EXCEPTION 'workingConcentrations values have invalid types';
      END IF;
      IF EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_each(p_data->'workingConcentrations') AS field(key, value)
        WHERE field.key IN ('min', 'max')
          AND pg_catalog.jsonb_typeof(field.value) = 'number'
          AND ((field.value::text)::numeric < 0 OR (field.value::text)::numeric > 100)
      ) THEN
        RAISE EXCEPTION 'workingConcentrations min/max must be from 0 to 100';
      END IF;
      v_min := CASE WHEN pg_catalog.jsonb_typeof(p_data->'workingConcentrations'->'min') = 'number' THEN (p_data->'workingConcentrations'->>'min')::numeric END;
      v_max := CASE WHEN pg_catalog.jsonb_typeof(p_data->'workingConcentrations'->'max') = 'number' THEN (p_data->'workingConcentrations'->>'max')::numeric END;
      IF v_min IS NOT NULL AND v_max IS NOT NULL AND v_min > v_max THEN
        RAISE EXCEPTION 'workingConcentrations min cannot exceed max';
      END IF;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_each(p_data) AS field(key, value)
    WHERE field.key = ANY (ARRAY['functions', 'bestFor', 'avoidIf', 'alternatives']::text[])
      AND pg_catalog.jsonb_typeof(field.value) NOT IN ('array', 'null')
  ) THEN
    RAISE EXCEPTION 'knowledge list fields must be arrays or null';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_each(p_data) AS field(key, value)
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
      CASE WHEN pg_catalog.jsonb_typeof(field.value) = 'array' THEN field.value ELSE '[]'::jsonb END
    ) AS item(value)
    WHERE field.key = ANY (ARRAY['functions', 'bestFor', 'avoidIf', 'alternatives']::text[])
      AND (pg_catalog.jsonb_typeof(item.value) <> 'string'
        OR pg_catalog.length(item.value #>> '{}') > 160)
  ) THEN
    RAISE EXCEPTION 'knowledge list values must be short strings';
  END IF;

  IF p_data ? 'conflicts' AND pg_catalog.jsonb_typeof(p_data->'conflicts') NOT IN ('array', 'null') THEN
    RAISE EXCEPTION 'conflicts must be an array or null';
  END IF;
  IF p_data ? 'synergies' AND pg_catalog.jsonb_typeof(p_data->'synergies') NOT IN ('array', 'null') THEN
    RAISE EXCEPTION 'synergies must be an array or null';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_each(p_data) AS field(key, value)
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
      CASE WHEN pg_catalog.jsonb_typeof(field.value) = 'array' THEN field.value ELSE '[]'::jsonb END
    ) AS item(value)
    WHERE field.key IN ('conflicts', 'synergies')
      AND (
        pg_catalog.jsonb_typeof(item.value) <> 'object'
        OR pg_catalog.jsonb_typeof(item.value->'with') <> 'string'
        OR pg_catalog.length(item.value->>'with') NOT BETWEEN 1 AND 160
        OR (item.value ? 'reason' AND pg_catalog.jsonb_typeof(item.value->'reason') NOT IN ('string', 'null'))
        OR (item.value ? 'reasonEn' AND pg_catalog.jsonb_typeof(item.value->'reasonEn') NOT IN ('string', 'null'))
        OR (field.key = 'conflicts' AND item.value->>'severity' NOT IN ('low', 'medium', 'high'))
      )
  ) THEN
    RAISE EXCEPTION 'conflict or synergy entries have invalid shape';
  END IF;

  INSERT INTO public.ingredient_knowledge_custom (name, data, published_by, version)
  VALUES (v_name, p_data, auth.uid(), 1)
  ON CONFLICT (name) DO UPDATE SET
    data = public.ingredient_knowledge_custom.data || EXCLUDED.data,
    published_by = EXCLUDED.published_by,
    version = public.ingredient_knowledge_custom.version + 1,
    updated_at = pg_catalog.now();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_upsert_knowledge(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_knowledge(text, jsonb) TO authenticated;
