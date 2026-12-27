-- Paid Nexusfera Plus via Stripe. plus_until (028_plus.sql) already marks the entitlement;
-- these columns map a user to their Stripe customer/subscription so webhooks can extend or
-- end Plus. No provider keys live in the repo: billing is active only when the STRIPE_* env
-- vars are set on the host; otherwise the buy/manage endpoints report that it is unavailable.
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id text;
CREATE UNIQUE INDEX IF NOT EXISTS users_stripe_customer ON users (stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
