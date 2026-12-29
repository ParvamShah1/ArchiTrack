-- Next challan number for shops that count past 999 in plain numbers.
--
-- Everyone else keeps today's rule, unchanged: highest letter book, highest
-- number in it, + 1, and a new book after 999 (999 -> A-001).
--
-- That rule never suggests 1000 or more, so a shop following its own printed
-- book in the 6000s was sent to a letter book on every challan. Now, when the
-- shop's latest run of numbers is plain and above 999, it carries on from there
-- (6699 -> 6700). "Run": in the last 50 challans, newest first, the first number
-- that has another one up to 10 below it, or is number 1 of a book. A single odd
-- number (B-002, 9190) has no such neighbour and is passed over. If the next
-- number is taken, it goes to the end of that stretch of numbers.
--
-- Same name, arguments and lock as before; no table or data changes. To undo,
-- run challan_letter_series_after_999.sql.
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
  run_prefix TEXT;
  run_num BIGINT;
  taken BIGINT;
BEGIN
  lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);

  -- The shop's latest run of numbers
  WITH latest AS (
    SELECT challan_number AS cn, created_at
    FROM challans
    WHERE tenant_id = p_tenant_id
    ORDER BY created_at DESC
    LIMIT 50
  ), parts AS (
    SELECT created_at, m[1] AS pre, m[2]::bigint AS n
    FROM latest, LATERAL regexp_match(cn, '^([A-Z]+-)?([0-9]{1,9})$') AS m
    WHERE m IS NOT NULL
  )
  SELECT p.pre, p.n INTO run_prefix, run_num
  FROM parts p
  ORDER BY
    (p.n = 1 OR EXISTS (
      SELECT 1 FROM parts q
      WHERE q.pre IS NOT DISTINCT FROM p.pre AND q.n BETWEEN p.n - 10 AND p.n - 1
    )) DESC,
    p.created_at DESC,
    p.n DESC
  LIMIT 1;

  IF run_prefix IS NULL AND run_num > series_cap THEN
    LOOP
      -- Highest number already used among the next 10, if any
      SELECT max(n) INTO taken
      FROM generate_series(run_num + 1, run_num + 10) AS n
      WHERE EXISTS (
        SELECT 1 FROM challans
        WHERE tenant_id = p_tenant_id AND challan_number = n::text
      );
      EXIT WHEN taken IS NULL;
      run_num := taken;
    END LOOP;
    RETURN (run_num + 1)::text;
  END IF;

  -- Everyone else: unchanged from challan_letter_series_after_999.sql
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
