-- Movies: an event can be a film on one of three screens. Each screen has three layers of 50 seats,
-- and a customer picks exact seats, so each taken seat is recorded.

ALTER TABLE events DROP CONSTRAINT events_category_check;
ALTER TABLE events ADD CONSTRAINT events_category_check CHECK (category IN ('concert', 'conference', 'sports', 'theatre', 'movie'));
ALTER TABLE events ADD COLUMN screen integer CHECK (screen BETWEEN 1 AND 3);
ALTER TABLE events ADD CONSTRAINT events_screen_for_movies CHECK ((category = 'movie') = (screen IS NOT NULL));

CREATE TABLE booked_seats (
  id          serial PRIMARY KEY,
  booking_id  integer NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  event_id    integer NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  seat        text NOT NULL,
  -- Set when the booking is cancelled: the seat is free again, but the booking still remembers where it was.
  released_at timestamptz
);
-- The database itself refuses a second live booking of the same seat, however many requests arrive at once.
CREATE UNIQUE INDEX booked_seats_live_seat ON booked_seats (event_id, seat) WHERE released_at IS NULL;
CREATE INDEX booked_seats_booking ON booked_seats (booking_id);

ALTER TABLE booked_seats ENABLE ROW LEVEL SECURITY;
