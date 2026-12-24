-- Nexusfera Plus: base entitlement. NULL = free; a future timestamp = Plus active until then.
-- No payment provider yet; access is granted by an administrator.
ALTER TABLE users ADD COLUMN plus_until timestamptz;
