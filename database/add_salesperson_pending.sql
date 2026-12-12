-- Pending payment per salesperson (Salespersons page), as of today.
--
-- Payments are recorded against the customer, not a challan, so the unpaid
-- part of a customer's balance is placed on their challans oldest first:
-- the customer's payments clear their oldest challans first, and whatever is
-- still unpaid stays with the salesperson(s) on that challan. A challan with
-- no salesperson falls back to the customer's salesperson; with neither it is
-- "Not assigned" (salesperson_id NULL). Goods returns credited on a challan
-- reduce that challan first. A challan with two salespersons gives each half.
-- Per customer the rows add up to the ledger's pending balance
-- (total_billed - total_returned - total_paid), never below zero.
--
-- One row per (salesperson, customer) with something pending.
CREATE OR REPLACE FUNCTION salesperson_pending(p_tenant uuid)
RETURNS TABLE (
  salesperson_id uuid,
  customer_id uuid,
  customer_name text,
  pending numeric,
  unpaid_challans integer,
  oldest_unpaid date
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH ch AS (
    SELECT c.id, c.customer_id, c.date, c.created_at,
           coalesce(c.total_amount, 0)
             - coalesce((SELECT sum(r.total_amount) FROM challan_returns r WHERE r.challan_id = c.id), 0) AS net,
           coalesce(nullif(c.salesperson_ids, '{}'), nullif(cu.salesperson_ids, '{}'), ARRAY[NULL::uuid]) AS ids,
           cu.total_paid, cu.name AS customer_name
    FROM challans c
    JOIN customers cu ON cu.id = c.customer_id
    WHERE c.tenant_id = p_tenant
  ),
  alloc AS (
    SELECT ch.*,
           sum(net) OVER (PARTITION BY customer_id ORDER BY date, created_at, id ROWS UNBOUNDED PRECEDING) AS cum
    FROM ch
  ),
  unpaid AS (
    SELECT a.*, greatest(0, least(a.net, a.cum - a.total_paid)) AS owed
    FROM alloc a
  )
  SELECT sp, u.customer_id, max(u.customer_name),
         sum(u.owed / cardinality(u.ids)),
         count(*)::int,
         min(u.date)
  FROM unpaid u, unnest(u.ids) AS sp
  WHERE u.owed > 0
  GROUP BY sp, u.customer_id
$$;
