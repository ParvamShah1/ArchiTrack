-- Challan numbering: start a new letter series after 999 (was 1500).
-- 001..999 → A-001..A-999 → B-001 ... Z-999 → AA-001 ...
-- Applied to production on 2026-07-22.
CREATE OR REPLACE FUNCTION public.next_challan_number(p_tenant_id uuid)
RETURNS text
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  lock_key BIGINT;
  max_rank INT;
  max_within INT;
  next_rank INT;
  next_within INT;
  series_cap CONSTANT INT := 999;
BEGIN
  lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);

  SELECT max(_series_rank(challan_number)) INTO max_rank
  FROM challans
  WHERE tenant_id = p_tenant_id AND _series_rank(challan_number) IS NOT NULL;

  IF max_rank IS NULL THEN
    RETURN '001';
  END IF;

  SELECT max(_series_within(challan_number)) INTO max_within
  FROM challans
  WHERE tenant_id = p_tenant_id AND _series_rank(challan_number) = max_rank;

  IF max_within < series_cap THEN
    next_rank := max_rank;
    next_within := max_within + 1;
  ELSE
    next_rank := max_rank + 1;
    next_within := 1;
  END IF;

  IF next_rank = 0 THEN
    RETURN CASE WHEN next_within < 1000 THEN lpad(next_within::text, 3, '0') ELSE next_within::text END;
  ELSE
    RETURN _series_rank_to_letters(next_rank) || '-' ||
           CASE WHEN next_within < 1000 THEN lpad(next_within::text, 3, '0') ELSE next_within::text END;
  END IF;
END;
$function$;
