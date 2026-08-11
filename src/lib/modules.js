// Paid module keys. Entitlements live in `tenant_modules` and are granted only
// by a super-admin (service role) — tenants cannot enable them for themselves.
// Plain constants (not a 'use server' file) so both client and server can import.
export const MODULES = {
  ACCOUNTING: 'accounting',
}
