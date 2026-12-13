-- Supabase publishes every table in the public schema through its own web API, reachable with the
-- project's public key. Turning row level security on with no policies makes that API return nothing.
-- The server is unaffected: it connects with the database role, which bypasses these rules.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;
