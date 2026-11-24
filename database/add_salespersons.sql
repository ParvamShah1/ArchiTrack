-- Salespersons (opt-in feature, switched on by the business owner in Settings).
--
-- Until now the salesperson was free text on sites.salesperson and
-- challans.salesperson. This adds a per-tenant salesperson list and a link
-- column (salesperson_ids, up to two people) on sites, challans and
-- quotations. The old text columns are untouched and still filled (with the
-- picked names) so printing and older app builds keep working.
--
-- Old typed names are linked by the owner from Settings → Salespersons
-- ("Match old entries"): a match only fills salesperson_ids on rows whose
-- typed text has that spelling; the typed text itself is never changed.
--
-- Everything here is additive: new tables, new columns with defaults, new
-- functions. Existing columns, triggers and policies are not modified.

-- ---------------------------------------------------------------------------
-- Opt-in features (default off), next to disabled_features (default on)
-- ---------------------------------------------------------------------------
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS enabled_features TEXT[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN tenants.enabled_features IS 'Opt-in sections switched on for this tenant by its owner (see src/lib/features.js)';

-- Same protection as disabled_features: only the service role / a direct DB
-- session can change either list. The owner's Settings toggle writes
-- enabled_features server-side (service role) after checking they're the owner.
CREATE OR REPLACE FUNCTION protect_tenant_disabled_features()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated', 'anon') THEN
    IF NEW.disabled_features IS DISTINCT FROM OLD.disabled_features THEN
      NEW.disabled_features := OLD.disabled_features;
    END IF;
    IF NEW.enabled_features IS DISTINCT FROM OLD.enabled_features THEN
      NEW.enabled_features := OLD.enabled_features;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Salesperson list
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS salespersons (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS salespersons_tenant_name_key ON salespersons (tenant_id, lower(trim(name)));

ALTER TABLE salespersons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON salespersons;
CREATE POLICY "Tenant isolation" ON salespersons FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- Owner's decisions for old typed spellings: which salesperson(s) a spelling
-- means, or that it isn't a salesperson (ignored). Keyed by salesperson_key().
CREATE TABLE IF NOT EXISTS salesperson_name_matches (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  spelling         TEXT NOT NULL,
  salesperson_ids  UUID[] NOT NULL DEFAULT '{}',
  ignored          BOOLEAN NOT NULL DEFAULT false,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, spelling)
);

ALTER TABLE salesperson_name_matches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON salesperson_name_matches;
CREATE POLICY "Tenant isolation" ON salesperson_name_matches FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

-- ---------------------------------------------------------------------------
-- Link columns (empty = no salesperson linked yet)
-- ---------------------------------------------------------------------------
ALTER TABLE sites      ADD COLUMN IF NOT EXISTS salesperson_ids UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE challans   ADD COLUMN IF NOT EXISTS salesperson_ids UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS salesperson_ids UUID[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS sites_salesperson_ids_idx    ON sites    USING gin (salesperson_ids);
CREATE INDEX IF NOT EXISTS challans_salesperson_ids_idx ON challans USING gin (salesperson_ids);

-- ---------------------------------------------------------------------------
-- Helpers. All SECURITY INVOKER: they run under the caller's RLS, so a user
-- only ever sees / changes their own tenants' rows.
-- ---------------------------------------------------------------------------

-- "  Nimit   Bhai " → "nimit bhai"
CREATE OR REPLACE FUNCTION salesperson_key(t TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
AS $$ SELECT nullif(lower(regexp_replace(trim(coalesce(t, '')), '\s+', ' ', 'g')), '') $$;

-- Every typed spelling with how many sites/challans use it and how many of
-- those are still unlinked, plus the owner's saved decision (if any).
CREATE OR REPLACE FUNCTION salesperson_old_spellings(p_tenant UUID)
RETURNS TABLE (
  spelling TEXT,
  variants TEXT[],
  site_count INT,
  challan_count INT,
  unlinked_count INT,
  matched_ids UUID[],
  ignored BOOLEAN
)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  WITH typed AS (
    SELECT salesperson_key(salesperson) AS k, trim(salesperson) AS raw, 'site' AS src,
           cardinality(salesperson_ids) = 0 AS unlinked
    FROM sites WHERE tenant_id = p_tenant AND salesperson_key(salesperson) IS NOT NULL
    UNION ALL
    SELECT salesperson_key(salesperson), trim(salesperson), 'challan',
           cardinality(salesperson_ids) = 0
    FROM challans WHERE tenant_id = p_tenant AND salesperson_key(salesperson) IS NOT NULL
  )
  SELECT t.k,
         (array_agg(DISTINCT t.raw))[1:6],
         count(*) FILTER (WHERE t.src = 'site')::int,
         count(*) FILTER (WHERE t.src = 'challan')::int,
         count(*) FILTER (WHERE t.unlinked)::int,
         m.salesperson_ids,
         coalesce(m.ignored, false)
  FROM typed t
  LEFT JOIN salesperson_name_matches m ON m.tenant_id = p_tenant AND m.spelling = t.k
  GROUP BY t.k, m.salesperson_ids, m.ignored
$$;

-- Save the owner's decision for one spelling and link the matching rows.
-- Only rows that are unlinked, or still linked to this spelling's previous
-- match, are changed — so correcting a wrong match works, and rows linked
-- some other way are left alone. Typed text is never modified.
CREATE OR REPLACE FUNCTION apply_salesperson_match(
  p_tenant UUID, p_spelling TEXT, p_ids UUID[], p_ignored BOOLEAN
)
RETURNS INT
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_old UUID[];
  v_new UUID[] := CASE WHEN p_ignored THEN '{}'::uuid[] ELSE coalesce(p_ids, '{}') END;
  v_sites INT;
  v_challans INT;
BEGIN
  IF p_spelling IS NULL OR p_spelling = '' THEN
    RAISE EXCEPTION 'Spelling required';
  END IF;
  IF cardinality(v_new) > 2 THEN
    RAISE EXCEPTION 'At most two salespersons';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(v_new) x
    WHERE x NOT IN (SELECT id FROM salespersons WHERE tenant_id = p_tenant)
  ) THEN
    RAISE EXCEPTION 'Unknown salesperson';
  END IF;

  SELECT salesperson_ids INTO v_old
  FROM salesperson_name_matches WHERE tenant_id = p_tenant AND spelling = p_spelling;

  INSERT INTO salesperson_name_matches (tenant_id, spelling, salesperson_ids, ignored, updated_at)
  VALUES (p_tenant, p_spelling, v_new, coalesce(p_ignored, false), now())
  ON CONFLICT (tenant_id, spelling)
  DO UPDATE SET salesperson_ids = EXCLUDED.salesperson_ids, ignored = EXCLUDED.ignored, updated_at = now();

  UPDATE sites SET salesperson_ids = v_new
  WHERE tenant_id = p_tenant AND salesperson_key(salesperson) = p_spelling
    AND (cardinality(salesperson_ids) = 0 OR salesperson_ids = v_old)
    AND salesperson_ids IS DISTINCT FROM v_new;
  GET DIAGNOSTICS v_sites = ROW_COUNT;

  UPDATE challans SET salesperson_ids = v_new
  WHERE tenant_id = p_tenant AND salesperson_key(salesperson) = p_spelling
    AND (cardinality(salesperson_ids) = 0 OR salesperson_ids = v_old)
    AND salesperson_ids IS DISTINCT FROM v_new;
  GET DIAGNOSTICS v_challans = ROW_COUNT;

  RETURN v_sites + v_challans;
END;
$$;

-- Per-salesperson numbers for a date range. A record with two salespersons
-- credits each with half of its amount. salesperson_id NULL = unassigned.
-- "collected" only counts payments tied to a challan (directly or as its
-- linked advance / paid-at-counter payment) or to a site.
CREATE OR REPLACE FUNCTION salesperson_stats(p_tenant UUID, p_from DATE, p_to DATE)
RETURNS TABLE (
  salesperson_id UUID,
  sales NUMERIC,
  challans INT,
  customers INT,
  sites INT,
  collected NUMERIC,
  quotations INT,
  quotations_converted INT
)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  WITH ch AS (
    SELECT c.id, coalesce(c.total_amount, 0) AS amt, c.customer_id, c.site_id,
           CASE WHEN cardinality(c.salesperson_ids) = 0 THEN ARRAY[NULL::uuid] ELSE c.salesperson_ids END AS ids
    FROM challans c
    WHERE c.tenant_id = p_tenant AND c.date BETWEEN p_from AND p_to
  ),
  ch_agg AS (
    SELECT sp, sum(amt / cardinality(ids)) AS sales, count(*)::int AS challans,
           count(DISTINCT customer_id)::int AS customers, count(DISTINCT site_id)::int AS sites
    FROM ch, unnest(ids) AS sp
    GROUP BY sp
  ),
  pay AS (
    SELECT p.amount,
           coalesce(nullif(c1.salesperson_ids, '{}'), nullif(c2.salesperson_ids, '{}'),
                    nullif(s.salesperson_ids, '{}'),
                    CASE WHEN c1.id IS NOT NULL OR c2.id IS NOT NULL OR s.id IS NOT NULL
                         THEN ARRAY[NULL::uuid] END) AS ids
    FROM payments p
    LEFT JOIN challans c1 ON c1.id = p.challan_id
    LEFT JOIN LATERAL (
      SELECT c.id, c.salesperson_ids FROM challans c
      WHERE c.linked_payment_id = p.id AND c.tenant_id = p_tenant LIMIT 1
    ) c2 ON true
    LEFT JOIN sites s ON s.id = p.site_id
    WHERE p.tenant_id = p_tenant AND p.payment_date BETWEEN p_from AND p_to
  ),
  pay_agg AS (
    SELECT sp, sum(amount / cardinality(ids)) AS collected
    FROM pay, unnest(ids) AS sp
    WHERE ids IS NOT NULL
    GROUP BY sp
  ),
  q AS (
    SELECT CASE WHEN cardinality(q.salesperson_ids) = 0 THEN ARRAY[NULL::uuid] ELSE q.salesperson_ids END AS ids,
           q.converted_to_challan_id IS NOT NULL AS converted
    FROM quotations q
    WHERE q.tenant_id = p_tenant AND q.date BETWEEN p_from AND p_to
  ),
  q_agg AS (
    SELECT sp, count(*)::int AS quotations, count(*) FILTER (WHERE converted)::int AS converted
    FROM q, unnest(ids) AS sp
    GROUP BY sp
  ),
  keys AS (
    SELECT sp FROM ch_agg UNION SELECT sp FROM pay_agg UNION SELECT sp FROM q_agg
  )
  SELECT k.sp,
         coalesce(a.sales, 0), coalesce(a.challans, 0), coalesce(a.customers, 0), coalesce(a.sites, 0),
         coalesce(p.collected, 0), coalesce(qa.quotations, 0), coalesce(qa.converted, 0)
  FROM keys k
  LEFT JOIN ch_agg a ON a.sp IS NOT DISTINCT FROM k.sp
  LEFT JOIN pay_agg p ON p.sp IS NOT DISTINCT FROM k.sp
  LEFT JOIN q_agg qa ON qa.sp IS NOT DISTINCT FROM k.sp
$$;

-- Sales per salesperson per month (same equal-split rule).
CREATE OR REPLACE FUNCTION salesperson_monthly(p_tenant UUID, p_from DATE, p_to DATE)
RETURNS TABLE (month DATE, salesperson_id UUID, sales NUMERIC)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT date_trunc('month', c.date)::date, sp,
         sum(coalesce(c.total_amount, 0) / cardinality(ids))
  FROM (
    SELECT c.date, c.total_amount,
           CASE WHEN cardinality(c.salesperson_ids) = 0 THEN ARRAY[NULL::uuid] ELSE c.salesperson_ids END AS ids
    FROM challans c
    WHERE c.tenant_id = p_tenant AND c.date BETWEEN p_from AND p_to
  ) c, unnest(c.ids) AS sp
  GROUP BY 1, 2
$$;

-- Logged-in users only (RLS still limits them to their own tenants)
REVOKE EXECUTE ON FUNCTION salesperson_old_spellings(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION apply_salesperson_match(UUID, TEXT, UUID[], BOOLEAN) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION salesperson_stats(UUID, DATE, DATE) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION salesperson_monthly(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION salesperson_old_spellings(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION apply_salesperson_match(UUID, TEXT, UUID[], BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION salesperson_stats(UUID, DATE, DATE) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION salesperson_monthly(UUID, DATE, DATE) TO authenticated, service_role;
