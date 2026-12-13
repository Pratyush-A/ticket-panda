# TicketPanda: plan

Event ticket booking system for the Incubyte kata. Written before any code.

## Stack
- Backend: Node 22, TypeScript, Express, PostgreSQL (Supabase in production, real Postgres in tests) via node-postgres with SQL migrations, Vitest + Supertest.
- Frontend: React, TypeScript, Vite, Tailwind CSS, Vitest + Testing Library.
- CI: GitHub Actions. API on Render, frontend on Vercel.

## Layers (backend)
routes (HTTP and validation) -> services (rules) -> repositories (SQL only). Services never touch `req`/`res`.

## Decisions the brief leaves open (owner: Pratyush)
| Decision | Choice | Why |
|---|---|---|
| Admin accounts | Created only by a seed script, never by register | Stops anyone self-promoting |
| Customer sign-up and login | Phone number and a 6-digit WhatsApp code, no password. The admin keeps email and password | Added after the first version. TableFoundry's OTP service only delivers codes; TicketPanda makes, stores (as a keyed hash), expires (5 minutes), limits (5 tries, 30 s between codes, 5 an hour) and checks them |
| Money | Whole paise, stored as integers | No float rounding on totals |
| Event code | Unique, compared case-insensitively ("rock1" = "ROCK1") | Avoids look-alike duplicates |
| Deleting events | Rejected while the event has bookings | Keeps booking history and refunds intact |
| Cancel | Owner only, only before start, never twice | Brief rule |
| Someone else's booking | 404, not 403 | Does not reveal that it exists |
| Login errors | Same message for wrong password and unknown email | No account probing |

## Rules, each becomes a named test
1. Register and login return a token; a protected route without one gets 401.
2. Only admins can create, update, delete events and add seats (403 otherwise).
3. Duplicate event code (any letter case) rejected on create and update.
4. Tickets must be a whole number from 1 to seats available; on failure seats do not change.
5. A started event cannot be booked.
6. A booking stores user, event, tickets, total (price at booking x tickets), time, status.
7. Changing the event price later does not change old bookings.
8. Only the owner cancels; only before start; cancel returns seats; second cancel rejected.
9. Search by name, venue, category, date range, price range.
10. Deleting an event with bookings is rejected.

## Failure paths
- Two people book the last seat: one conditional `UPDATE ... WHERE seats >= n` inside a transaction. One wins, the other gets a clear "not enough seats".
- Two cancels at once: update only a row still `confirmed`; the second matches zero rows and is rejected, seats returned once.
- Step fails halfway: booking row and seat decrement share one transaction, so both happen or neither.
- Event starts between page load and click: the server re-checks the start time.

## Schema checks
`seatsAvailable >= 0`, `pricePaise >= 0`, `tickets >= 1`, unique index on lower(code).

## Security checklist
Hashed passwords, JWT secret required in production (app refuses placeholder), per-account login limit, security headers, input validation, CORS from env only, no demo switches in production.
