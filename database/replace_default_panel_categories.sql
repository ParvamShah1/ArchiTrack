-- Corrects the initial panel-category seed: the five placeholder categories are
-- replaced by the seven real laminate categories.
--
-- Safe because the originals were seeded automatically and never used — verified
-- that 0 panels referenced any category at the time this ran. Only those five
-- exact names are removed, so anything a tenant created for themselves (e.g.
-- "PLY") is preserved, and the guard below refuses to drop a category that has
-- since been assigned to a panel.
DELETE FROM panel_categories
WHERE name IN ('Laminate', 'Acrylic', 'Veneer', 'PVC', 'Louvers')
  AND id NOT IN (SELECT category_id FROM panels WHERE category_id IS NOT NULL);

-- Keep this list in sync with DEFAULT_PANEL_CATEGORIES in src/lib/constants.js.
INSERT INTO panel_categories (tenant_id, name, sort_order)
SELECT t.id, d.name, d.sort_order
FROM tenants t
CROSS JOIN (VALUES
  ('Wooden Laminate', 0),
  ('Marble Laminate', 1),
  ('Solid Colour Laminate', 2),
  ('Floral Laminate', 3),
  ('Abstract Laminate', 4),
  ('Rustik Laminate', 5),
  ('Digital Laminate', 6)
) AS d(name, sort_order)
ON CONFLICT DO NOTHING;

-- Push any surviving tenant-created categories below the defaults in the list.
UPDATE panel_categories c
SET sort_order = 7 + sub.rn
FROM (
  SELECT id, row_number() OVER (PARTITION BY tenant_id ORDER BY created_at) - 1 AS rn
  FROM panel_categories
  WHERE name NOT IN ('Wooden Laminate', 'Marble Laminate', 'Solid Colour Laminate',
                     'Floral Laminate', 'Abstract Laminate', 'Rustik Laminate',
                     'Digital Laminate')
) sub
WHERE c.id = sub.id;
