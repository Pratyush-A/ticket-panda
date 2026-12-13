-- Customers sign up and log in with a phone number and a one-time code, not an email and password.
-- Only the admin keeps an email and password, so both become optional, but every user needs one way in.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN phone text;
-- Stored as digits with the country code, so the same number can only have one account.
CREATE UNIQUE INDEX users_phone_key ON users (phone);
ALTER TABLE users ADD CONSTRAINT users_has_a_way_to_log_in CHECK (email IS NOT NULL OR phone IS NOT NULL);

-- One row per code sent. Only a keyed hash of the code is kept, never the code itself.
CREATE TABLE otp_codes (
  id          serial PRIMARY KEY,
  phone       text NOT NULL,
  purpose     text NOT NULL CHECK (purpose IN ('signup', 'login')),
  -- The name typed at sign-up, kept here until the code proves the number is theirs.
  name        text,
  code_hash   text NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_codes_phone_created_idx ON otp_codes (phone, created_at);
ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;
