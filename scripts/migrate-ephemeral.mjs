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
  await client.query("COMMIT");
  console.log("Migration des messages éphémères appliquée.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  console.error("Échec de la migration des messages éphémères.");
  throw error;
} finally {
  await client.end().catch(() => undefined);
}
