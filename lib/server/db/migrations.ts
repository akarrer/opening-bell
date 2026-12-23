import type { Db } from "./index";

/** Append only: never edit a migration that has shipped, add a new one. */
const MIGRATIONS: { id: string; sql: string }[] = [{
  id: "001_initial",
  sql: `
CREATE TABLE teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  preferences jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL
);
CREATE TABLE sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name text NOT NULL,
  period text,
  join_code text NOT NULL UNIQUE,
  join_open boolean NOT NULL DEFAULT true,
  trading_open boolean NOT NULL DEFAULT true,
  allowed_assets jsonb NOT NULL,
  require_reason boolean NOT NULL DEFAULT false,
  show_leaderboard boolean NOT NULL DEFAULT true,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL
);
CREATE INDEX sections_teacher ON sections(teacher_id);
CREATE TABLE students (
  id uuid PRIMARY KEY,
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  name_enc text NOT NULL,
  name_index text NOT NULL,
  alias text NOT NULL,
  pin_hash text NOT NULL,
  preferences jsonb NOT NULL DEFAULT '{}',
  starting_cents bigint NOT NULL,
  cash_cents bigint NOT NULL CHECK (cash_cents >= 0),
  created_at timestamptz NOT NULL,
  UNIQUE (section_id, name_index),
  UNIQUE (section_id, alias)
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  teacher_id uuid REFERENCES teachers(id) ON DELETE CASCADE,
  student_id uuid REFERENCES students(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  CHECK ((teacher_id IS NULL) <> (student_id IS NULL))
);
CREATE INDEX sessions_teacher ON sessions(teacher_id);
CREATE INDEX sessions_student ON sessions(student_id);
CREATE TABLE assets (
  symbol text PRIMARY KEY,
  name text NOT NULL,
  asset_class text NOT NULL,
  exchange text NOT NULL,
  currency text NOT NULL,
  time_zone text NOT NULL,
  sector text,
  industry text,
  sector_checked boolean NOT NULL DEFAULT false,
  last_price double precision,
  last_prev_close double precision,
  last_price_at timestamptz
);
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  symbol text NOT NULL REFERENCES assets(symbol),
  side text NOT NULL CHECK (side IN ('buy','sell')),
  status text NOT NULL CHECK (status IN ('filled','pending','cancelled','rejected')),
  requested_cents bigint,
  requested_micros bigint,
  sell_all boolean NOT NULL DEFAULT false,
  reserved_cents bigint NOT NULL DEFAULT 0 CHECK (reserved_cents >= 0),
  reserved_micros bigint NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
  filled_micros bigint,
  price double precision,
  total_cents bigint,
  realized_cents bigint,
  reason_enc text,
  status_note text,
  placed_at timestamptz NOT NULL,
  fill_from timestamptz NOT NULL,
  filled_at timestamptz,
  UNIQUE (student_id, client_id)
);
CREATE INDEX orders_student ON orders(student_id, placed_at DESC);
CREATE INDEX orders_pending ON orders(student_id) WHERE status = 'pending';
-- The truth. Rows are only ever added. students.cash_cents and holdings are sums of it,
-- updated in the same transaction.
CREATE TABLE ledger (
  id bigserial PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('buy','sell','dividend','split')),
  symbol text NOT NULL REFERENCES assets(symbol),
  micros_delta bigint NOT NULL,
  cash_delta bigint NOT NULL,
  cost_delta bigint NOT NULL,
  price double precision,
  at timestamptz NOT NULL,
  day text NOT NULL,
  event_key text NOT NULL,
  UNIQUE (student_id, event_key)
);
CREATE TABLE holdings (
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  symbol text NOT NULL REFERENCES assets(symbol),
  micros bigint NOT NULL CHECK (micros >= 0),
  cost_cents bigint NOT NULL CHECK (cost_cents >= 0),
  PRIMARY KEY (student_id, symbol)
);
CREATE TABLE watchlist (
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  symbol text NOT NULL REFERENCES assets(symbol),
  added_at timestamptz NOT NULL,
  PRIMARY KEY (student_id, symbol)
);
CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  student_id uuid REFERENCES students(id) ON DELETE SET NULL,
  at timestamptz NOT NULL,
  action text NOT NULL,
  detail text NOT NULL
);
CREATE INDEX audit_teacher ON audit_log(teacher_id, at DESC);
CREATE INDEX audit_student ON audit_log(student_id);
`,
}, {
  // Off until the teacher turns it on: it shows classmates' numbers, without names or nicknames.
  id: "002_share_math",
  sql: "ALTER TABLE sections ADD COLUMN share_math boolean NOT NULL DEFAULT false",
}, {
  // An archived class keeps its results from this day. For classes archived before this existed, that is the day of the update,
  // and the teacher can pick the real one. price_history keeps old prices for when the feed drops a company.
  id: "003_final_results",
  sql: `
ALTER TABLE sections ADD COLUMN ends_on text;
UPDATE sections SET ends_on = to_char(now() AT TIME ZONE 'America/New_York', 'YYYY-MM-DD') WHERE archived;
CREATE TABLE price_history (
  symbol text NOT NULL,
  reach text NOT NULL,
  first_at timestamptz NOT NULL,
  saved_at timestamptz NOT NULL,
  chart jsonb NOT NULL,
  PRIMARY KEY (symbol, reach)
);
`,
}];

export async function migrate(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    // Servers that start together wait here, then find the work already done.
    await tx.query("SELECT pg_advisory_xact_lock(727001)");
    await tx.exec("CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await tx.query<{ id: string }>("SELECT id FROM schema_migrations")).map((r) => r.id));
    for (const m of MIGRATIONS) {
      if (done.has(m.id)) continue;
      await tx.exec(m.sql);
      await tx.query("INSERT INTO schema_migrations (id) VALUES ($1)", [m.id]);
    }
  });
}
