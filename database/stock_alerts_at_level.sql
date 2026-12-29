-- Stock alerts: an item is low when its total stock is AT or below its level
-- (was: strictly below). Setting "low level 25" now flags the item at 25, so
-- "Make PO from low stock" and the alert cards pick it up. Items at the level
-- go on a PO with quantity 1 (shortfall, at least 1); edit it in the draft.
-- The app mirrors this in src/lib/stock-levels.js (stockStatus).
--
-- Same signature and columns; only the HAVING changes (< → <=).

CREATE OR REPLACE FUNCTION public.stock_alert_items(p_tenant uuid)
RETURNS TABLE(product_key text, inventory_id uuid, company_id uuid, product_type text, grade text, measurement text, thickness text, real_name text, quantity numeric, low_level numeric)
LANGUAGE sql STABLE
SET search_path TO 'public'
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
  HAVING sum(i.quantity) <= sl.low_level
$$;
