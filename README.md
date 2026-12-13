# TicketPanda

An event ticket booking app. Customers browse upcoming events, sign in with a one-time code and book tickets. For movies they pick exact seats, in a seat grid or in a 3D view of the hall. Staff add and manage events and see every booking.

- Live app (main link for reviewers): https://ticketpanda.heypratyush.me
- Same frontend on Vercel: https://ticket-panda.vercel.app
- Live API (the backend the app above talks to): https://ticketpanda-api.onrender.com (free plan: the first request after a quiet spell can take about a minute while it wakes up)
- Code: https://github.com/Pratyush-A/ticket-panda

## What it does

**Customers**
- Sign up and log in with a one-time code sent to their phone (passwordless).
- Search and filter upcoming events by name, city, state and category.
- Book tickets in a section of an event. A section can have group prices (for example 3 tickets for ₹3,300 in total) and the cheapest combination is charged.
- Movies: three screens, each with three layers (Standard, Prime, Recliner) of 50 seats, so 150 seats per screen. The customer sees the whole hall and chooses the exact seats, one per ticket, from any layers in one booking (each layer is priced on its own and the prices add up; the booking is all or nothing). A 3D view of the hall is offered for movies only.
- See their bookings and cancel one before the event starts. Cancelling puts the seats back on sale.

**Staff (email and password)**
- Add events with a generated unique code, a structured venue, sections with seats and prices, group prices and an optional thumbnail. A movie is added on a screen, with its three fixed layers.
- Edit prices and group prices, add seats to a section (not for a movie, which has a fixed 150), delete events.
- See every booking with the customer, event, section, seats and status.

## How it is built

| Part | Stack |
| --- | --- |
| Backend | Node 22, TypeScript, Express, `pg` with plain SQL migrations, zod, bcryptjs, jsonwebtoken, helmet, cors |
| Database | PostgreSQL (Supabase in production) |
| Frontend | Vite, React 19, Tailwind 4, react-router-dom. three.js (through react-three-fiber) is loaded only when the 3D view is opened |
| Tests | Vitest and Supertest on the backend (against a real throwaway Postgres), Vitest and Testing Library on the frontend |

The backend is layered: routes handle HTTP, services hold the rules, repositories hold only SQL. Money is whole paise. Booking is atomic: one transaction takes the seats with a conditional `UPDATE ... WHERE seats_available >= n AND starts_at > now()` and inserts the booking, so two people cannot buy the last seat. For movies, a partial unique index on `(event_id, seat)` for live seats stops two people taking the same seat. Another customer's booking answers 404, not 403.

### API

| Method and path | Who | What |
| --- | --- | --- |
| `POST /api/auth/otp/request`, `POST /api/auth/otp/verify` | public | One-time code sign up and login |
| `POST /api/auth/login` | staff | Email and password |
| `GET /api/auth/me` | signed in | The current user |
| `GET /api/events/search`, `GET /api/events`, `GET /api/events/filters` | signed in | Upcoming events and the filter lists |
| `GET /api/events/:id/thumbnail` | public | The event picture |
| `GET /api/events/:id/seats` | signed in | A movie's layers and the seats taken |
| `POST /api/events/:id/book` | signed in | Book tickets (`sectionId`, `tickets`, and `seats` for a movie) |
| `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats` | staff | Manage events |
| `GET /api/bookings/me`, `POST /api/bookings/:id/cancel` | signed in | My bookings, cancel |
| `GET /api/bookings` | staff | Every booking |

## Run it locally

You need Node 22 and a PostgreSQL database.

```bash
# backend
cd backend
cp .env.example .env     # fill in DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD and the OTP settings
npm ci
npm run dev              # migrations run when the server starts

# frontend (another terminal)
cd frontend
npm ci
npm run dev
```

`.env` is never committed. In production the same values are typed into the Render dashboard (API) and the Vercel dashboard (frontend). `render.yaml` describes the API service.

## Tests

```bash
cd backend && npm test     # 263 tests; each run gets a real throwaway Postgres
cd frontend && npm test    # 145 tests
cd frontend && npm run build
```

The work was done test first: the tests for a feature are written and seen failing, then the code is written. For the movie backend the red tests are their own commit (`705effd`). On the frontend, the seat picker and its test were committed together; the event page tests were committed red before the page code.

The 3D scene cannot be drawn in the test environment (no WebGL). Its logic (which seats can be picked, the ticket limit, what the booking sends) is tested through the 2D seat grid, and the 3D scene itself was only checked by eye.

## Design rules

`docs/DESIGN.md` lists the visual rules (no pill badges, no gradient overlays, no floating stat boxes). `frontend/src/design-rules.test.ts` scans the source and fails if they are broken.

## My AI Usage

I used Claude (Anthropic) throughout this project, in chat with access to my project folder and a shell. It wrote a large share of the code, tests and docs, and I directed it, reviewed what it produced and ran it. Every commit where Claude wrote code carries a `Co-authored-by: Claude` trailer, so the history shows where it helped. The category poster images were made with Gemini (the plan and code comments say so). The raw conversation exports are in `prompts/`.

**Where AI helped**
- Planning the schema and the layers (routes, services, repositories), writing tests first and then the code.
- The one-time-code login, the admin tools, group pricing, seat-by-seat movie booking and the 3D hall.

**Where it was wrong, or I did not follow it**
- I asked it to copy the look of a reference package. It refused to replicate it, and I restyled the frontend myself.
- It assumed Prisma at one point, which this project does not use.
- It mixed up two Postgres error codes (23503 and 23001) when handling a delete.
- It used an `<output>` element with a status role that did not behave as intended, and `step="any"` on money inputs that let odd values through.
- A TypeScript `rootDir` mistake broke the production build.
- Database connections ran out (pool exhaustion) until the tests and the pool were restructured.
- A trailing space in the seeded admin email made the first admin login fail with 401; the old row had to be deleted.
- It first read a group price as a price per ticket. It is the total for the group, and the code, tests and form were corrected.

**Beyond the brief.** These were my additions, built with Claude: one-time-code login, the restyle, the event rework (generated codes, structured venue, filters, group prices, thumbnails), the admin bookings screen, and the movie feature with three screens of 150 seats, seat picking and a 3D view. The 3D scene started in a separate project I built with Claude and was rewritten in a smaller form for this app.

## Known limitations

- There is no payment step: a booking confirms immediately.
- A movie booking can mix layers (one booking line per layer), and seats are held only by being booked (no timed hold while choosing).
- The 3D view is a simple hall (steps, seats, screen) and needs WebGL. Without it the page says so and the seat grid still works.
- The free Render plan sleeps when idle, so the first request can be slow.
- Login codes depend on an external service whose address and key are private settings.
