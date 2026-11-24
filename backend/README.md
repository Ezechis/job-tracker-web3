# Job Tracker Backend

Express + SQLite (libSQL via `@libsql/client`; Turso in production) API for the Web3 job-application tracker.
Users sign in with their wallet via Sign-In with Ethereum (SIWE); the server
issues a JWT in an httpOnly cookie. Every application is scoped to the wallet
address in that JWT. The backend never touches the chain.

## Quick start

```bash
cd backend
npm install
npm test        # vitest + supertest
npm run dev     # tsx watch src/server.ts (auto-reload)
npm start       # tsx src/server.ts
```

The server listens on `http://localhost:3001` by default.

## Configuration

All config comes from environment variables (read via `process.env`, with
`dotenv` loading a local `.env` if present). Safe development defaults are
built in, so nothing is required to run locally.

| Variable | Default | Notes |
|----------|---------|-------|
| `PORT` | `3001` | HTTP port, an integer 1-65535 (anything else, including empty, fails startup). |
| `JWT_SECRET` | insecure dev default | An empty value counts as unset. **Required when `NODE_ENV=production`**, where it must be at least 32 characters (startup fails otherwise). Outside production an insecure built-in default is used. |
| `DB_PATH` | `./data/tracker.db` | Local SQLite file (or `:memory:`); the schema is applied on startup. Ignored when `TURSO_DATABASE_URL` is set. |
| `TURSO_DATABASE_URL` | unset | `libsql://...` Turso database. **Required in production.** |
| `TURSO_AUTH_TOKEN` | unset | Auth token for the Turso database. |
| `SIWE_DOMAIN` | host of first `ALLOWED_ORIGIN` | Must equal the `domain` in the SIWE message the frontend builds, i.e. the frontend's `window.location.host`. |
| `ALLOWED_ORIGIN` | `http://localhost:5173` | Comma-separated allowed browser origins (credentials enabled). **Required in production.** |
| `CORS_ORIGIN` | - | Renamed to `ALLOWED_ORIGIN`; the old name is ignored. |
| `NODE_ENV` | unset | `production` makes the session cookie `Secure; SameSite=None` and requires a `JWT_SECRET` of 32+ characters, `TURSO_DATABASE_URL` and `ALLOWED_ORIGIN`. |

### Creating a local `.env`

No `.env` or `.env.example` is committed, and `.env` is git-ignored. The spec's `.env.example` is intentionally omitted (writing it is blocked in this environment); the variable table above is the substitute. To
override defaults, create `backend/.env` yourself with plain `KEY=value` lines,
for example:

```
PORT=3001
JWT_SECRET=<a long random string>
SIWE_DOMAIN=localhost:5173
ALLOWED_ORIGIN=http://localhost:5173
```

## API

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/nonce` | no | Issue a SIWE nonce |
| POST | `/login` | no | Verify SIWE message + signature, set session cookie |
| POST | `/logout` | no | Clear session cookie |
| GET | `/api/applications` | yes | List the caller's applications |
| POST | `/api/applications` | yes | Create an application |
| PATCH | `/api/applications/:id` | yes | Update (owner-scoped) |
| DELETE | `/api/applications/:id` | yes | Delete (owner-scoped) |
| GET | `/api/reminders` | yes | Due/overdue follow-ups for the caller |
| POST | `/api/applications/:id/reminder/dismiss` | yes | Dismiss a reminder |

Everything under `/api` requires a valid session cookie.

### Conventions

- JSON in and out. Request/response fields use the DB column names
  (snake_case). Application objects are the DB row with `reminder_dismissed`
  returned as a boolean.
- Dates (`applied_date`, `follow_up_date`, `created_at`, `updated_at`) are
  epoch-millisecond integers.
- `status` is one of `Saved | Applied | Interviewing | Offer | Rejected`
  (default `Saved`).
- Status codes: `401` unauthenticated; `400` invalid input; `404` when an
  application does not exist **or belongs to another user** (existence is never
  leaked); `201` on create; `204` on delete and logout.
- Error bodies: `{ "error": "<message>" }`. Validation errors:
  `400 { "error": "Invalid request", "details": [{ "path": "company", "message": "..." }] }`.
- The wallet address always comes from the verified JWT, never from the request
  body or query. Every query on `applications` filters by that address.
- `PATCH` takes a partial body (at least one field). Changing `follow_up_date`
  resets `reminder_dismissed` to false.
- `portfolio_hash` and `tx_hash` must be 0x-prefixed 32-byte hex strings.
- Reminders are computed on read (no background worker): applications with
  `follow_up_date <= now` and not dismissed, returned as
  `{ "due": [...], "overdue": [...] }`. "Today" is the current **UTC** day:
  `due` is `startOfUtcDay(now) <= follow_up_date <= now`, `overdue` is
  `follow_up_date < startOfUtcDay(now)`. Both lists are sorted by
  `follow_up_date` ascending (ties by id). Because "today" is bucketed by UTC
  day, the frontend should send `follow_up_date` as UTC-midnight epoch ms for
  date-picker values, e.g. `new Date('YYYY-MM-DD').getTime()`.

### Session

The cookie is named `session` (httpOnly; `SameSite=Lax` in development, `SameSite=None; Secure` in
production). It holds an HS256 JWT valid for 24 hours. Nonces are single-use and
expire after 5 minutes.

## SIWE login flow (for the frontend)

1. `GET /nonce` returns `{ "nonce": "..." }`.
2. Build a SIWE message with that nonce, `domain = SIWE_DOMAIN` (the frontend's
   `window.location.host`), the wallet address, and your URI/chain id.
3. Have the wallet sign the message (`personal_sign`).
4. `POST /login` with `{ "message": "<SIWE message string>", "signature": "0x..." }`.
   On success the server sets the `session` cookie and returns `{ "address": "0x..." }`
   (lowercased).
5. Call the API with `credentials: 'include'` so the cookie is sent, e.g.
   `fetch(url, { credentials: 'include' })`.
6. `POST /logout` clears the cookie.

## Not included (by design)

- No rate limiting.
- No email or SMS notifications (the `users.email` column is reserved only).
- No on-chain access; the backend never talks to a chain or RPC.
- Nonces are held in memory, so run a single process only.
