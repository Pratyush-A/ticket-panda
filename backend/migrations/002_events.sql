CREATE TABLE events (
  id              serial PRIMARY KEY,
  code            text NOT NULL,
  name            text NOT NULL,
  venue           text NOT NULL,
  category        text NOT NULL CHECK (category IN ('concert', 'conference', 'sports', 'theatre')),
  starts_at       timestamptz NOT NULL,
  -- Money is whole paise, never fractions.
  price_paise     integer NOT NULL CHECK (price_paise >= 0),
  seats_available integer NOT NULL CHECK (seats_available >= 0),
  created_at      timestamptz NOT NULL DEFAULT now()
);
-- "rock1" and "ROCK1" are the same code.
CREATE UNIQUE INDEX events_code_lower_key ON events (lower(code));
CREATE INDEX events_starts_at_idx ON events (starts_at);
