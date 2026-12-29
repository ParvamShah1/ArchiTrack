-- Admin → Usage: how much each business used the app. Read-only; changes no
-- data. Returns one JSON list so the 1,000-row API limit can't cut it short.
--
-- security definer because "last opened" comes from auth.sessions. Only the
-- service role may call it, and the server action checks for a super admin.
-- Undo: drop function public.admin_tenant_usage();
create or replace function public.admin_tenant_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with ev(tenant_id, at, feature) as (
  select tenant_id, created_at, 'challans' from public.challans
  union all select tenant_id, created_at, 'challans' from public.challan_returns
  union all select tenant_id, created_at, 'quotations' from public.quotations
  union all select tenant_id, created_at, 'payments' from public.payments
  union all select tenant_id, created_at, 'customers' from public.customers
  union all select tenant_id, created_at, 'sites' from public.sites
  union all select tenant_id, created_at, 'sites' from public.laminate_entries
  -- New stock rows are made in bulk by the app, so only later edits count.
  union all select tenant_id, updated_at, 'inventory' from public.inventory
    where updated_at > created_at + interval '1 minute'
  union all select tenant_id, created_at, 'inventory' from public.stock_transfers
  union all select tenant_id, created_at, 'purchases' from public.purchases
  union all select tenant_id, created_at, 'purchases' from public.purchase_orders
  union all select tenant_id, created_at, 'purchases' from public.creditor_payments
  union all select tenant_id, created_at, 'code_to_code' from public.code_orders
),
today as (select (now() at time zone 'Asia/Kolkata')::date as d),
by_day as (
  select tenant_id, feature, (at at time zone 'Asia/Kolkata')::date as d, count(*) as n, max(at) as last_at
  from ev where at is not null group by 1, 2, 3
),
totals as (
  select b.tenant_id,
    max(b.last_at) as last_entry,
    count(distinct b.d) filter (where b.d > t.d - 7) as days_7,
    count(distinct b.d) filter (where b.d > t.d - 30) as days_30
  from by_day b cross join today t group by 1
),
bills as (
  select c.tenant_id,
    count(*) filter (where (c.created_at at time zone 'Asia/Kolkata')::date > t.d - 30) as challans_30,
    count(*) filter (where (c.created_at at time zone 'Asia/Kolkata')::date between t.d - 59 and t.d - 30) as challans_prev_30
  from public.challans c cross join today t group by 1
),
days as (
  select tenant_id, jsonb_object_agg(d, n) as days from (
    select b.tenant_id, b.d, sum(b.n) as n from by_day b cross join today t
    where b.d > t.d - 30 group by 1, 2
  ) x group by 1
),
features as (
  select tenant_id, jsonb_object_agg(feature, jsonb_build_object('last', last_at, 'count_30', n30)) as features from (
    select b.tenant_id, b.feature, max(b.last_at) as last_at,
      coalesce(sum(b.n) filter (where b.d > t.d - 30), 0) as n30
    from by_day b cross join today t group by 1, 2
  ) x group by 1
),
seen as (
  select s.user_id, max(greatest(s.created_at, s.refreshed_at at time zone 'UTC')) as last_open
  from auth.sessions s group by 1
),
members as (
  select m.tenant_id,
    max(greatest(seen.last_open, u.last_sign_in_at)) as last_open,
    jsonb_agg(jsonb_build_object(
      'email', coalesce(m.email, u.email), 'role', m.role,
      'last_open', greatest(seen.last_open, u.last_sign_in_at)
    ) order by greatest(seen.last_open, u.last_sign_in_at) desc nulls last) as members
  from public.tenant_members m
  left join auth.users u on u.id = m.user_id
  left join seen on seen.user_id = m.user_id
  group by 1
)
select coalesce(jsonb_agg(jsonb_build_object(
  'id', t.id, 'name', btrim(t.name), 'phone', t.phone,
  'is_active', t.is_active is not false, 'created_at', t.created_at,
  'last_entry', totals.last_entry, 'last_open', members.last_open,
  'days_7', coalesce(totals.days_7, 0), 'days_30', coalesce(totals.days_30, 0),
  'challans_30', coalesce(bills.challans_30, 0), 'challans_prev_30', coalesce(bills.challans_prev_30, 0),
  'days', coalesce(days.days, '{}'::jsonb),
  'features', coalesce(features.features, '{}'::jsonb),
  'members', coalesce(members.members, '[]'::jsonb)
) order by t.name), '[]'::jsonb)
from public.tenants t
left join totals on totals.tenant_id = t.id
left join bills on bills.tenant_id = t.id
left join days on days.tenant_id = t.id
left join features on features.tenant_id = t.id
left join members on members.tenant_id = t.id;
$$;

revoke all on function public.admin_tenant_usage() from public, anon, authenticated;
grant execute on function public.admin_tenant_usage() to service_role;
