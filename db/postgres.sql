CREATE TABLE IF NOT EXISTS workspace (
 id integer PRIMARY KEY CHECK (id=1),
 revision integer NOT NULL,
 payload jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 digest text PRIMARY KEY,
 subject text NOT NULL,
 epoch integer NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS attempts (
 account text PRIMARY KEY,
 tries integer NOT NULL,
 until_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence_files (
 id text PRIMARY KEY,
 body bytea NOT NULL CHECK (octet_length(body) <= 600000)
);

-- Receipts are operational metadata only. They never amend the company's workspace revision.
CREATE TABLE IF NOT EXISTS maintenance_status (
 id integer PRIMARY KEY CHECK (id=1),
 latest jsonb NOT NULL,
 last_good jsonb
);
