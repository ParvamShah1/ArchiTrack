-- Opening balance for the accounting (GST) ledger, kept separate from the
-- operational one. The operational opening balance is unchanged: it is still
-- recorded as a challan (debit) or payment (credit) inside the operational
-- ledger. The accounting ledger has its own documents, so it carries its own
-- starting balance here; the invoice/receipt ledger will seed from this row.
-- Applied to production on 2026-08-07.
CREATE TABLE IF NOT EXISTS party_opening_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  ledger text NOT NULL CHECK (ledger IN ('accounting')),
  balance_type text NOT NULL CHECK (balance_type IN ('debit', 'credit')),
  amount numeric NOT NULL CHECK (amount > 0),
  as_on_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, customer_id, ledger)
);

CREATE INDEX IF NOT EXISTS idx_party_opening_balances_customer
  ON party_opening_balances (tenant_id, customer_id);

ALTER TABLE party_opening_balances ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS party_opening_balances_all ON party_opening_balances;
CREATE POLICY party_opening_balances_all ON party_opening_balances
  FOR ALL TO authenticated
  USING (tenant_id IN (SELECT get_user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));
