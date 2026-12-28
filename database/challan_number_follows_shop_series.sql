-- Next challan number: carry on from the numbers the shop is using now.
--
-- Before: highest letter book, highest number in it, + 1. One typed "B-002" or
-- "9190" moved every later suggestion, and a shop numbering in the 6000s was
-- always sent to a new letter book because plain numbers stopped at 999.
--
-- Now: look at the shop's last 50 challans, newest first, and take the first
-- one that is part of a run: another of the 50 has the same prefix and a number
-- up to 10 lower, or it is number 1 of a new book. A single odd number has no
-- such neighbour, so it is passed over. If nothing is in a run, the newest
-- number is used. The next number keeps the prefix and the zero padding.
-- A shop's own style (26-27/001) needs two such neighbours before it is
-- followed, because in numbers like 42/12 the last part is the month.
--
-- Counting up to 999 still opens the next book (999 -> A-001, A-999 -> B-001).
-- A shop already past 999 stays in plain numbers (6699 -> 6700).
-- If the next number is taken, it goes to the end of that stretch of numbers.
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
  prefix TEXT;
  num BIGINT;
  width INT;
  next_num BIGINT;
  taken BIGINT;
  book INT;
BEGIN
  lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);

  WITH latest AS (
    SELECT challan_number AS cn, created_at
    FROM challans
    WHERE tenant_id = p_tenant_id
    ORDER BY created_at DESC
    LIMIT 50
  ), parts AS (
    SELECT created_at, m[1] AS pre, m[2]::bigint AS n, length(m[2]) AS len
    FROM latest, LATERAL regexp_match(cn, '^(.*?)([0-9]{1,9})$') AS m
    WHERE m IS NOT NULL
  ), scored AS (
    SELECT p.*,
      p.pre ~ '^([A-Z]+-)?$' AS is_book,
      (SELECT count(*) FROM parts q WHERE q.pre = p.pre AND q.n BETWEEN p.n - 10 AND p.n - 1) AS neighbours
    FROM parts p
  )
  SELECT s.pre, s.n, s.len INTO prefix, num, width
  FROM scored s
  WHERE s.is_book OR s.neighbours >= 2
  ORDER BY
    (NOT s.is_book OR s.n = 1 OR s.neighbours >= 1) DESC,
    s.created_at DESC,
    s.n DESC
  LIMIT 1;

  IF num IS NULL THEN
    prefix := '';
    num := 0;
    width := 3;
  END IF;

  LOOP
    next_num := num + 1;

    IF num = 999 AND prefix ~ '^([A-Z]+-)?$' THEN
      book := CASE WHEN prefix = '' THEN 0 ELSE _series_letters_to_rank(rtrim(prefix, '-')) END;
      prefix := _series_rank_to_letters(book + 1) || '-';
      next_num := 1;
      width := 3;
    END IF;

    -- Highest number already used among the next 10, if any
    SELECT max(n) INTO taken
    FROM generate_series(next_num, next_num + 9) AS n
    WHERE EXISTS (
      SELECT 1 FROM challans
      WHERE tenant_id = p_tenant_id
        AND challan_number = prefix || lpad(n::text, greatest(width, length(n::text)), '0')
    )
    -- Never step over the end of a book
    AND (next_num > 999 OR n <= 999 OR prefix !~ '^([A-Z]+-)?$');

    EXIT WHEN taken IS NULL;
    num := taken;
  END LOOP;

  RETURN prefix || lpad(next_num::text, greatest(width, length(next_num::text)), '0');
END;
$function$;
