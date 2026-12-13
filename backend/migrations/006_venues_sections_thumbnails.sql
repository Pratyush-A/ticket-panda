-- Events get a structured venue, ticket sections with their own seats and prices, and an optional thumbnail.

-- Codes come from a sequence, so a code is never handed out twice, even after its event is deleted.
CREATE SEQUENCE event_code_seq;

-- Events made before this change keep working: they get blank address parts that an admin can fill in.
ALTER TABLE events
  ADD COLUMN address_line1 text NOT NULL DEFAULT '',
  ADD COLUMN address_line2 text NOT NULL DEFAULT '',
  ADD COLUMN address_line3 text NOT NULL DEFAULT '',
  ADD COLUMN city text NOT NULL DEFAULT '',
  ADD COLUMN state text NOT NULL DEFAULT '',
  ADD COLUMN pincode text NOT NULL DEFAULT '',
  ADD COLUMN thumbnail bytea,
  ADD COLUMN thumbnail_type text,
  ADD COLUMN thumbnail_updated_at timestamptz;

-- A section is a part of the venue sold on its own terms, such as Corner A or Floor.
CREATE TABLE event_sections (
  id              serial PRIMARY KEY,
  event_id        integer NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  name            text NOT NULL,
  position        integer NOT NULL DEFAULT 0,
  seats_available integer NOT NULL CHECK (seats_available >= 0),
  -- Price of one ticket bought on its own, in whole paise.
  price_paise     integer NOT NULL CHECK (price_paise >= 0)
);
CREATE UNIQUE INDEX event_sections_name_key ON event_sections (event_id, lower(name));

-- Group prices: buying at least min_tickets in one booking costs price_paise per ticket.
CREATE TABLE section_price_tiers (
  id          serial PRIMARY KEY,
  section_id  integer NOT NULL REFERENCES event_sections (id) ON DELETE CASCADE,
  min_tickets integer NOT NULL CHECK (min_tickets >= 2),
  price_paise integer NOT NULL CHECK (price_paise >= 0),
  UNIQUE (section_id, min_tickets)
);

-- Every existing event becomes one "General" section with the seats and price it already had.
INSERT INTO event_sections (event_id, name, seats_available, price_paise)
SELECT id, 'General', seats_available, price_paise FROM events;

ALTER TABLE bookings ADD COLUMN section_id integer REFERENCES event_sections (id) ON DELETE RESTRICT;
UPDATE bookings b SET section_id = s.id FROM event_sections s WHERE s.event_id = b.event_id;
ALTER TABLE bookings ALTER COLUMN section_id SET NOT NULL;

ALTER TABLE events DROP COLUMN price_paise, DROP COLUMN seats_available;

ALTER TABLE event_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE section_price_tiers ENABLE ROW LEVEL SECURITY;
