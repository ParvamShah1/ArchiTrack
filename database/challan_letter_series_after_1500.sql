-- Challan numbering rolls into letter "books" every 1500.
--   Book 0 (plain): 001 .. 1500
--   Book A:         A-001 .. A-1500
--   Book B:         B-001 .. B-1500  ... (after Z -> AA, decades away)
-- A book is a "rank": plain = 0, A = 1, B = 2, ... The next number is:
--   highest book present -> its highest number -> +1, or roll to next book at 001
--   once a book hits 1500. Backward compatible: any tenant below 1500 is unchanged.
-- (Replaces the old MAX(challan_number::int)+1, which would crash on "A-001".)

-- Letters -> bijective base-26 rank: A=1 .. Z=26, AA=27, ...
CREATE OR REPLACE FUNCTION public._series_letters_to_rank(s text)
 RETURNS int LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE r int := 0; i int;
BEGIN
  IF s IS NULL OR s = '' THEN RETURN 0; END IF;
  FOR i IN 1..length(s) LOOP
    r := r * 26 + (ascii(substr(s, i, 1)) - 64);
  END LOOP;
  RETURN r;
END;
$$;

-- Rank -> letters: 1=A .. 26=Z, 27=AA, ...  (0 => '' i.e. the plain book)
CREATE OR REPLACE FUNCTION public._series_rank_to_letters(r int)
 RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE s text := ''; n int := r;
BEGIN
  IF n IS NULL OR n <= 0 THEN RETURN ''; END IF;
  WHILE n > 0 LOOP
    n := n - 1;
    s := chr(65 + (n % 26)) || s;
    n := n / 26;
  END LOOP;
  RETURN s;
END;
$$;

-- Book/rank of a challan number: plain digits => 0, "A-123" => rank of "A", else NULL.
CREATE OR REPLACE FUNCTION public._series_rank(cn text)
 RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN cn ~ '^[0-9]+$'        THEN 0
    WHEN cn ~ '^[A-Z]+-[0-9]+$' THEN public._series_letters_to_rank(split_part(cn, '-', 1))
    ELSE NULL
  END;
$$;

-- Number within the book: "1514" => 1514, "A-007" => 7, else NULL.
CREATE OR REPLACE FUNCTION public._series_within(cn text)
 RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN cn ~ '^[0-9]+$'        THEN cn::int
    WHEN cn ~ '^[A-Z]+-[0-9]+$' THEN split_part(cn, '-', 2)::int
    ELSE NULL
  END;
$$;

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
  series_cap CONSTANT INT := 1500;
BEGIN
  lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);

  -- Highest book (rank) currently in use for this tenant.
  SELECT max(_series_rank(challan_number)) INTO max_rank
  FROM challans
  WHERE tenant_id = p_tenant_id AND _series_rank(challan_number) IS NOT NULL;

  IF max_rank IS NULL THEN
    RETURN '001';  -- first challan for this tenant
  END IF;

  -- Highest number within that book.
  SELECT max(_series_within(challan_number)) INTO max_within
  FROM challans
  WHERE tenant_id = p_tenant_id AND _series_rank(challan_number) = max_rank;

  IF max_within < series_cap THEN
    next_rank := max_rank;
    next_within := max_within + 1;
  ELSE
    next_rank := max_rank + 1;   -- book is full -> start the next one at 001
    next_within := 1;
  END IF;

  -- Pad to a minimum of 3 digits; never truncate (1000..1500 print in full).
  IF next_rank = 0 THEN
    RETURN CASE WHEN next_within < 1000 THEN lpad(next_within::text, 3, '0') ELSE next_within::text END;
  ELSE
    RETURN _series_rank_to_letters(next_rank) || '-' ||
           CASE WHEN next_within < 1000 THEN lpad(next_within::text, 3, '0') ELSE next_within::text END;
  END IF;
END;
$function$;
