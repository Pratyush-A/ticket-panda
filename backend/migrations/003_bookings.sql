CREATE TABLE bookings (
  id           serial PRIMARY KEY,
  user_id      integer NOT NULL REFERENCES users (id),
  -- RESTRICT: an event with bookings (even cancelled ones) cannot be deleted, so history is kept.
  event_id     integer NOT NULL REFERENCES events (id) ON DELETE RESTRICT,
  tickets      integer NOT NULL CHECK (tickets >= 1),
  -- Price per ticket when the booking was made, so later price changes never alter old bookings.
  price_paise  integer NOT NULL CHECK (price_paise >= 0),
  total_paise  bigint  NOT NULL CHECK (total_paise >= 0),
  status       text    NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  booked_at    timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz
);
CREATE INDEX bookings_user_idx ON bookings (user_id, booked_at DESC);
