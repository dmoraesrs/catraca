-- Migração idempotente: roda a cada subida.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('organizer', 'participant')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id           TEXT PRIMARY KEY,
  organizer_id INTEGER NOT NULL REFERENCES users(id),
  name         TEXT NOT NULL,
  venue        TEXT NOT NULL,
  starts_at    TIMESTAMPTZ NOT NULL,
  capacity     INTEGER NOT NULL CHECK (capacity >= 1),
  price_cents  INTEGER NOT NULL CHECK (price_cents > 0),
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
  cancelled_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_organizer_idx ON events (organizer_id);

CREATE TABLE IF NOT EXISTS tickets (
  id              TEXT PRIMARY KEY,
  event_id        TEXT NOT NULL REFERENCES events(id),
  code            CHAR(8) NOT NULL UNIQUE,
  channel         TEXT NOT NULL CHECK (channel IN ('web', 'api')),
  user_id         INTEGER REFERENCES users(id),
  buyer_email     TEXT NOT NULL,
  price_cents     INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  gateway_outcome TEXT NOT NULL CHECK (gateway_outcome IN ('approve', 'decline')),
  gateway_due_at  TIMESTAMPTZ NOT NULL,
  checked_in_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tickets_event_status_idx ON tickets (event_id, status);
CREATE INDEX IF NOT EXISTS tickets_pending_due_idx ON tickets (gateway_due_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS tickets_user_idx ON tickets (user_id);
