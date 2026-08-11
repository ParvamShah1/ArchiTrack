-- Bank accounts a tenant can print on documents / share with customers.
-- Applied to production on 2026-08-07.
CREATE TABLE IF NOT EXISTS tenant_bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bank_name text NOT NULL,
  account_number text NOT NULL,
  ifsc text NOT NULL,
  branch text NOT NULL,
  account_holder text,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_bank_accounts_tenant
  ON tenant_bank_accounts (tenant_id);

ALTER TABLE tenant_bank_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_bank_accounts_all ON tenant_bank_accounts;
CREATE POLICY tenant_bank_accounts_all ON tenant_bank_accounts
  FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
