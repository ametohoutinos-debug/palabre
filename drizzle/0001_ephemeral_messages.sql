-- Messages éphémères Palabre
-- À appliquer sur la base cible avant de déployer le code applicatif.
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

CREATE INDEX IF NOT EXISTS messages_expires_at_idx
  ON messages (expires_at)
  WHERE expires_at IS NOT NULL;
