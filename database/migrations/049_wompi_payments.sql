-- One-off Plus payments through Wompi El Salvador (modules/plus/wompi.ts). Each row is a payment link we
-- created for a user; the webhook marks it paid once. The row outlives the account, as a record of the sale.
CREATE TABLE wompi_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  days int NOT NULL CHECK (days > 0),
  transaction_id text UNIQUE, -- Wompi's id: the same payment can never be used twice
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX wompi_payments_user ON wompi_payments (user_id, created_at DESC);
