# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

SwatikPly — a **multi-tenant SaaS** store management system for plywood/board retail businesses. Tracks inventory (Plywood, Board, MDF, Flexi), customers, challans (delivery notes), payments, and sales reports. Each business (tenant) gets isolated data, customizable branding, and per-tenant product configuration.

## Commands

- `npm run dev` — start dev server (Next.js 16, port 3000)
- `npm run build` — production build
- `npm run lint` — ESLint

## Tech Stack

- **Framework**: Next.js 16 (App Router) with React 19, JavaScript (no TypeScript)
- **Database**: Supabase (PostgreSQL with RLS) — multi-tenant via `tenant_id` column on every table
- **Styling**: Tailwind CSS 3 + Radix UI primitives (brand colors via CSS custom properties)
- **Forms**: react-hook-form + zod validation
- **Icons**: lucide-react
- **PDF**: jspdf + html2canvas (for challan printing)

## Architecture

### Multi-Tenancy
- Every business table has a `tenant_id UUID NOT NULL` column
- RLS policies use `get_user_tenant_ids()` function to isolate data per tenant
- Active tenant stored in `x-tenant-id` httpOnly cookie, managed by middleware
- Tenant context: `src/lib/tenant.js` provides `getTenantId()`, `getTenant()`, `setTenantCookie()`
- Branding (name, logo, color, GSTIN) is per-tenant and stored in `tenants` table

### Supabase Clients (src/lib/supabase/)
Three Supabase client factories — use the right one:
- `server.js` → `createClient()` — for Server Components and Server Actions (cookie-based auth)
- `client.js` → `createClient()` — for Client Components (browser auth)
- `service.js` → `createServiceClient()` — bypasses RLS using service_role key, **server-side only**, used primarily in `onboard.js` for initial tenant/member creation before RLS context exists

### Server Actions (src/app/actions/)
All data mutations and queries go through Server Actions (`'use server'`). Each domain has its own file: `auth.js`, `inventory.js`, `challans.js`, `customers.js`, `payments.js`, `companies.js`, `sites.js`, `laminates.js`, `reports.js`, `tenant.js`, `onboard.js`, `product-config.js`, `inventory-generator.js`. **Every action that touches business data must call `getTenantId()` and scope queries with `.eq('tenant_id', tenantId)`.** Actions use `revalidatePath()` after mutations. Error convention: actions return `{ error: string }` on failure or `{ success: true, data: ... }` on success.

### Auth & Roles
- Middleware (`src/middleware.js`) protects all routes and handles tenant resolution:
  - No tenant cookie + 0 tenants → redirect to `/onboard`
  - No tenant cookie + 1 tenant → auto-set cookie
  - No tenant cookie + multiple tenants → redirect to `/select-tenant`
- Role system via `tenant_members` table: `owner`, `manager`, `staff`, `viewer`
- `owner` has same permissions as `manager` but cannot be removed
- Dashboard sales reports are manager/owner-only

### Per-staff access (permissions)
The owner can change what each non-owner member may see and do (Settings → Team → Access). `src/lib/permissions.js` lists every permission (`module.action`, e.g. `challans.delete`) with its **default per role, which is exactly what that role could do before** — a member with nothing custom behaves as their role always did. Only the boxes that differ from the role default are stored, in `tenant_members.permissions` (JSON, NULL = role defaults; written server-side only — a DB trigger stops logged-in users changing `role`/`permissions` directly).
- Server: `permissionError('challans.edit')` in actions, `requirePermissionPage(...)` / `can(...)` / `getPermissions()` in pages and layouts (`src/lib/permission-guard.js`). **Check a permission, not a role**, for anything in that list; hiding a button is never the only protection.
- Client: `const can = useCan()` (`src/components/permissions-context.js`, set by the dashboard layout).
- Owner always has everything. A module's `view` off switches off the rest of that module. Settings, team and challan headers stay owner-only (role check).
- New feature → add its permissions to `PERMISSION_MODULES` with role defaults; the Access screen picks them up.

### Route Structure
All app routes are under `src/app/`:
- `/login` — auth page (generic branding)
- `/onboard` — new business setup form
- `/select-tenant` — tenant picker (for users with multiple businesses)
- `/dashboard` — main dashboard (sales reports for managers)
- `/dashboard/inventory` — inventory management with sub-routes per product type (plywood, board, mdf, flexi)
- `/dashboard/inventory/companies` — plywood company management
- `/dashboard/inventory/board-companies` — board company management
- `/dashboard/challans` — delivery challans (create, view, print with dynamic tenant branding)
- `/dashboard/customers` — customer management with payment tracking
- `/dashboard/customers/[id]/payments` — per-customer payment history (manager/owner only)
- `/dashboard/sites` — site/project management with laminate tracking
- `/dashboard/settings` — business info and product config editor

### Database Schema
SQL migrations live in `database/`. Core tables (all with `tenant_id`):
- `tenants` — business info, branding, GSTIN
- `tenant_members` — user↔tenant mapping with roles
- `product_config` — per-tenant measurement/thickness/grade options
- `companies`, `inventory`, `customers`, `challans`, `challan_items`, `payments`, `sites`, `laminate_entries`

All tables use UUID primary keys and have RLS enabled for authenticated users. Challan numbers are per-tenant unique, generated via `next_challan_number()` PostgreSQL function with advisory locks (race-safe). 999 opens the next letter book; a shop already counting past 999 in plain numbers carries on from its latest run (`database/challan_number_follows_shop_series.sql`).

### Warehouses
Tenants can split stock across multiple warehouses (`warehouses` table, `inventory.warehouse_id`). The catalog (product config, companies) is shared; only quantities differ per warehouse. Every tenant has one default warehouse (seeded as "Main"); a DB trigger fills `warehouse_id` on inserts that omit it, so older code paths keep working. `inventory-generator.js` fills the config cross product for every warehouse × company. Stock moves between warehouses go through `transferStock` in `warehouses.js` and are logged in `stock_transfers`. Warehouse UI (selector, Transfer button) only appears when a tenant has more than one warehouse. Challan/quotation items reference the warehouse-specific inventory row; nothing warehouse-related is stored on them.

### Pending goods on challans
For businesses with Purchase orders on (`isPendingItemsEnabled()` in `src/lib/pending-items.js`; no separate switch). A challan line's `quantity` is the full order and is what's billed; `pending_quantity` is the part still to be delivered. **Stock only ever moves by `deliveredQty(line)` (quantity − pending_quantity)**: use it, not `quantity`, anywhere a challan line touches stock or returns. `deliverPending()` lowers `pending_quantity` and the stock without billing. The older `pending_items` table holds lines that aren't billed yet (added by hand, or from before this); those are billed by making a challan for them.

The printed challan takes its lines from `printedLines()`: without prices it lists only what was delivered; once a pending line has an amount, it keeps every line with an ordered / delivered / pending note.

### Accounting ledger and receipts (paid module)
A customer has two separate ledgers, and nothing is ever in both. **Operations:** challans with `tax_invoice_id` NULL − their returns − `payments`. **Accounting:** opening balance (`party_opening_balances`) + active `sales_invoices` − active `credit_notes` − active `accounting_receipts` (`src/lib/accounting-ledger.js`, same screen and PDF with `?book=accounting`). Making a tax invoice sets `challans.tax_invoice_id` and moves payments made only for those challans into receipts; cancelling it puts both back (`database/accounting_separate_ledgers.sql`). **Any query that sums challans for money owed needs `.is('tax_invoice_id', null)`**; sales and quantity reports count every challan. An invoiced challan can't be edited or deleted (`src/lib/tax-invoice.js`). A receipt is matched to invoices in `accounting_receipt_allocations` (unmatched = on account). Receipts, invoices and credit notes are cancelled, never deleted, so numbers aren't reused.

**Credit notes** (`src/lib/credit-note.js`, `database/accounting_credit_notes.sql`) lower one tax invoice, for goods returned or a reduced rate. Stock is moved only by the return on the challan (`challan_returns`); the money only by the credit note, which lists the returns it covers in `source_return_ids`. A return made after its challan was invoiced and on no active credit note is "waiting". An invoice with an active credit note can't be edited or cancelled. The printed credit note follows CGST Rule 53(1A) and the receipt follows Tally's formal receipt.

### Product Types & Constants
Default measurements, thicknesses, and grades are in `src/lib/constants.js` (used as fallback). Per-tenant config is stored in `product_config` table and read by `inventory-generator.js`. **All four product types (Plywood, Board, MDF, Flexi) use companies** — every inventory row is tied to a `company_id`, and each product type has its own "Manage Companies" screen at `/dashboard/inventory/[slug]/companies`. Dimensions vary per type: Plywood/Board use measurement × thickness; MDF/Flexi use grade × thickness (no measurement). **Legacy caveat:** the `onboard.js` seed pre-creates MDF + Flexi rows with `company_id = NULL` using the constants. Those legacy rows are invisible in the new company-grouped view but preserve any pre-existing stock for tenants migrated from the single-tenant era — don't bulk-delete them without checking quantities. Item names are built by `realItemName()` in `src/lib/item-name-key.js` (company + type + grade + size + thickness); a company with `show_name_on_items = false` (placeholder like "Sample Set") is left out — select `company:companies(name, show_name_on_items)` wherever you build one, and the SQL `po_line_name` follows the same rule. The inventory page self-heals at view time: any company that has zero inventory rows triggers `generateInventoryForCompany` so the grid never appears blank after a company is added.

## Key Patterns

- Pages are Server Components that fetch data; interactive parts are Client Components
- Inventory items use upsert logic — creating a duplicate item adds to existing quantity
- Path alias `@/` maps to `src/` (configured in jsconfig.json)
- Brand colors use CSS custom properties (`--color-brand`) set dynamically from tenant data in dashboard layout
- Tenant branding flows: layout.js reads tenant → sets CSS vars + passes props to navbar/components
- Role checks: `getUserRole()` returns role string; manager-level access = `role === 'manager' || role === 'owner'`
- No test suite is configured — no Jest, Vitest, or Cypress setup exists
- Utility functions in `src/lib/utils.js`: `cn()` (Tailwind class merge), `formatDate()` (DD-MMM-YYYY), `formatPhone()` (XXXXX XXXXX)
- Custom hook: `src/lib/hooks/useDebounce.js` — debounce for search inputs
