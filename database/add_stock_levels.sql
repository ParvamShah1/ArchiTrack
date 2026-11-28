-- Stock alerts (optional per-tenant feature 'stock_alerts', switched on by the
-- super admin): a low-stock level per product. Only products with a level are
-- "tracked" — most inventory rows are generated sizes the shop never stocks,
-- so an untracked item at 0 is not an alert.
--
--   Out of stock: tracked, total quantity <= 0
--   Low stock:    tracked, 0 < total quantity < level
--
-- Levels belong to the PRODUCT (same key as item_names: type + company + grade
-- + size + thickness), and are compared with the total over all warehouses.
--
-- Additive: a new table and new functions only. Old app builds ignore them.

CREATE TABLE IF NOT EXISTS public.stock_levels (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_type text NOT NULL,
  company_id   uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  grade        text,
  measurement  text,
  thickness    text,
  product_key  text GENERATED ALWAYS AS (public.item_product_key(product_type, company_id, grade, measurement, thickness)) STORED,
  low_level    numeric(12,2) NOT NULL CHECK (low_level > 0 AND low_level <= 1000000),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_levels_unique UNIQUE (tenant_id, product_key)
);

ALTER TABLE public.stock_levels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant isolation" ON public.stock_levels;
CREATE POLICY "Tenant isolation" ON public.stock_levels
  FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

COMMENT ON TABLE public.stock_levels IS 'Low-stock level per product (feature stock_alerts)';

-- Tracked products that are out of stock or below their level, with the total
-- quantity over all warehouses. Products with no inventory rows left (a size
-- removed from the setup) are skipped.
CREATE OR REPLACE FUNCTION public.stock_alert_items(p_tenant uuid)
RETURNS TABLE (product_key text, inventory_id uuid, company_id uuid, product_type text, grade text,
               measurement text, thickness text, real_name text, quantity numeric, low_level numeric)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT sl.product_key,
         (array_agg(i.id ORDER BY i.created_at))[1],
         sl.company_id, sl.product_type, sl.grade, sl.measurement, sl.thickness,
         concat_ws(' ', nullif(trim(co.name), ''), nullif(trim(sl.product_type), ''), nullif(trim(sl.grade), ''),
                   nullif(trim(sl.measurement), ''), nullif(trim(sl.thickness), '')),
         sum(i.quantity),
         sl.low_level
  FROM stock_levels sl
  JOIN inventory i
    ON i.tenant_id = sl.tenant_id
   AND item_product_key(i.product_type, i.company_id, i.grade, i.measurement, i.thickness) = sl.product_key
  LEFT JOIN companies co ON co.id = sl.company_id
  WHERE sl.tenant_id = p_tenant
  GROUP BY sl.id, co.name
  HAVING sum(i.quantity) < sl.low_level
$$;

-- Stock levels screen: one row per product (with a representative inventory
-- id), its total quantity and level, filtered by search words and company.
CREATE OR REPLACE FUNCTION public.stock_level_products(
  p_tenant uuid,
  p_search text DEFAULT NULL,
  p_company uuid DEFAULT NULL,
  p_only_tracked boolean DEFAULT false,
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
)
RETURNS TABLE (product_key text, inventory_id uuid, company_id uuid, product_type text, grade text,
               measurement text, thickness text, real_name text, quantity numeric, low_level numeric, total bigint)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  WITH rows AS (
    SELECT item_product_key(i.product_type, i.company_id, i.grade, i.measurement, i.thickness) AS k,
           i.id, i.company_id, i.product_type, i.grade, i.measurement, i.thickness, i.quantity, i.created_at,
           concat_ws(' ', nullif(trim(co.name), ''), nullif(trim(i.product_type), ''), nullif(trim(i.grade), ''),
                     nullif(trim(i.measurement), ''), nullif(trim(i.thickness), '')) AS real_name
    FROM inventory i
    LEFT JOIN companies co ON co.id = i.company_id
    WHERE i.tenant_id = p_tenant
      AND (p_company IS NULL OR i.company_id = p_company)
  ),
  products AS (
    SELECT DISTINCT ON (k) k, id, company_id, product_type, grade, measurement, thickness, real_name
    FROM rows
    ORDER BY k, created_at
  ),
  totals AS (
    SELECT k, sum(quantity) AS qty FROM rows GROUP BY k
  ),
  filtered AS (
    SELECT p.*, t.qty, sl.low_level
    FROM products p
    JOIN totals t ON t.k = p.k
    LEFT JOIN stock_levels sl ON sl.tenant_id = p_tenant AND sl.product_key = p.k
    WHERE (NOT p_only_tracked OR sl.low_level IS NOT NULL)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(string_to_array(lower(trim(coalesce(p_search, ''))), ' ')) w
        WHERE w <> '' AND position(w IN lower(p.real_name)) = 0
      )
  )
  SELECT f.k, f.id, f.company_id, f.product_type, f.grade, f.measurement, f.thickness, f.real_name,
         f.qty, f.low_level, count(*) OVER ()
  FROM filtered f
  ORDER BY lower(f.real_name)
  LIMIT greatest(1, least(p_limit, 2000)) OFFSET greatest(0, p_offset)
$$;

REVOKE EXECUTE ON FUNCTION public.stock_alert_items(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.stock_level_products(uuid, text, uuid, boolean, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_alert_items(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.stock_level_products(uuid, text, uuid, boolean, int, int) TO authenticated, service_role;
