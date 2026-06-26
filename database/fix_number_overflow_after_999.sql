-- Fix: document numbers wrapped/collided after 999.
-- Postgres lpad() TRUNCATES from the right when the string is longer than the
-- target length, so lpad('1000', 3, '0') returned '100' (already taken) ->
-- duplicate-key error. We now pad to a MINIMUM of 3 digits and never truncate:
-- 001..999 stay zero-padded, 1000+ print as-is. Applies to challans,
-- quotations, and purchases (all had the same bug).

CREATE OR REPLACE FUNCTION public.next_challan_number(p_tenant_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  lock_key BIGINT;
  current_max INT;
  next_num INT;
BEGIN
  lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);
  SELECT COALESCE(MAX(challan_number::int), 0) INTO current_max
  FROM challans WHERE tenant_id = p_tenant_id;
  next_num := current_max + 1;
  RETURN CASE WHEN next_num < 1000 THEN lpad(next_num::text, 3, '0') ELSE next_num::text END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.next_quotation_number(p_tenant_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  lock_key BIGINT;
  current_max INT;
  next_num INT;
BEGIN
  -- Different namespace from challans by XORing with a constant so the same
  -- tenant_id can't acquire challan + quotation locks at the same advisory key.
  lock_key := (('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'5A5A5A5A5A5A'::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);
  SELECT COALESCE(MAX(quotation_number::int), 0) INTO current_max
  FROM quotations WHERE tenant_id = p_tenant_id;
  next_num := current_max + 1;
  RETURN CASE WHEN next_num < 1000 THEN lpad(next_num::text, 3, '0') ELSE next_num::text END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.next_purchase_number(p_tenant_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  lock_key BIGINT;
  current_max INT;
  next_num INT;
BEGIN
  lock_key := (('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(60)::bigint) # x'A1A1A1A1A1A1'::bigint;
  PERFORM pg_advisory_xact_lock(lock_key);
  SELECT COALESCE(MAX(purchase_number::int), 0) INTO current_max
  FROM purchases WHERE tenant_id = p_tenant_id;
  next_num := current_max + 1;
  RETURN CASE WHEN next_num < 1000 THEN lpad(next_num::text, 3, '0') ELSE next_num::text END;
END;
$function$;
