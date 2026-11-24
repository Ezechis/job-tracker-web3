# Job Tracker Deploy-Prep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Job Tracker deployable (Vercel + Render + Turso): port the backend DB to async `@libsql/client`, add production/cross-domain config, and write the hosting config, `DEPLOY.md` and the README decision log.

**Architecture:** Same SQL and schema; `better-sqlite3` (sync) is replaced by `@libsql/client` (async) behind three tiny helpers (`all`/`get`/`run`) in `db.ts`. Every handler that touches the DB becomes async via an `asyncHandler` wrapper (Express 4 does not catch rejected promises). Config becomes env-driven with fail-fast production rules; the session cookie becomes `SameSite=None; Secure` in production; CORS echoes an explicit origin allow-list.

**Tech Stack:** Node 20+, Express 4, TypeScript, tsx, vitest + supertest, `@libsql/client`, Vite/React (frontend, no logic change).

**Spec:** `C:\Users\Ezeking\Grok\docs\superpowers\specs\2026-11-24-job-tracker-deploy-design.md` (authoritative).

## Global Constraints

- Repo: `C:\Users\Ezeking\Grok\job-tracker-web3`, branch `master`, remote `origin`. Commit to `master`, push at the end of each task.
- **76 backend tests must still pass** (ported to async, in-memory libSQL `:memory:`); **101 frontend tests stay green**; `npm run typecheck` and `npm run build` (frontend) clean.
- No feature / UI / route / contract changes. Schema (`users`, `applications`) identical.
- **Never create or commit any `.env*` file** (a deny rule blocks them; that includes `.env.example`). Document env in `DEPLOY.md` / READMEs.
- Every commit message ends with a trailing line: `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
- Env names (spec §4.2/§10): backend `PORT`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET`, `ALLOWED_ORIGIN` (comma list allowed); frontend `VITE_API_BASE_URL`, `VITE_PINATA_JWT`.
- Cookie: `httpOnly; Secure; SameSite=None` in production; `Lax`/non-Secure locally. CORS `origin` = explicit allow-list, `credentials: true`, never `*`. `app.set('trust proxy', 1)`.
- Windows host, Git Bash. A GateGuard hook blocks the first Bash command and each new-file Write until you state the facts it asks for; then retry the same call.

## File Structure

| File | Change | Responsibility |
|------|--------|----------------|
| `backend/package.json` | modify | swap `better-sqlite3` → `@libsql/client`; `tsx` → dependencies; `engines` |
| `backend/src/db.ts` | rewrite | `Db` = libSQL client, `openDb(url, token?)` async, `all/get/run` helpers |
| `backend/src/async-handler.ts` | create | `asyncHandler` wrapper for Express 4 |
| `backend/src/config.ts` | modify | `dbUrl`, `dbAuthToken`, `allowedOrigins`, prod fail-fast, derived `siweDomain` |
| `backend/src/app.ts` | modify | CORS allow-list, `trust proxy` |
| `backend/src/auth.ts`, `applications.ts`, `reminders.ts` | modify | async DB access; cookie options |
| `backend/src/server.ts` | modify | async bootstrap |
| `backend/test/*.ts` | modify | await async DB; new config/cookie/CORS tests |
| `render.yaml` | create (repo root) | Render blueprint |
| `frontend/vercel.json` | create | SPA rewrite |
| `DEPLOY.md` | create (repo root) | newcomer hosting steps |
| `README.md`, `backend/README.md`, `ARCHITECTURE.md` | modify | decision log, env table, driver mentions |

---

### Task 1: Port the data layer to async libSQL

**Files:**
- Modify: `backend/package.json`, `backend/src/db.ts`, `backend/src/auth.ts`, `backend/src/applications.ts`, `backend/src/reminders.ts`, `backend/src/server.ts`
- Create: `backend/src/async-handler.ts`
- Test: `backend/test/db.test.ts`, `backend/test/helpers.ts`, `backend/test/auth.test.ts`, `backend/test/applications.test.ts`, `backend/test/reminders.test.ts`

**Interfaces:**
- Produces (`db.ts`):
  - `type Db = Client` (from `@libsql/client`)
  - `openDb(url: string, authToken?: string): Promise<Db>` — `url` is `:memory:`, `file:./path.db`, or `libsql://…`
  - `all<T>(db: Db, sql: string, args?: InValue[]): Promise<T[]>` — rows as plain objects
  - `get<T>(db: Db, sql: string, args?: InValue[]): Promise<T | undefined>`
  - `run(db: Db, sql: string, args?: InValue[]): Promise<{ changes: number; lastInsertRowid: number }>`
- Produces (`async-handler.ts`): `asyncHandler(fn: (req, res, next) => Promise<unknown>): RequestHandler` — forwards rejections to `next(err)`.
- Produces: `requireAuth(db, config)` is still a `RequestHandler` (now internally async). `makeTestApp()` in helpers becomes **async** → `await makeTestApp()`.
- Config is untouched in this task (`config.dbPath` still exists); `server.ts` passes `` `file:${config.dbPath}` `` (or `:memory:`) temporarily. Task 2 replaces that.

- [ ] **Step 1: Swap dependencies**

```bash
cd backend
npm uninstall better-sqlite3 @types/better-sqlite3
npm install @libsql/client
npm install tsx            # moves tsx to dependencies so Render's build can run `tsx` at start
```
Then add to `backend/package.json` top level: `"engines": { "node": ">=20" }`.
Expected: `package.json` lists `@libsql/client` and `tsx` under `dependencies`; no `better-sqlite3`.

- [ ] **Step 2: Rewrite the DB test first (RED)**

Replace `backend/test/db.test.ts` with:

```ts
import { describe, it, expect } from 'vitest'
import { openDb, all, get, run } from '../src/db'

describe('openDb', () => {
  it('creates users and applications tables', async () => {
    const db = await openDb(':memory:')
    const rows = await all<{ name: string }>(
      db,
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    expect(rows.map((r) => r.name)).toEqual(['applications', 'users'])
  })

  it('enforces the user_address foreign key', async () => {
    const db = await openDb(':memory:')
    await expect(
      run(db, "INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)"),
    ).rejects.toThrow(/FOREIGN KEY/)
  })

  it("defaults status to 'Saved' and reminder_dismissed to 0", async () => {
    const db = await openDb(':memory:')
    await run(db, "INSERT INTO users (address, created_at) VALUES ('0xabc', 1)")
    await run(db, "INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)")
    expect(await get(db, 'SELECT status, reminder_dismissed FROM applications')).toEqual({
      status: 'Saved',
      reminder_dismissed: 0,
    })
  })

  it('run() reports changes and lastInsertRowid as numbers; get() is undefined when no row', async () => {
    const db = await openDb(':memory:')
    await run(db, "INSERT INTO users (address, created_at) VALUES ('0xabc', 1)")
    const ins = await run(
      db,
      "INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES (?, 'A','B',1,1)",
      ['0xabc'],
    )
    expect(ins).toEqual({ changes: 1, lastInsertRowid: 1 })
    expect(await get(db, 'SELECT * FROM applications WHERE id = ?', [999])).toBeUndefined()
  })
})
```

- [ ] **Step 3: Run it — expect FAIL**

Run: `cd backend && npx vitest run test/db.test.ts`
Expected: FAIL (`all`/`get`/`run` not exported / old driver gone).

- [ ] **Step 4: Rewrite `backend/src/db.ts`**

Keep the existing `SCHEMA` constant **byte-for-byte**; replace everything else:

```ts
import { createClient, type Client, type InValue } from '@libsql/client'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type Db = Client

const SCHEMA = `...unchanged schema string from the current file...`

/**
 * url: ':memory:' (tests), 'file:./data/tracker.db' (local dev) or 'libsql://…' (Turso).
 * NOTE: never use db.transaction() with ':memory:' — libSQL reopens the connection and the
 * in-memory data is lost. The app does not use transactions.
 */
export async function openDb(url: string, authToken?: string): Promise<Db> {
  if (url.startsWith('file:')) mkdirSync(dirname(url.slice('file:'.length)), { recursive: true })
  const db = createClient({ url, authToken })
  await db.execute('PRAGMA foreign_keys = ON')
  await db.executeMultiple(SCHEMA)
  return db
}

export async function all<T>(db: Db, sql: string, args: InValue[] = []): Promise<T[]> {
  const rs = await db.execute({ sql, args })
  return rs.rows.map((row) => Object.fromEntries(rs.columns.map((c, i) => [c, row[i]])) as T)
}

export async function get<T>(db: Db, sql: string, args: InValue[] = []): Promise<T | undefined> {
  return (await all<T>(db, sql, args))[0]
}

export async function run(
  db: Db,
  sql: string,
  args: InValue[] = [],
): Promise<{ changes: number; lastInsertRowid: number }> {
  const rs = await db.execute({ sql, args })
  return { changes: rs.rowsAffected, lastInsertRowid: Number(rs.lastInsertRowid ?? 0) }
}
```
(No WAL pragma — not applicable to remote Turso.)

- [ ] **Step 5: Run db tests — expect PASS**

Run: `cd backend && npx vitest run test/db.test.ts` → 4 passed.
If the FOREIGN KEY test fails because libSQL did not enforce FKs, keep `PRAGMA foreign_keys = ON` and investigate (the behaviour is required).

- [ ] **Step 6: Create `backend/src/async-handler.ts`**

```ts
import type { NextFunction, Request, RequestHandler, Response } from 'express'

/** Express 4 does not catch rejected promises — forward them to the error handler. */
export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next)
  }
}
```

- [ ] **Step 7: Port `auth.ts`**

Imports: add `import { get, run, type Db } from './db'` (drop the old `type Db` import) and `import { asyncHandler } from './async-handler'`. Change `requireAuth` to:

```ts
export function requireAuth(db: Db, config: Config): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE]
    const address = typeof token === 'string' ? verifySession(token, config) : null
    const exists = address ? await get(db, 'SELECT 1 AS ok FROM users WHERE address = ?', [address]) : undefined
    if (!address || !exists) {
      res.status(401).json({ error: 'Not authenticated' })
      return
    }
    res.locals.address = address
    next()
  })
}
```
In `/login`, replace the insert with:
`await run(db, 'INSERT OR IGNORE INTO users (address, created_at) VALUES (?, ?)', [address, now()])`
(the surrounding `try/catch → next(err)` already exists; leave it).

- [ ] **Step 8: Port `applications.ts`**

Import `{ all, get, run, type Db } from './db'`, `{ asyncHandler } from './async-handler'`, and `type InValue` from `@libsql/client`. Replace the router body's DB access:

```ts
const findOwned = (id: number, address: string) =>
  get<ApplicationRow>(db, 'SELECT * FROM applications WHERE id = ? AND user_address = ?', [id, address])

router.get('/', asyncHandler(async (_req, res) => {
  const rows = await all<ApplicationRow>(
    db,
    'SELECT * FROM applications WHERE user_address = ? ORDER BY created_at DESC, id DESC',
    [callerAddress(res)],
  )
  res.json(rows.map(toApplication))
}))

router.post('/', validateBody(createApplicationSchema), asyncHandler(async (req, res) => {
  const input = req.body as CreateApplicationInput
  const t = now()
  const info = await run(
    db,
    `INSERT INTO applications
       (user_address, company, role, status, applied_date, follow_up_date, notes,
        portfolio_cid, portfolio_hash, tx_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      callerAddress(res), input.company, input.role, input.status,
      input.applied_date ?? null, input.follow_up_date ?? null, input.notes ?? null,
      input.portfolio_cid ?? null, input.portfolio_hash ?? null, input.tx_hash ?? null, t, t,
    ],
  )
  const row = (await findOwned(info.lastInsertRowid, callerAddress(res)))!
  res.status(201).json(toApplication(row))
}))
```
PATCH: keep the first (id-validation) middleware as is; make the second handler `asyncHandler(async (req, res) => {…})`, type `values` as `InValue[]`, and use
`const info = await run(db, \`UPDATE applications SET ${sets.join(', ')} WHERE id = ? AND user_address = ?\`, values)` and `res.json(toApplication((await findOwned(id, callerAddress(res)))!))`. DELETE: `asyncHandler(async …)` with `await run(db, 'DELETE FROM applications WHERE id = ? AND user_address = ?', [id, callerAddress(res)])`. All status codes/bodies unchanged.

- [ ] **Step 9: Port `reminders.ts`**

Import `{ all, get, run, type Db }` and `asyncHandler`. `GET /reminders` → `asyncHandler(async …)` using `await all<ApplicationRow>(db, <same SQL>, [callerAddress(res), t])`. Dismiss route → `asyncHandler(async …)`: `const info = await run(db, 'UPDATE applications SET reminder_dismissed = 1, updated_at = ? WHERE id = ? AND user_address = ?', [now(), id, address])`, then `const row = (await get<ApplicationRow>(db, 'SELECT * FROM applications WHERE id = ? AND user_address = ?', [id, address]))!`. Behaviour unchanged.

- [ ] **Step 10: Port `server.ts`**

```ts
import 'dotenv/config'
import { loadConfig } from './config'
import { openDb } from './db'
import { createApp } from './app'

async function main() {
  const config = loadConfig()
  const url = config.dbPath === ':memory:' ? ':memory:' : `file:${config.dbPath}`
  const db = await openDb(url)
  const app = createApp({ db, config })
  app.listen(config.port, () => {
    console.log(`job-tracker backend listening on http://localhost:${config.port}`)
  })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
```
(`app.ts` needs no change in this task.)

- [ ] **Step 11: Port the tests**

- `test/helpers.ts`: `makeTestApp` becomes `export async function makeTestApp()` and does `const db = await openDb(':memory:')`.
- In every test file replace `makeTestApp()` with `await makeTestApp()` (make enclosing callbacks `async`; the `const t = makeTestApp()` at `applications.test.ts:10` and `reminders.test.ts:55` sit in setup helpers/`beforeEach` — make those async too).
- Convert direct DB calls using `all/get/run` from `../src/db`, e.g.
  - `auth.test.ts:38` → `const user = await get(db, 'SELECT address FROM users WHERE address = ?', [wallet.address.toLowerCase()])`
  - `auth.test.ts:50` → `expect(((await get<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM users'))!).n).toBe(1)`
  - `auth.test.ts:104` → `await db.execute('DROP TABLE users')`
  - `auth.test.ts:165` → `await run(db, 'DELETE FROM users')`
- Any other `db.prepare/exec` in the test files (grep `db\.` and `\.prepare`) gets the same treatment. Do not weaken assertions.

- [ ] **Step 12: Verify**

Run: `cd backend && npm test && npm run typecheck`
Expected: all tests pass — the original 76 behaviours plus 1 new db test (77 total; report the exact count) — and typecheck clean. `grep -rn "better-sqlite3" backend/src backend/test backend/package.json` returns nothing.

- [ ] **Step 13: Commit and push**

```bash
git add backend
git commit -m "refactor(backend): port data layer from better-sqlite3 to async @libsql/client

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
git push origin master
```

---

### Task 2: Production config, cross-domain cookie, CORS, trust proxy

**Files:**
- Modify: `backend/src/config.ts`, `backend/src/app.ts`, `backend/src/auth.ts`, `backend/src/server.ts`, `backend/test/helpers.ts`, `backend/test/config.test.ts`
- Create: `backend/test/production.test.ts`

**Interfaces:**
- Consumes: Task 1's `openDb(url, token?)`, `makeTestApp()`.
- Produces — `Config` becomes:

```ts
export interface Config {
  port: number
  jwtSecret: string
  dbUrl: string            // 'libsql://…' (Turso) | 'file:./data/tracker.db' | ':memory:'
  dbAuthToken?: string
  siweDomain: string
  allowedOrigins: string[] // normalised origins, e.g. ['https://app.vercel.app']
  isProduction: boolean
  sessionTtlSeconds: number
  nonceTtlMs: number
}
```
  (`dbPath` and `corsOrigin` are removed; the `CORS_ORIGIN` env is replaced by `ALLOWED_ORIGIN`.)
- Produces: `makeTestApp(env: Record<string, string> = {})` — extra env merged over the test defaults; `cookieOptions(config)` exported from `auth.ts`.

- [ ] **Step 1: Write failing config tests**

In `backend/test/config.test.ts` replace the first two tests and the production tests with:

```ts
const PROD = {
  NODE_ENV: 'production',
  JWT_SECRET: 'x'.repeat(32),
  TURSO_DATABASE_URL: 'libsql://db-user.turso.io',
  TURSO_AUTH_TOKEN: 'tok',
  ALLOWED_ORIGIN: 'https://tracker.vercel.app',
}

it('uses safe dev defaults', () => {
  const c = loadConfig({})
  expect(c.port).toBe(3001)
  expect(c.jwtSecret.length).toBeGreaterThan(10)
  expect(c.dbUrl).toBe('file:./data/tracker.db')
  expect(c.dbAuthToken).toBeUndefined()
  expect(c.siweDomain).toBe('localhost:5173')
  expect(c.allowedOrigins).toEqual(['http://localhost:5173'])
  expect(c.isProduction).toBe(false)
  expect(c.sessionTtlSeconds).toBe(86400)
  expect(c.nonceTtlMs).toBe(300000)
})

it('reads overrides from env', () => {
  const c = loadConfig({
    PORT: '4000', JWT_SECRET: 's3cret', DB_PATH: ':memory:',
    SIWE_DOMAIN: 'custom.example.com', ALLOWED_ORIGIN: 'https://app.example.com',
  })
  expect(c).toMatchObject({ port: 4000, jwtSecret: 's3cret', dbUrl: ':memory:', siweDomain: 'custom.example.com', allowedOrigins: ['https://app.example.com'] })
})

it('prefers Turso when TURSO_DATABASE_URL is set', () => {
  const c = loadConfig({ ...PROD })
  expect(c).toMatchObject({ dbUrl: 'libsql://db-user.turso.io', dbAuthToken: 'tok', isProduction: true })
})

it('derives siweDomain from the first allowed origin and accepts a comma list', () => {
  const c = loadConfig({ ...PROD, ALLOWED_ORIGIN: 'https://a.vercel.app/, https://b.vercel.app' })
  expect(c.allowedOrigins).toEqual(['https://a.vercel.app', 'https://b.vercel.app'])
  expect(c.siweDomain).toBe('a.vercel.app')
})

it.each(['*', 'not a url', ','])('rejects invalid ALLOWED_ORIGIN %j', (ALLOWED_ORIGIN) => {
  expect(() => loadConfig({ ALLOWED_ORIGIN })).toThrow(/ALLOWED_ORIGIN/)
})

it('requires JWT_SECRET, TURSO_DATABASE_URL and ALLOWED_ORIGIN in production', () => {
  expect(() => loadConfig({ ...PROD, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/)
  expect(() => loadConfig({ ...PROD, JWT_SECRET: '' })).toThrow(/JWT_SECRET is required in production/)
  expect(() => loadConfig({ ...PROD, TURSO_DATABASE_URL: undefined })).toThrow(/TURSO_DATABASE_URL is required in production/)
  expect(() => loadConfig({ ...PROD, ALLOWED_ORIGIN: undefined })).toThrow(/ALLOWED_ORIGIN is required in production/)
})

it('rejects a short JWT_SECRET in production', () => {
  expect(() => loadConfig({ ...PROD, JWT_SECRET: 'x'.repeat(31) })).toThrow(/at least 32/)
})
```
Keep the existing "empty JWT_SECRET is unset in dev" and PORT tests unchanged.

- [ ] **Step 2: Run — expect FAIL**

Run: `cd backend && npx vitest run test/config.test.ts` → FAIL (`dbUrl` undefined etc.).

- [ ] **Step 3: Implement `config.ts`**

Replace the `Config` interface (per Interfaces above) and `loadConfig` (keep `DEV_JWT_SECRET`, `MIN_PROD_SECRET_LENGTH`, `DEFAULT_PORT`, `parsePort`):

```ts
const DEFAULT_ORIGIN = 'http://localhost:5173'

function nonEmpty(v: string | undefined): string | undefined {
  return v?.trim() ? v.trim() : undefined
}

function parseOrigins(raw: string): string[] {
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean)
  if (parts.length === 0) throw new Error('ALLOWED_ORIGIN must contain at least one origin')
  return parts.map((o) => {
    try {
      return new URL(o).origin
    } catch {
      throw new Error(`ALLOWED_ORIGIN has an invalid origin: "${o}"`)
    }
  })
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const isProduction = env.NODE_ENV === 'production'
  const jwtSecret = (env.JWT_SECRET?.trim() ? env.JWT_SECRET : undefined) ?? (isProduction ? undefined : DEV_JWT_SECRET)
  if (!jwtSecret) throw new Error('JWT_SECRET is required in production')
  if (isProduction && jwtSecret.length < MIN_PROD_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_PROD_SECRET_LENGTH} characters in production`)
  }

  const tursoUrl = nonEmpty(env.TURSO_DATABASE_URL)
  if (isProduction && !tursoUrl) throw new Error('TURSO_DATABASE_URL is required in production')
  const dbPath = env.DB_PATH ?? './data/tracker.db'
  const dbUrl = tursoUrl ?? (dbPath === ':memory:' ? ':memory:' : `file:${dbPath}`)

  const originRaw = nonEmpty(env.ALLOWED_ORIGIN)
  if (isProduction && !originRaw) throw new Error('ALLOWED_ORIGIN is required in production')
  const allowedOrigins = parseOrigins(originRaw ?? DEFAULT_ORIGIN)

  return {
    port: parsePort(env.PORT),
    jwtSecret,
    dbUrl,
    dbAuthToken: nonEmpty(env.TURSO_AUTH_TOKEN),
    siweDomain: nonEmpty(env.SIWE_DOMAIN) ?? new URL(allowedOrigins[0]).host,
    allowedOrigins,
    isProduction,
    sessionTtlSeconds: 60 * 60 * 24,
    nonceTtlMs: 5 * 60 * 1000,
  }
}
```
(`siweDomain` stays `localhost:5173` locally because the default origin's host is that.)

- [ ] **Step 4: Run config tests — expect PASS.**

- [ ] **Step 5: Write failing production-behaviour tests**

First update `test/helpers.ts`: `makeTestApp(env: Record<string, string> = {})` calls `loadConfig({ JWT_SECRET: 'test-secret', SIWE_DOMAIN: TEST_DOMAIN, ...env })` (drop `DB_PATH`) and `openDb(':memory:')`.

Create `backend/test/production.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { Wallet } from 'ethers'
import { makeTestApp, signSiwe } from './helpers'

const ORIGIN = 'https://tracker.vercel.app'
const PROD_ENV = {
  NODE_ENV: 'production',
  JWT_SECRET: 'x'.repeat(32),
  TURSO_DATABASE_URL: 'libsql://unused-in-tests.turso.io',
  ALLOWED_ORIGIN: ORIGIN,
  SIWE_DOMAIN: 'tracker.vercel.app',
}

async function login(env: Record<string, string>, domain: string) {
  const { app } = await makeTestApp(env)
  const wallet = Wallet.createRandom()
  const agent = request.agent(app)
  const { body } = await agent.get('/nonce')
  const { message, signature } = await signSiwe(wallet, body.nonce, { domain })
  const res = await agent.post('/login').send({ message, signature })
  return { app, res }
}

describe('production cookie', () => {
  it('is HttpOnly; Secure; SameSite=None in production', async () => {
    const { res } = await login(PROD_ENV, 'tracker.vercel.app')
    expect(res.status).toBe(200)
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/session=/)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/Secure/i)
    expect(cookie).toMatch(/SameSite=None/i)
  })

  it('stays Lax and non-Secure locally', async () => {
    const { res } = await login({}, 'localhost:5173')
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).not.toMatch(/Secure/i)
  })
})

describe('CORS', () => {
  it('echoes the allowed origin with credentials, never *', async () => {
    const { app } = await makeTestApp(PROD_ENV)
    const res = await request(app).get('/nonce').set('Origin', ORIGIN)
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
  })

  it('does not allow other origins', async () => {
    const { app } = await makeTestApp(PROD_ENV)
    const res = await request(app).get('/nonce').set('Origin', 'https://evil.example')
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('supports a comma-separated allow-list', async () => {
    const { app } = await makeTestApp({ ...PROD_ENV, ALLOWED_ORIGIN: `${ORIGIN},https://second.vercel.app` })
    const res = await request(app).get('/nonce').set('Origin', 'https://second.vercel.app')
    expect(res.headers['access-control-allow-origin']).toBe('https://second.vercel.app')
  })
})

describe('proxy', () => {
  it('trusts the first proxy hop (Render terminates TLS)', async () => {
    const { app } = await makeTestApp()
    expect(app.get('trust proxy')).toBe(1)
  })
})
```

- [ ] **Step 6: Run — expect FAIL** (`npx vitest run test/production.test.ts`): cookie is `SameSite=Lax`, CORS uses the removed field, no trust proxy.

- [ ] **Step 7: Implement**

`auth.ts` — export and replace `cookieOptions`:

```ts
export function cookieOptions(config: Config): CookieOptions {
  // Frontend (Vercel) and backend (Render) are different sites in production, so the session
  // cookie must be SameSite=None (which browsers only accept with Secure). Locally both run
  // over http on localhost, so Lax/non-Secure keeps dev working.
  return config.isProduction
    ? { httpOnly: true, secure: true, sameSite: 'none', path: '/' }
    : { httpOnly: true, secure: false, sameSite: 'lax', path: '/' }
}
```
`app.ts` — after `app.disable('x-powered-by')` add `app.set('trust proxy', 1)` and change cors to
`app.use(cors({ origin: config.allowedOrigins, credentials: true }))`.

`server.ts` — replace the temporary URL logic with `const db = await openDb(config.dbUrl, config.dbAuthToken)`.

- [ ] **Step 8: Verify**

Run: `cd backend && npm test && npm run typecheck` → all green (report counts). Then local smoke: `cd backend && (npx tsx src/server.ts & sleep 4; curl -s localhost:3001/nonce; kill %1)` prints `{"nonce":"…"}` (creates git-ignored `backend/data/`).

- [ ] **Step 9: Commit and push**

```bash
git add backend
git commit -m "feat(backend): production config, cross-site SIWE cookie, CORS allow-list, trust proxy

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
git push origin master
```

---

### Task 3: Hosting config files (`render.yaml`, `vercel.json`) and `DEPLOY.md`

**Files:**
- Create: `render.yaml` (repo root), `frontend/vercel.json`, `DEPLOY.md` (repo root)

**Interfaces:** Consumes env names from Task 2 (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET`, `ALLOWED_ORIGIN`, `NODE_ENV`); health check path `/nonce` (public GET, exists today).

- [ ] **Step 1: Create `render.yaml`**

```yaml
# Render Blueprint for the backend. See DEPLOY.md.
services:
  - type: web
    name: job-tracker-backend
    runtime: node
    plan: free
    rootDir: backend
    buildCommand: npm ci
    startCommand: npm start
    healthCheckPath: /nonce
    envVars:
      - key: NODE_ENV
        value: production
      - key: NODE_VERSION
        value: "20"
      - key: JWT_SECRET
        generateValue: true      # Render creates a long random secret for you
      - key: TURSO_DATABASE_URL
        sync: false              # you paste this in the Render dashboard
      - key: TURSO_AUTH_TOKEN
        sync: false
      - key: ALLOWED_ORIGIN
        sync: false              # your Vercel URL, e.g. https://job-tracker.vercel.app
```
(`PORT` is injected by Render automatically.)

- [ ] **Step 2: Create `frontend/vercel.json`**

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

- [ ] **Step 3: Write `DEPLOY.md`** (repo root) with exactly this structure and content (light wording edits OK; keep every step):

```markdown
# Deploying the Job Tracker (Vercel + Render + Turso)

For someone who has never deployed before. Everything here is free. You need accounts on
GitHub (already have), **Turso**, **Render** and **Vercel** (sign up to each with "Continue with GitHub").
Total time: about 30 minutes. You will paste a few values between the three sites, so keep a
scratch note open.

What goes where:

| Piece | Host | Why you need it |
|---|---|---|
| Database | Turso | Keeps data forever (Render's own disk is wiped on restart) |
| Backend (API) | Render | Runs the Node server |
| Frontend (website) | Vercel | Serves the page teammates open |

You will also need your Pinata JWT (the same one in your local `frontend/.env`).

## 1. Create the database (Turso)
1. Go to https://turso.tech and sign in with GitHub.
2. Click **Create Database**. Name it `job-tracker`; keep the default group/location; confirm.
3. Open the database. Copy its **URL** (starts with `libsql://`). Save it as `TURSO_DATABASE_URL`.
4. Click **Generate Token** (or **Create Token**), choose **Read & Write**, no expiry. Copy it. Save as `TURSO_AUTH_TOKEN`.
   You will not see the token again — if you lose it, generate a new one.

## 2. Deploy the backend (Render)
1. Go to https://render.com, sign in with GitHub.
2. **New +** → **Blueprint** → connect the repo `Ezechis/job-tracker-web3` → **Connect**. Render reads `render.yaml`.
3. Render asks for the three values marked "sync: false":
   - `TURSO_DATABASE_URL` — paste from step 1.3
   - `TURSO_AUTH_TOKEN` — paste from step 1.4
   - `ALLOWED_ORIGIN` — type `http://localhost:5173` for now (you fix it in step 4)
   `JWT_SECRET` is generated for you.
4. Click **Apply / Deploy**. Wait until the service shows **Live** (first build takes a few minutes).
5. Copy the service URL at the top (like `https://job-tracker-backend-xxxx.onrender.com`). Save it as `BACKEND_URL`.
6. Check it works: open `BACKEND_URL/nonce` in a browser. You should see `{"nonce":"..."}`.

(If Blueprint is unavailable: **New +** → **Web Service**, repo above, Root Directory `backend`,
Build `npm ci`, Start `npm start`, Instance Type **Free**, and add the env vars from `render.yaml` by hand,
including `NODE_ENV=production` and a `JWT_SECRET` of at least 32 random characters.)

## 3. Deploy the frontend (Vercel)
1. Go to https://vercel.com, sign in with GitHub.
2. **Add New…** → **Project** → import `Ezechis/job-tracker-web3`.
3. Set **Root Directory** to `frontend` (click Edit). Framework should auto-detect as **Vite**.
4. Open **Environment Variables** and add:
   - `VITE_API_BASE_URL` = your `BACKEND_URL` (no trailing slash)
   - `VITE_PINATA_JWT` = your Pinata JWT
5. Click **Deploy**. When done, copy your site URL (like `https://job-tracker-web3.vercel.app`). Save as `FRONTEND_URL`.

## 4. Tell the backend who the frontend is
1. Back in Render → your service → **Environment**.
2. Change `ALLOWED_ORIGIN` to your `FRONTEND_URL` exactly (`https://…vercel.app`, no trailing slash, no path).
3. **Save changes** — Render redeploys (about a minute).
   (The sign-in "domain" is taken from this URL automatically.)

## 5. Verify (acceptance test)
1. Open `FRONTEND_URL` in **Chrome** (normal window, not incognito), with MetaMask on **Sepolia**.
2. **Connect wallet** → **Sign in** (signing is free) → you reach the dashboard.
3. Add a job application. Refresh the page — it is still there.
4. Upload a portfolio file → approve the Sepolia transaction → verify it.
5. Wait ~20 minutes (the free backend sleeps), reload: the first load is slow (30–60 s) but **your data is still there**.

## Troubleshooting
| Symptom | Fix |
|---|---|
| "Cannot reach the server" right after being idle | The free backend is waking up. Wait up to a minute and retry. |
| Browser console shows a CORS error | `ALLOWED_ORIGIN` on Render doesn't exactly equal `FRONTEND_URL` (scheme + host only). Fix and save. |
| Sign-in succeeds but you land back on the sign-in screen | Your browser blocks cross-site cookies. Use normal Chrome; Safari, Brave and incognito windows block them. |
| "Signature verification failed" | `ALLOWED_ORIGIN` is wrong or you opened the site via a different URL (e.g. a Vercel preview URL). Use the production `FRONTEND_URL`. |
| Render deploy fails with "… is required in production" | An env var is missing — add it in Render → Environment. |
| Changed an env var on Vercel but nothing changed | Vercel bakes `VITE_*` values in at build time: Deployments → **Redeploy**. |

## Updating later
Push to `master` — Render and Vercel redeploy automatically.
```

- [ ] **Step 4: Verify**

Both files parse: `node -e "JSON.parse(require('fs').readFileSync('frontend/vercel.json','utf8'))"` and a YAML parse of `render.yaml` (e.g. `python -c "import yaml;yaml.safe_load(open('render.yaml'))"`, or eyeball indentation if PyYAML is absent). `git status` shows no `.env*` files.

- [ ] **Step 5: Commit and push**

```bash
git add render.yaml frontend/vercel.json DEPLOY.md
git commit -m "docs(deploy): render.yaml, vercel.json and DEPLOY.md

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
git push origin master
```

---

### Task 4: README decision log + doc updates

**Files:**
- Modify: `README.md` (insert before `## Testing status`), `backend/README.md` (intro + env table), `ARCHITECTURE.md:44`, `frontend/README.md` (env section)

- [ ] **Step 1: Add to `README.md`** two sections, `## Design decisions` and `## Deploying`:

```markdown
## Design decisions

Every major choice and *why* we made it, so future teammates don't have to guess.

| Decision | Why |
|----------|-----|
| On-chain for proof, off-chain for state | Immutable data (the portfolio hash) belongs on-chain; mutable data (status, notes, follow-up dates) is cheap and instant off-chain. |
| Sepolia testnet | Free test ETH; no real funds at risk for a class project. |
| Sign-In With Ethereum (no passwords) | The wallet is the identity: no password storage, less code, nothing to leak. |
| IPFS (Pinata) for files, hash on-chain | Decentralised file storage; only the tamper-proof fingerprint goes on-chain. |
| In-app reminders (no email) | Avoids SMTP/scheduler infrastructure while still demonstrating the due/overdue logic. |
| **Turso (hosted SQLite) over Postgres** | The app was already SQLite. Turso speaks the same SQL, so going online meant swapping only the driver (`better-sqlite3` → `@libsql/client`, now async) and the backend tests stayed valid. Postgres would have required translating the SQL dialect (`AUTOINCREMENT`, `INSERT OR IGNORE`, placeholders, types) and re-validating everything — far higher risk for no benefit at this scale. Both options are free and persistent. |
| A persistent database at all (not Render's disk) | Render's free disk is ephemeral and the service sleeps; keeping data in Turso means restarts and sleeps never lose anything. |
| Render (backend) + Vercel (frontend) | Free tiers, auto-deploy from GitHub, minimal config. Render's idle sleep (30–60 s cold start) is acceptable because data lives in Turso. |
| `SameSite=None; Secure` cookie + explicit CORS origin | Frontend and backend are different sites in production, so the session cookie must be cross-site; CORS echoes only the configured origin(s) (never `*` with credentials). Known limit: browsers that block third-party cookies (Safari, Brave, incognito) can't stay signed in — use Chrome. |
| Production fails fast on missing config | `JWT_SECRET`, `TURSO_DATABASE_URL` and `ALLOWED_ORIGIN` are required in production, so a mis-set deploy crashes loudly instead of silently using an ephemeral local DB or a localhost origin. |
| Client-side Pinata JWT (not a proxy) | Acceptable for a scoped, rotatable, testnet pinning key; a backend upload proxy is production hardening deferred for scope. |

## Deploying

Step-by-step hosting instructions (Turso → Render → Vercel) are in [DEPLOY.md](DEPLOY.md).
```

Also add to the README's "Known limitations" list: `- Free backend sleeps after ~15 min idle (30–60 s first request); browsers that block third-party cookies can't keep a session.`

- [ ] **Step 2: Update `backend/README.md`**

Line 3: `Express + SQLite (`better-sqlite3`) API` → ``Express + SQLite (libSQL via `@libsql/client`; Turso in production) API``. Replace the env table rows for `DB_PATH` and `CORS_ORIGIN` with the table below, and update the sample env block (~lines 44–45) to use `ALLOWED_ORIGIN` instead of `CORS_ORIGIN`:

| Variable | Default | Notes |
|---|---|---|
| `TURSO_DATABASE_URL` | unset | Turso `libsql://…` URL. **Required in production.** Unset locally → local file. |
| `TURSO_AUTH_TOKEN` | unset | Turso token (used with the URL above). |
| `DB_PATH` | `./data/tracker.db` | Local SQLite file used when `TURSO_DATABASE_URL` is unset; `:memory:` for throwaway. |
| `ALLOWED_ORIGIN` | `http://localhost:5173` | Browser origin(s) allowed by CORS, comma-separated. **Required in production.** Also the default for `SIWE_DOMAIN` (host of the first origin). |
| `SIWE_DOMAIN` | host of first `ALLOWED_ORIGIN` | Override only if the frontend host differs. |
| `JWT_SECRET` | dev default | **Required in production**, ≥ 32 chars. |
| `NODE_ENV` | — | `production` enables `SameSite=None; Secure` cookies and the required-config checks. |

- [ ] **Step 3:** `ARCHITECTURE.md:44` — replace `` `better-sqlite3` `` with `` `@libsql/client` (SQLite locally, Turso in production)``. In `frontend/README.md` env section, document `VITE_API_BASE_URL` (backend URL; set in Vercel for production) next to the existing vars (read the file first; add only if missing).

- [ ] **Step 4: Verify** — `grep -rn "CORS_ORIGIN\|better-sqlite3" README.md backend/README.md ARCHITECTURE.md frontend/README.md` returns nothing except the intentional mention inside the decision-log row.

- [ ] **Step 5: Commit and push**

```bash
git add README.md backend/README.md ARCHITECTURE.md frontend/README.md
git commit -m "docs: design-decision log, deploy pointer, updated env docs

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
git push origin master
```

---

### Task 5: Whole-branch verification and final review

**Files:** none new (fixes only).

- [ ] **Step 1:** `cd backend && npm ci && npm test && npm run typecheck` → all pass (record the count).
- [ ] **Step 2:** `cd frontend && npm ci && npm test && npm run typecheck && npm run build` → 101 tests pass, typecheck and build clean.
- [ ] **Step 3:** Fail-fast smoke: `cd backend && NODE_ENV=production npx tsx src/server.ts` exits non-zero with `JWT_SECRET is required in production`.
- [ ] **Step 4:** `git ls-files | grep -i "\.env"` returns nothing; `git grep -n "better-sqlite3"` returns only the decision-log mention.
- [ ] **Step 5:** Fresh final reviewer reviews `git diff <sha-before-task-1>..HEAD` against the spec: coverage §4–§9, async correctness (every DB call awaited; no handler can leave a rejection unhandled), security of cookie/CORS/config, docs accuracy vs code. Fix Critical/Important findings, re-run steps 1–2, commit, push.
- [ ] **Step 6:** Report summary and STOP (do not attempt Render/Vercel/Turso hosting).
