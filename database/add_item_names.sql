-- Item names (optional per-tenant feature 'item_aliases', switched on by the
-- super admin): one stock item can be billed under several names. The name
-- picked on a challan/quotation line is stored in its description as before
-- (and printed as-is); the line stays linked to the real inventory row, so
-- stock and reports keep using the real item.
--
-- Names belong to the PRODUCT (type + company + grade + size + thickness), not
-- to one warehouse's inventory row, so they work in every warehouse.
--
-- Additive: a new table and new functions only. Old app builds ignore them.

-- Product identity shared by item_names and the lookups below. The app mirrors
-- it in src/lib/item-name-key.js (productKey) — keep the two in step.
CREATE OR REPLACE FUNCTION public.item_product_key(
  p_type text, p_company uuid, p_grade text, p_measurement text, p_thickness text
) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT lower(concat_ws('|',
    coalesce(trim(p_type), ''),
    coalesce(p_company::text, ''),
    coalesce(trim(p_grade), ''),
    coalesce(trim(p_measurement), ''),
    coalesce(trim(p_thickness), '')
  ))
$$;

CREATE TABLE IF NOT EXISTS public.item_names (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_type text NOT NULL,
  company_id   uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  grade        text,
  measurement  text,
  thickness    text,
  product_key  text GENERATED ALWAYS AS (public.item_product_key(product_type, company_id, grade, measurement, thickness)) STORED,
  name         text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  name_key     text GENERATED ALWAYS AS (lower(trim(name))) STORED,
  created_by   uuid DEFAULT auth.uid(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT item_names_unique UNIQUE (tenant_id, product_key, name_key)
);

ALTER TABLE public.item_names ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON public.item_names;
CREATE POLICY "Tenant isolation" ON public.item_names
  FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

COMMENT ON TABLE public.item_names IS 'Other names a stock product is billed under (feature item_aliases)';

-- Name each product was last billed under to one customer, across challans and
-- quotations (newest wins). Read from history; nothing extra is stored.
CREATE OR REPLACE FUNCTION public.item_names_last_billed(p_tenant uuid, p_customer uuid)
RETURNS TABLE (product_key text, name text)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT DISTINCT ON (x.k) x.k, x.d
  FROM (
    SELECT item_product_key(i.product_type, i.company_id, i.grade, i.measurement, i.thickness) AS k,
           trim(ci.description) AS d, c.date AS dt, ci.created_at AS ca
    FROM challans c
    JOIN challan_items ci ON ci.challan_id = c.id
    JOIN inventory i ON i.id = ci.inventory_id
    WHERE c.tenant_id = p_tenant AND c.customer_id = p_customer
      AND trim(coalesce(ci.description, '')) <> ''
    UNION ALL
    SELECT item_product_key(i.product_type, i.company_id, i.grade, i.measurement, i.thickness),
           trim(qi.description), q.date, qi.created_at
    FROM quotations q
    JOIN quotation_items qi ON qi.quotation_id = q.id
    JOIN inventory i ON i.id = qi.inventory_id
    WHERE q.tenant_id = p_tenant AND q.customer_id = p_customer
      AND trim(coalesce(qi.description, '')) <> ''
  ) x
  ORDER BY x.k, x.dt DESC NULLS LAST, x.ca DESC
$$;

-- Item names screen: one row per product (with a representative inventory id),
-- its names, filtered by search words (real name or any name) and company.
CREATE OR REPLACE FUNCTION public.item_name_products(
  p_tenant uuid,
  p_search text DEFAULT NULL,
  p_company uuid DEFAULT NULL,
  p_only_named boolean DEFAULT false,
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
)
RETURNS TABLE (product_key text, inventory_id uuid, company_id uuid, product_type text,
               measurement text, thickness text, real_name text, names jsonb, total bigint)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  WITH products AS (
    SELECT DISTINCT ON (k) k, p.id, p.company_id, p.product_type, p.measurement, p.thickness, p.real_name
    FROM (
      SELECT item_product_key(i.product_type, i.company_id, i.grade, i.measurement, i.thickness) AS k,
             i.id, i.company_id, i.product_type, i.measurement, i.thickness, i.created_at,
             concat_ws(' ', nullif(trim(co.name), ''), nullif(trim(i.product_type), ''), nullif(trim(i.grade), ''),
                       nullif(trim(i.measurement), ''), nullif(trim(i.thickness), '')) AS real_name
      FROM inventory i
      LEFT JOIN companies co ON co.id = i.company_id
      WHERE i.tenant_id = p_tenant
        AND (p_company IS NULL OR i.company_id = p_company)
    ) p
    ORDER BY k, p.created_at
  ),
  named AS (
    SELECT n.product_key AS k,
           jsonb_agg(jsonb_build_object('id', n.id, 'name', n.name) ORDER BY n.name_key) AS names,
           string_agg(n.name, ' ') AS all_names
    FROM item_names n
    WHERE n.tenant_id = p_tenant
    GROUP BY n.product_key
  ),
  filtered AS (
    SELECT pr.*, nm.names
    FROM products pr
    LEFT JOIN named nm ON nm.k = pr.k
    WHERE (NOT p_only_named OR nm.names IS NOT NULL)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(string_to_array(lower(trim(coalesce(p_search, ''))), ' ')) w
        WHERE w <> '' AND position(w IN lower(pr.real_name || ' ' || coalesce(nm.all_names, ''))) = 0
      )
  )
  SELECT f.k, f.id, f.company_id, f.product_type, f.measurement, f.thickness, f.real_name,
         coalesce(f.names, '[]'::jsonb), count(*) OVER ()
  FROM filtered f
  ORDER BY lower(f.real_name)
  LIMIT greatest(1, least(p_limit, 2000)) OFFSET greatest(0, p_offset)
$$;

REVOKE EXECUTE ON FUNCTION public.item_names_last_billed(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.item_name_products(uuid, text, uuid, boolean, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.item_names_last_billed(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.item_name_products(uuid, text, uuid, boolean, int, int) TO authenticated, service_role;
