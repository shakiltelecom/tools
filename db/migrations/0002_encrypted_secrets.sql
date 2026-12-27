-- Mr.X Tools — Neon Serverless PostgreSQL Migration 0002
-- Structured AES-256-GCM encrypted secret columns for api_providers and social_providers.
-- Stores ciphertext, 12-byte random IV, and 16-byte GCM authentication tag separately.
-- Raw plaintext API keys and ENCRYPTION_KEY are NEVER stored in the database.

ALTER TABLE api_providers
  ADD COLUMN IF NOT EXISTS secret_ciphertext TEXT,
  ADD COLUMN IF NOT EXISTS secret_iv VARCHAR(32),
  ADD COLUMN IF NOT EXISTS secret_auth_tag VARCHAR(48),
  ADD COLUMN IF NOT EXISTS secret_algorithm VARCHAR(24) NOT NULL DEFAULT 'AES-256-GCM',
  ADD COLUMN IF NOT EXISTS secret_key_version SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS secret_mask VARCHAR(32);

ALTER TABLE api_providers
  DROP CONSTRAINT IF EXISTS chk_api_providers_secret_tuple,
  ADD CONSTRAINT chk_api_providers_secret_tuple CHECK (
    (secret_ciphertext IS NULL AND secret_iv IS NULL AND secret_auth_tag IS NULL)
    OR
    (secret_ciphertext IS NOT NULL AND secret_iv IS NOT NULL AND secret_auth_tag IS NOT NULL)
  );

ALTER TABLE social_providers
  ADD COLUMN IF NOT EXISTS secret_ciphertext TEXT,
  ADD COLUMN IF NOT EXISTS secret_iv VARCHAR(32),
  ADD COLUMN IF NOT EXISTS secret_auth_tag VARCHAR(48),
  ADD COLUMN IF NOT EXISTS secret_algorithm VARCHAR(24) NOT NULL DEFAULT 'AES-256-GCM',
  ADD COLUMN IF NOT EXISTS secret_key_version SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS secret_mask VARCHAR(32);

ALTER TABLE social_providers
  DROP CONSTRAINT IF EXISTS chk_social_providers_secret_tuple,
  ADD CONSTRAINT chk_social_providers_secret_tuple CHECK (
    (secret_ciphertext IS NULL AND secret_iv IS NULL AND secret_auth_tag IS NULL)
    OR
    (secret_ciphertext IS NOT NULL AND secret_iv IS NOT NULL AND secret_auth_tag IS NOT NULL)
  );

COMMENT ON COLUMN api_providers.secret_ciphertext IS 'Base64-encoded AES-256-GCM ciphertext (never plaintext)';
COMMENT ON COLUMN api_providers.secret_iv IS 'Base64-encoded unique 12-byte random IV per encryption operation';
COMMENT ON COLUMN api_providers.secret_auth_tag IS 'Base64-encoded 16-byte AES-GCM authentication tag';
