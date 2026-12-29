-- Speeds up next_challan_number(): it takes max(_series_rank) and then
-- max(_series_within) per tenant, which read every challan of the tenant twice
-- (about 60 ms for a shop with 11,000 challans, on every form open and save).
-- Additive: an index only, no data or function change.
-- Applied to the live project on 2026-12-24.
create index if not exists idx_challans_tenant_series
  on public.challans (tenant_id, public._series_rank(challan_number), public._series_within(challan_number));
