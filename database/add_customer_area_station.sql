-- Customer address: Area, City, Station (all optional). City already exists
-- (customers.city, from the accounting fields); this adds Area and Station.
-- Station = the transport / booking station goods are dispatched to; the form
-- shows it only for businesses with a wholesale feature on.
--
-- Additive: two nullable columns. Old app builds ignore them.

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS area text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS station text;

COMMENT ON COLUMN public.customers.area IS 'Customer address: area / locality (optional)';
COMMENT ON COLUMN public.customers.station IS 'Transport / booking station goods are sent to (optional, wholesale)';
