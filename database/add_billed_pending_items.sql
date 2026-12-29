-- Pending goods billed on the same challan.
--
-- A challan line's `quantity` is what the customer ordered and is billed for.
-- `pending_quantity` is the part of it still to be delivered, so
-- quantity - pending_quantity is what has left the stock.
--
-- Additive: every existing line gets 0 (fully delivered), which is what
-- those lines already mean.

ALTER TABLE challan_items
  ADD COLUMN IF NOT EXISTS pending_quantity NUMERIC NOT NULL DEFAULT 0;
