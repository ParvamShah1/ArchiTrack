-- Inventory → Set up items: correct a mistyped code. A code is one value of
-- the product type's single dimension (grade / size / thickness) and is stored
-- on every table that identifies a product by its fields, so the rename has to
-- happen everywhere in one transaction:
--   product_config (the type's list), inventory (every company and warehouse),
--   stock_levels, item_names, item_suppliers, purchase_order_items,
--   stock_transfers, and the product_key text on po_skipped / pending_items.
-- Stock quantities, levels, other names and supplier all stay with the item.
-- What was already printed or sent keeps its text (challan and purchase bill
-- lines, sent purchase orders); lines on DRAFT purchase orders are renamed.
--
-- Refused when another item of the type already has the new code.
-- Additive: two new functions only.

-- Same rule as the app (lib/item-setup.js normalizeCode): "8x4", "8×4",
-- "8 X 4" are one value.
CREATE OR REPLACE FUNCTION public.item_code_norm(v text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT translate(lower(regexp_replace(coalesce(v, ''), '\s+', '', 'g')), '×✕✖*', 'xxxx')
$$;

CREATE OR REPLACE FUNCTION public.rename_item_code(p_tenant uuid, p_type text, p_field text, p_old text, p_new text)
RETURNS int
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_new text := trim(regexp_replace(coalesce(p_new, ''), '\s+', ' ', 'g'));
  v_cfg text;
  v_clash boolean;
  v_rows int;
  -- the three product fields as they will read after the rename
  e_grade text := CASE WHEN p_field = 'grade' THEN '$4' ELSE 'grade' END;
  e_meas  text := CASE WHEN p_field = 'measurement' THEN '$4' ELSE 'measurement' END;
  e_thick text := CASE WHEN p_field = 'thickness' THEN '$4' ELSE 'thickness' END;
  t text;
BEGIN
  IF p_field NOT IN ('grade', 'measurement', 'thickness') THEN RAISE EXCEPTION 'Unknown field'; END IF;
  v_cfg := CASE p_field WHEN 'grade' THEN 'grades' WHEN 'measurement' THEN 'measurements' ELSE 'thicknesses' END;
  IF p_old IS NULL OR p_old = '' THEN RAISE EXCEPTION 'Item not found'; END IF;
  IF v_new = '' OR length(v_new) > 80 THEN RAISE EXCEPTION 'Enter a code (up to 80 characters)'; END IF;
  IF v_new = p_old THEN RETURN 0; END IF;

  PERFORM pg_advisory_xact_lock(hashtext('itemcode:' || p_tenant::text));

  -- Another item of this type already has the new code?
  EXECUTE format($q$
    SELECT EXISTS (SELECT 1 FROM inventory WHERE tenant_id = $1 AND product_type = $2
                     AND %1$I IS DISTINCT FROM $3 AND item_code_norm(%1$I) = item_code_norm($4))
        OR EXISTS (SELECT 1 FROM product_config pc, unnest(pc.%2$I) v WHERE pc.tenant_id = $1 AND pc.product_type = $2
                     AND item_code_norm(v) <> item_code_norm($3) AND item_code_norm(v) = item_code_norm($4))
  $q$, p_field, v_cfg) INTO v_clash USING p_tenant, p_type, p_old, v_new;
  IF v_clash THEN RAISE EXCEPTION '% is already an item here', v_new; END IF;

  -- Keys stored as text: map each company's old product key to its new one
  FOREACH t IN ARRAY ARRAY['po_skipped', 'pending_items'] LOOP
    EXECUTE format($q$
      WITH m AS (
        SELECT DISTINCT item_product_key(product_type, company_id, grade, measurement, thickness) AS old_key,
                        item_product_key(product_type, company_id, %2$s, %3$s, %4$s) AS new_key
        FROM inventory WHERE tenant_id = $1 AND product_type = $2 AND %5$I = $3)
      UPDATE %1$I s SET product_key = m.new_key FROM m
      WHERE s.tenant_id = $1 AND s.product_key = m.old_key AND m.old_key <> m.new_key
    $q$, t, e_grade, e_meas, e_thick, p_field) USING p_tenant, p_type, p_old, v_new;
  END LOOP;

  -- Leftovers under the new code from an item removed earlier would clash; no
  -- stock row has that code (checked above), so nothing uses them.
  FOREACH t IN ARRAY ARRAY['stock_levels', 'item_names', 'item_suppliers'] LOOP
    EXECUTE format($q$
      DELETE FROM %1$I WHERE tenant_id = $1 AND product_type = $2
        AND %2$I IS DISTINCT FROM $3 AND lower(trim(%2$I)) = lower($4)
    $q$, t, p_field) USING p_tenant, p_type, p_old, v_new;
  END LOOP;

  -- Draft purchase order lines get the corrected name; sent ones keep theirs
  EXECUTE format($q$
    UPDATE purchase_order_items i SET description = po_line_name(i.company_id, %1$s, %2$s, %3$s)
    FROM purchase_orders po
    WHERE po.id = i.po_id AND po.status = 'draft'
      AND i.tenant_id = $1 AND i.product_type = $2 AND i.%4$I = $3
      AND i.description = po_line_name(i.company_id, i.grade, i.measurement, i.thickness)
  $q$, replace(e_grade, 'grade', 'i.grade'), replace(e_meas, 'measurement', 'i.measurement'),
       replace(e_thick, 'thickness', 'i.thickness'), p_field) USING p_tenant, p_type, p_old, v_new;

  FOREACH t IN ARRAY ARRAY['stock_levels', 'item_names', 'item_suppliers', 'purchase_order_items', 'stock_transfers'] LOOP
    EXECUTE format('UPDATE %1$I SET %2$I = $4 WHERE tenant_id = $1 AND product_type = $2 AND %2$I = $3', t, p_field)
      USING p_tenant, p_type, p_old, v_new;
  END LOOP;

  EXECUTE format('UPDATE inventory SET %1$I = $4 WHERE tenant_id = $1 AND product_type = $2 AND %1$I = $3', p_field)
    USING p_tenant, p_type, p_old, v_new;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN RAISE EXCEPTION 'Item not found'; END IF;

  -- The type's list: same position, new text
  EXECUTE format($q$
    UPDATE product_config pc
    SET %1$I = ARRAY(SELECT CASE WHEN item_code_norm(v) = item_code_norm($3) THEN $4 ELSE v END
                     FROM unnest(pc.%1$I) WITH ORDINALITY AS u(v, n) ORDER BY n)
    WHERE pc.tenant_id = $1 AND pc.product_type = $2
  $q$, v_cfg) USING p_tenant, p_type, p_old, v_new;

  RETURN v_rows;
END $$;

REVOKE EXECUTE ON FUNCTION public.rename_item_code(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rename_item_code(uuid, text, text, text, text) TO authenticated, service_role;
