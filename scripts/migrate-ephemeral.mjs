import pg from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL est requis pour appliquer la migration.");
}

const client = new pg.Client({ connectionString });

try {
  await client.connect();
  await client.query("BEGIN");
  await client.query(
    "ALTER TABLE messages ADD COLUMN IF NOT EXISTS expires_at timestamptz"
  );
  await client.query(
    "CREATE INDEX IF NOT EXISTS messages_expires_at_idx ON messages (expires_at)"
  );
  await client.query("ALTER TABLE statuses ADD COLUMN IF NOT EXISTS reactions text");
  await client.query("ALTER TABLE messages ADD COLUMN IF NOT EXISTS poll_votes text");
  await client.query("ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_at timestamptz");
  await client.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS read_receipts_enabled boolean NOT NULL DEFAULT true");
  await client.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS presence_enabled boolean NOT NULL DEFAULT true");
  await client.query(`CREATE TABLE IF NOT EXISTS group_invites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    created_by uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    max_uses integer NOT NULL DEFAULT 100,
    uses integer NOT NULL DEFAULT 0,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await client.query("CREATE INDEX IF NOT EXISTS group_invites_conversation_idx ON group_invites (conversation_id)");
  await client.query("COMMIT");
  console.log("Migration des messages éphémères appliquée.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  console.error("Échec de la migration des messages éphémères.");
  throw error;
} finally {
  await client.end().catch(() => undefined);
}
