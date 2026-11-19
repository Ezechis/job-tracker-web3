# Job Tracker Web3 — Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Express + SQLite backend (layer 2 of 3): SIWE wallet auth, owner-scoped applications CRUD, and computed in-app reminders.

**Architecture:** A `createApp({ db, config, now })` factory wires small routers (auth, applications, reminders) around a `better-sqlite3` handle. Auth = SIWE verified server-side → JWT in an httpOnly cookie; every `/api/*` route reads the wallet address from the verified JWT (`res.locals.address`) and scopes every SQL statement with it. Reminders are computed on read (no worker). The clock is injected (`now`) so due/overdue and nonce TTL are testable.

**Tech Stack:** Node 22, TypeScript (ESM, run with `tsx`), Express 4, `better-sqlite3`, `zod`, `siwe` + `ethers` v6, `jsonwebtoken`, `cookie-parser`, `cors`, `dotenv`; tests with `vitest` + `supertest`.

Spec: `docs/superpowers/specs/2026-11-19-job-tracker-web3-design.md` (section 6 is authoritative).

## Global Constraints

Every task's requirements implicitly include this section.

- Repo: `C:\Users\Ezeking\Grok\job-tracker-web3`, branch `master`, remote `origin`. All backend code under `backend/`. Do NOT touch `contracts/` or `frontend/`.
- DB access: `better-sqlite3` raw SQL (NOT Prisma). The backend never touches the chain.
- **Do NOT create any `.env` or `.env.example` file** (blocked by a deny rule). Config comes from `process.env` with safe DEV defaults in code; required vars are documented in `backend/README.md`. `backend/.gitignore` must ignore `.env`.
- Wallet address always comes from the verified JWT, never from request body/query. Every query on `applications` includes `user_address = ?` with the JWT address.
- zod validation at every route boundary. Status ∈ `Saved|Applied|Interviewing|Offer|Rejected`. Dates are epoch-millis integers.
- Cross-user access returns **404** (does not leak existence); unauthenticated returns 401; invalid input returns 400 with zod error detail.
- Commits: conventional (`feat:`, `test:`, `chore:`, `docs:`), each ending with a trailer line `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` (use a second `-m`). Commit to `master`; push at the end of each task (`git push origin master`).
- Tooling quirk: a GateGuard hook blocks the first Bash command and every new-file Write until you state facts (for a Bash command: the request + what the command does; for a Write: the file's callers, that no existing file serves it, data shape if any, and the user's instruction quoted verbatim). State them briefly, then retry the same operation.
- Run commands from `backend/` unless stated. `npm install` can be slow — wait for it.

### Route table (verbatim from spec)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/nonce` | Issue SIWE nonce |
| POST | `/login` | Verify SIWE, set session |
| POST | `/logout` | Clear session |
| GET | `/api/applications` | List the caller's applications |
| POST | `/api/applications` | Create |
| PATCH | `/api/applications/:id` | Update (owner-scoped) |
| DELETE | `/api/applications/:id` | Delete (owner-scoped) |
| GET | `/api/reminders` | Due/overdue follow-ups for the caller |
| POST | `/api/applications/:id/reminder/dismiss` | Dismiss a reminder |

### Schema (verbatim from spec)

```sql
CREATE TABLE users (
  address     TEXT PRIMARY KEY,          -- lowercased checksum-normalized wallet
  email       TEXT,                      -- optional, reserved for future use
  created_at  INTEGER NOT NULL
);

CREATE TABLE applications (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_address       TEXT NOT NULL REFERENCES users(address),
  company            TEXT NOT NULL,
  role               TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'Saved',   -- Saved|Applied|Interviewing|Offer|Rejected
  applied_date       INTEGER,
  follow_up_date     INTEGER,
  reminder_dismissed INTEGER NOT NULL DEFAULT 0,
  notes              TEXT,
  portfolio_cid      TEXT,
  portfolio_hash     TEXT,                            -- 0x-prefixed keccak256
  tx_hash            TEXT,                            -- Sepolia tx that anchored the proof
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
```

### Reminder logic (verbatim from spec)

`GET /api/reminders` returns applications where `follow_up_date IS NOT NULL AND follow_up_date <= now AND reminder_dismissed = 0`, split into `due` (today) and `overdue` (past). Computed on read — no background worker.

### API JSON conventions (decided here)

- Request/response fields use the DB column names (snake_case). Response application objects are the row with `reminder_dismissed` as a boolean.
- Auth error responses: `{ "error": "<message>" }`. Validation errors: `400 { "error": "Invalid request", "details": [{ "path": "company", "message": "..." }] }`.
- "Today" for `due` vs `overdue` = the current **UTC** day: `due` is `startOfUtcDay(now) <= follow_up_date <= now`; `overdue` is `follow_up_date < startOfUtcDay(now)`.
- Changing `follow_up_date` via PATCH resets `reminder_dismissed` to 0.

## File Structure

```
backend/
├── package.json  tsconfig.json  vitest.config.ts  .gitignore  README.md
├── src/
│   ├── config.ts        loadConfig(env) → Config (safe dev defaults)
│   ├── db.ts            openDb(path) → Db, applies schema
│   ├── validation.ts    zod schemas + validateBody middleware
│   ├── nonces.ts        NonceStore (in-memory, TTL, single-use)
│   ├── session.ts       signSession / verifySession (JWT)
│   ├── auth.ts          authRouter (/nonce /login /logout), requireAuth, callerAddress
│   ├── applications.ts  applicationsRouter (CRUD, owner-scoped)
│   ├── reminders.ts     startOfUtcDay, classifyReminders, remindersRouter
│   ├── app.ts           createApp({ db, config, now })
│   └── server.ts        entrypoint (dotenv, listen)
└── test/
    ├── helpers.ts       makeTestApp, signSiwe, loginAgent
    ├── db.test.ts  config.test.ts  validation.test.ts
    ├── auth.test.ts  applications.test.ts  reminders.test.ts
```

---

### Task 1: Scaffold, config, and database schema

**Files:**
- Create: `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`, `backend/.gitignore`, `backend/src/config.ts`, `backend/src/db.ts`
- Test: `backend/test/config.test.ts`, `backend/test/db.test.ts`

**Interfaces:**
- Produces:
  - `type Config = { port: number; jwtSecret: string; dbPath: string; siweDomain: string; corsOrigin: string; isProduction: boolean; sessionTtlSeconds: number; nonceTtlMs: number }`
  - `loadConfig(env?: NodeJS.ProcessEnv): Config`
  - `type Db = Database.Database` (better-sqlite3); `openDb(path: string): Db`

- [ ] **Step 1: Create package files**

`backend/package.json`:

```json
{
  "name": "job-tracker-backend",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "start": "tsx src/server.ts",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "better-sqlite3": "^11.5.0",
    "cookie-parser": "^1.4.7",
    "cors": "^2.8.5",
    "dotenv": "^16.4.0",
    "ethers": "^6.13.0",
    "express": "^4.21.0",
    "jsonwebtoken": "^9.0.2",
    "siwe": "^3.0.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.11",
    "@types/cookie-parser": "^1.4.7",
    "@types/cors": "^2.8.17",
    "@types/express": "^4.17.21",
    "@types/jsonwebtoken": "^9.0.7",
    "@types/node": "^22.0.0",
    "@types/supertest": "^6.0.2",
    "supertest": "^7.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.4.0",
    "vitest": "^2.1.0"
  }
}
```

`backend/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2022",
    "module": "esnext",
    "moduleResolution": "bundler",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["src", "test", "vitest.config.ts"]
}
```

`backend/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
})
```

`backend/.gitignore`:

```
node_modules/
.env
.env.*
data/
*.db
*.db-wal
*.db-shm
dist/
coverage/
```

- [ ] **Step 2: Install**

Run: `cd backend && npm install`
Expected: completes; `node_modules/better-sqlite3` present. Then verify the native binding loads: `node -e "const D=require('better-sqlite3');new D(':memory:').exec('select 1');console.log('ok')"` → `ok`. If the native binary fails to install, STOP and report (do not swap libraries).

- [ ] **Step 3: Write the failing tests**

`backend/test/config.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { loadConfig } from '../src/config'

describe('loadConfig', () => {
  it('uses safe dev defaults', () => {
    const c = loadConfig({})
    expect(c.port).toBe(3001)
    expect(c.jwtSecret.length).toBeGreaterThan(10)
    expect(c.dbPath).toBe('./data/tracker.db')
    expect(c.siweDomain).toBe('localhost:5173')
    expect(c.corsOrigin).toBe('http://localhost:5173')
    expect(c.isProduction).toBe(false)
    expect(c.sessionTtlSeconds).toBe(86400)
    expect(c.nonceTtlMs).toBe(300000)
  })

  it('reads overrides from env', () => {
    const c = loadConfig({
      PORT: '4000',
      JWT_SECRET: 's3cret',
      DB_PATH: ':memory:',
      SIWE_DOMAIN: 'app.example.com',
      CORS_ORIGIN: 'https://app.example.com',
    })
    expect(c).toMatchObject({
      port: 4000,
      jwtSecret: 's3cret',
      dbPath: ':memory:',
      siweDomain: 'app.example.com',
      corsOrigin: 'https://app.example.com',
    })
  })

  it('requires JWT_SECRET in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/)
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x' }).isProduction).toBe(true)
  })
})
```

`backend/test/db.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { openDb } from '../src/db'

describe('openDb', () => {
  it('creates users and applications tables', () => {
    const db = openDb(':memory:')
    const names = (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all() as { name: string }[]
    ).map((r) => r.name)
    expect(names).toEqual(['applications', 'users'])
  })

  it('enforces the user_address foreign key', () => {
    const db = openDb(':memory:')
    expect(() =>
      db
        .prepare("INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)")
        .run(),
    ).toThrow(/FOREIGN KEY/)
  })

  it("defaults status to 'Saved' and reminder_dismissed to 0", () => {
    const db = openDb(':memory:')
    db.prepare("INSERT INTO users (address, created_at) VALUES ('0xabc', 1)").run()
    db.prepare("INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)").run()
    const row = db.prepare('SELECT status, reminder_dismissed FROM applications').get() as {
      status: string
      reminder_dismissed: number
    }
    expect(row).toEqual({ status: 'Saved', reminder_dismissed: 0 })
  })
})
```

- [ ] **Step 4: Run to verify failure**

Run: `npx vitest run`
Expected: FAIL — cannot resolve `../src/config` / `../src/db`.

- [ ] **Step 5: Implement**

`backend/src/config.ts`:

```ts
export interface Config {
  port: number
  jwtSecret: string
  dbPath: string
  siweDomain: string
  corsOrigin: string
  isProduction: boolean
  sessionTtlSeconds: number
  nonceTtlMs: number
}

const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me'

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const isProduction = env.NODE_ENV === 'production'
  const jwtSecret = env.JWT_SECRET ?? (isProduction ? undefined : DEV_JWT_SECRET)
  if (!jwtSecret) throw new Error('JWT_SECRET is required in production')
  return {
    port: Number(env.PORT ?? 3001),
    jwtSecret,
    dbPath: env.DB_PATH ?? './data/tracker.db',
    siweDomain: env.SIWE_DOMAIN ?? 'localhost:5173',
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    isProduction,
    sessionTtlSeconds: 60 * 60 * 24,
    nonceTtlMs: 5 * 60 * 1000,
  }
}
```

`backend/src/db.ts`:

```ts
import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type Db = Database.Database

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  address     TEXT PRIMARY KEY,
  email       TEXT,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_address       TEXT NOT NULL REFERENCES users(address),
  company            TEXT NOT NULL,
  role               TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'Saved',
  applied_date       INTEGER,
  follow_up_date     INTEGER,
  reminder_dismissed INTEGER NOT NULL DEFAULT 0,
  notes              TEXT,
  portfolio_cid      TEXT,
  portfolio_hash     TEXT,
  tx_hash            TEXT,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
`

export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(SCHEMA)
  return db
}
```

- [ ] **Step 6: Run tests + typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: 6 tests PASS; tsc clean.

- [ ] **Step 7: Commit and push** (commit `package-lock.json` too)

```bash
cd .. && git add backend && git commit -m "feat(backend): scaffold, config, and SQLite schema" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin master
```

---

### Task 2: zod validation schemas

**Files:**
- Create: `backend/src/validation.ts`
- Test: `backend/test/validation.test.ts`

**Interfaces:**
- Produces:
  - `STATUSES = ['Saved','Applied','Interviewing','Offer','Rejected'] as const`, `type Status`
  - `loginSchema` (`{ message: string; signature: string }`)
  - `createApplicationSchema` → `CreateApplicationInput` (`status` defaults `'Saved'`; other optional fields nullable-optional)
  - `updateApplicationSchema` → `UpdateApplicationInput` (all fields optional, at least one key required)
  - `idParamSchema` (`z.coerce.number().int().positive()`)
  - `validateBody<T>(schema): RequestHandler` — on failure responds `400 { error: 'Invalid request', details }`, on success replaces `req.body` with parsed data
  - `parseId(raw: string): number | null`

- [ ] **Step 1: Write the failing test**

`backend/test/validation.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  STATUSES,
  loginSchema,
  createApplicationSchema,
  updateApplicationSchema,
  parseId,
} from '../src/validation'

const HASH = '0x' + 'ab'.repeat(32)

describe('createApplicationSchema', () => {
  it('accepts minimal input and defaults status to Saved', () => {
    const r = createApplicationSchema.parse({ company: 'Acme', role: 'Engineer' })
    expect(r.status).toBe('Saved')
  })

  it('trims company/role', () => {
    const r = createApplicationSchema.parse({ company: '  Acme ', role: ' Eng ' })
    expect(r.company).toBe('Acme')
    expect(r.role).toBe('Eng')
  })

  it.each(STATUSES)('accepts status %s', (status) => {
    expect(createApplicationSchema.safeParse({ company: 'A', role: 'B', status }).success).toBe(true)
  })

  it('rejects an unknown status', () => {
    expect(createApplicationSchema.safeParse({ company: 'A', role: 'B', status: 'Ghosted' }).success).toBe(false)
  })

  it('rejects empty/whitespace company and missing role', () => {
    expect(createApplicationSchema.safeParse({ company: '   ', role: 'B' }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ company: 'A' }).success).toBe(false)
  })

  it('requires dates to be non-negative integers (epoch ms) or null', () => {
    const base = { company: 'A', role: 'B' }
    expect(createApplicationSchema.safeParse({ ...base, applied_date: 1700000000000 }).success).toBe(true)
    expect(createApplicationSchema.safeParse({ ...base, follow_up_date: null }).success).toBe(true)
    expect(createApplicationSchema.safeParse({ ...base, applied_date: '2026-01-01' }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ ...base, applied_date: 1.5 }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ ...base, applied_date: -1 }).success).toBe(false)
  })

  it('validates portfolio_hash / tx_hash as 0x + 64 hex', () => {
    const base = { company: 'A', role: 'B' }
    expect(createApplicationSchema.safeParse({ ...base, portfolio_hash: HASH, tx_hash: HASH }).success).toBe(true)
    expect(createApplicationSchema.safeParse({ ...base, portfolio_hash: '0x1234' }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ ...base, tx_hash: 'nothex' }).success).toBe(false)
  })

  it('rejects unknown keys (e.g. user_address)', () => {
    expect(createApplicationSchema.safeParse({ company: 'A', role: 'B', user_address: '0x1' }).success).toBe(false)
  })
})

describe('updateApplicationSchema', () => {
  it('accepts a partial update without applying the status default', () => {
    const r = updateApplicationSchema.parse({ notes: 'hi' })
    expect(r).toEqual({ notes: 'hi' })
  })

  it('rejects an empty object', () => {
    expect(updateApplicationSchema.safeParse({}).success).toBe(false)
  })

  it('rejects unknown keys and bad values', () => {
    expect(updateApplicationSchema.safeParse({ id: 5 }).success).toBe(false)
    expect(updateApplicationSchema.safeParse({ status: 'nope' }).success).toBe(false)
  })
})

describe('loginSchema', () => {
  it('requires message and 0x-hex signature', () => {
    expect(loginSchema.safeParse({ message: 'm', signature: '0xabcdef' }).success).toBe(true)
    expect(loginSchema.safeParse({ message: '', signature: '0xabcdef' }).success).toBe(false)
    expect(loginSchema.safeParse({ message: 'm', signature: 'zzz' }).success).toBe(false)
    expect(loginSchema.safeParse({ message: 'm' }).success).toBe(false)
  })
})

describe('parseId', () => {
  it('parses positive integers only', () => {
    expect(parseId('7')).toBe(7)
    expect(parseId('0')).toBeNull()
    expect(parseId('-3')).toBeNull()
    expect(parseId('1.5')).toBeNull()
    expect(parseId('abc')).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run test/validation.test.ts`
Expected: FAIL — cannot resolve `../src/validation`.

- [ ] **Step 3: Implement**

`backend/src/validation.ts`:

```ts
import { z } from 'zod'
import type { RequestHandler } from 'express'

export const STATUSES = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'] as const
export type Status = (typeof STATUSES)[number]

const epochMs = z.number().int().nonnegative()
const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'must be 0x-prefixed 32-byte hex')

const baseShape = {
  company: z.string().trim().min(1).max(200),
  role: z.string().trim().min(1).max(200),
  applied_date: epochMs.nullable().optional(),
  follow_up_date: epochMs.nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  portfolio_cid: z.string().min(1).max(200).nullable().optional(),
  portfolio_hash: hex32.nullable().optional(),
  tx_hash: hex32.nullable().optional(),
}

export const createApplicationSchema = z
  .object({ ...baseShape, status: z.enum(STATUSES).default('Saved') })
  .strict()
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>

export const updateApplicationSchema = z
  .object({ ...baseShape, status: z.enum(STATUSES) })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' })
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>

export const loginSchema = z
  .object({
    message: z.string().min(1).max(4000),
    signature: z.string().regex(/^0x[0-9a-fA-F]+$/).max(1000),
  })
  .strict()

export const idParamSchema = z.coerce.number().int().positive()

export function parseId(raw: string): number | null {
  const r = idParamSchema.safeParse(raw)
  return r.success ? r.data : null
}

export function validateBody<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      res.status(400).json({
        error: 'Invalid request',
        details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      })
      return
    }
    req.body = result.data
    next()
  }
}
```

- [ ] **Step 4: Run tests + typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all PASS; tsc clean. (If `.partial().strict()` typing complains, keep behavior identical and adjust types only.)

- [ ] **Step 5: Commit and push**

```bash
cd .. && git add backend && git commit -m "feat(backend): zod validation schemas" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin master
```

---

### Task 3: SIWE auth (nonce, login, logout, session middleware) + test helpers

**Files:**
- Create: `backend/src/nonces.ts`, `backend/src/session.ts`, `backend/src/auth.ts`, `backend/src/app.ts`, `backend/test/helpers.ts`
- Test: `backend/test/auth.test.ts`

**Interfaces:**
- Consumes: `Config`, `Db`, `loginSchema`, `validateBody`
- Produces:
  - `class NonceStore { constructor(ttlMs: number, now: () => number); issue(): string; consume(nonce: string): boolean }` (single-use, expiring, capped at 10 000 entries)
  - `SESSION_COOKIE = 'session'`; `signSession(address: string, config: Config): string`; `verifySession(token: string, config: Config): string | null` (returns lowercased address)
  - `authRouter(deps: { db: Db; config: Config; nonces: NonceStore; now: () => number }): Router` — `GET /nonce` → `{ nonce }`; `POST /login` → `200 { address }` + httpOnly cookie (lowercased address), `401 { error }` on any SIWE/nonce failure; `POST /logout` → `204`, clears cookie
  - `requireAuth(db: Db, config: Config): RequestHandler` — 401 `{ error: 'Not authenticated' }` if cookie missing/invalid/expired or user row missing; sets `res.locals.address` (lowercased)
  - `callerAddress(res: Response): string`
  - `createApp(deps: { db: Db; config: Config; now?: () => number }): Express` (this task wires auth only + `/api` guard + 404 + error handler; later tasks add routers)
  - Test helpers: `TEST_DOMAIN`, `makeTestApp(): { app, db, config, setNow(ms): void }`, `signSiwe(wallet, nonce, overrides?)`, `loginAgent(app, wallet)` → supertest agent already logged in

- [ ] **Step 1: Write helpers and the failing tests**

`backend/test/helpers.ts`:

```ts
import request from 'supertest'
import { expect } from 'vitest'
import { Wallet } from 'ethers'
import { SiweMessage } from 'siwe'
import type { Express } from 'express'
import { loadConfig } from '../src/config'
import { openDb } from '../src/db'
import { createApp } from '../src/app'

export const TEST_DOMAIN = 'localhost:5173'

export function makeTestApp() {
  const config = loadConfig({ JWT_SECRET: 'test-secret', SIWE_DOMAIN: TEST_DOMAIN, DB_PATH: ':memory:' })
  const db = openDb(':memory:')
  let current = Date.now()
  const app = createApp({ db, config, now: () => current })
  return { app, db, config, setNow: (ms: number) => void (current = ms) }
}

export async function signSiwe(wallet: Wallet, nonce: string, overrides: { domain?: string } = {}) {
  const msg = new SiweMessage({
    domain: overrides.domain ?? TEST_DOMAIN,
    address: wallet.address,
    statement: 'Sign in to Job Tracker',
    uri: `http://${TEST_DOMAIN}`,
    version: '1',
    chainId: 11155111,
    nonce,
  })
  const message = msg.prepareMessage()
  return { message, signature: await wallet.signMessage(message) }
}

export async function loginAgent(app: Express, wallet: Wallet) {
  const agent = request.agent(app)
  const { body } = await agent.get('/nonce')
  const { message, signature } = await signSiwe(wallet, body.nonce)
  const res = await agent.post('/login').send({ message, signature })
  expect(res.status).toBe(200)
  return agent
}
```

`backend/test/auth.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import request from 'supertest'
import express, { type Express } from 'express'
import cookieParser from 'cookie-parser'
import { Wallet } from 'ethers'
import { makeTestApp, signSiwe } from './helpers'
import { requireAuth, callerAddress } from '../src/auth'

async function freshNonce(app: Express) {
  const res = await request(app).get('/nonce')
  return res.body.nonce as string
}

describe('GET /nonce', () => {
  it('returns a fresh alphanumeric nonce each call', async () => {
    const { app } = makeTestApp()
    const a = await freshNonce(app)
    const b = await freshNonce(app)
    expect(a).toMatch(/^[a-zA-Z0-9]{8,}$/)
    expect(a).not.toBe(b)
  })
})

describe('POST /login', () => {
  it('logs in with a valid SIWE signature, sets an httpOnly cookie, creates the user', async () => {
    const { app, db } = makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message, signature } = await signSiwe(wallet, nonce)

    const res = await request(app).post('/login').send({ message, signature })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ address: wallet.address.toLowerCase() })
    const cookie = (res.headers['set-cookie'] as unknown as string[]).join(';')
    expect(cookie).toMatch(/session=/)
    expect(cookie).toMatch(/HttpOnly/i)
    const user = db.prepare('SELECT address FROM users WHERE address = ?').get(wallet.address.toLowerCase())
    expect(user).toBeTruthy()
  })

  it('logging in twice does not duplicate the user', async () => {
    const { app, db } = makeTestApp()
    const wallet = Wallet.createRandom()
    for (let i = 0; i < 2; i++) {
      const nonce = await freshNonce(app)
      const { message, signature } = await signSiwe(wallet, nonce)
      expect((await request(app).post('/login').send({ message, signature })).status).toBe(200)
    }
    expect((db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n).toBe(1)
  })

  it('rejects a signature made by a different wallet', async () => {
    const { app } = makeTestApp()
    const claimed = Wallet.createRandom()
    const attacker = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message } = await signSiwe(claimed, nonce)
    const signature = await attacker.signMessage(message)
    const res = await request(app).post('/login').send({ message, signature })
    expect(res.status).toBe(401)
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('rejects a nonce the server never issued', async () => {
    const { app } = makeTestApp()
    const wallet = Wallet.createRandom()
    const { message, signature } = await signSiwe(wallet, 'neverissued12345')
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('rejects replay of an already-used nonce', async () => {
    const { app } = makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message, signature } = await signSiwe(wallet, nonce)
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(200)
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('rejects an expired nonce', async () => {
    const { app, setNow } = makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    setNow(Date.now() + 10 * 60 * 1000)
    const { message, signature } = await signSiwe(wallet, nonce)
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('rejects a message for the wrong domain', async () => {
    const { app } = makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message, signature } = await signSiwe(wallet, nonce, { domain: 'evil.example.com' })
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('rejects an unparseable SIWE message with 401 and a malformed body with 400', async () => {
    const { app } = makeTestApp()
    expect((await request(app).post('/login').send({ message: 'garbage', signature: '0xabcdef' })).status).toBe(401)
    expect((await request(app).post('/login').send({ message: 'x' })).status).toBe(400)
    expect((await request(app).post('/login').send({})).status).toBe(400)
  })
})

describe('POST /logout', () => {
  it('clears the session cookie', async () => {
    const { app } = makeTestApp()
    const res = await request(app).post('/logout')
    expect(res.status).toBe(204)
    expect((res.headers['set-cookie'] as unknown as string[]).join(';')).toMatch(/session=;/)
  })
})

describe('requireAuth', () => {
  async function setup() {
    const t = makeTestApp()
    const mini = express()
    mini.use(cookieParser())
    mini.get('/whoami', requireAuth(t.db, t.config), (_req, res) => {
      res.json({ address: callerAddress(res) })
    })
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(t.app)
    const { message, signature } = await signSiwe(wallet, nonce)
    const login = await request(t.app).post('/login').send({ message, signature })
    return { ...t, mini, wallet, cookie: login.headers['set-cookie'] as unknown as string[] }
  }

  it('401 without a cookie', async () => {
    const { mini } = await setup()
    expect((await request(mini).get('/whoami')).status).toBe(401)
  })

  it('exposes the lowercased JWT address with a valid cookie', async () => {
    const { mini, wallet, cookie } = await setup()
    const res = await request(mini).get('/whoami').set('Cookie', cookie)
    expect(res.status).toBe(200)
    expect(res.body.address).toBe(wallet.address.toLowerCase())
  })

  it('401 for a tampered cookie', async () => {
    const { mini } = await setup()
    const res = await request(mini).get('/whoami').set('Cookie', 'session=abc.def.ghi')
    expect(res.status).toBe(401)
  })

  it('401 if the user row no longer exists', async () => {
    const { mini, db, cookie } = await setup()
    db.prepare('DELETE FROM users').run()
    expect((await request(mini).get('/whoami').set('Cookie', cookie)).status).toBe(401)
  })
})

describe('/api guard on the real app', () => {
  it('returns 401 for unauthenticated /api requests', async () => {
    const { app } = makeTestApp()
    expect((await request(app).get('/api/applications')).status).toBe(401)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run test/auth.test.ts`
Expected: FAIL — cannot resolve `../src/app` / `../src/auth`.

- [ ] **Step 3: Implement nonce store and session**

`backend/src/nonces.ts`:

```ts
import { generateNonce } from 'siwe'

const MAX_NONCES = 10_000

export class NonceStore {
  private readonly expiries = new Map<string, number>()

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number,
  ) {}

  issue(): string {
    this.prune()
    if (this.expiries.size >= MAX_NONCES) {
      const oldest = this.expiries.keys().next().value
      if (oldest !== undefined) this.expiries.delete(oldest)
    }
    const nonce = generateNonce()
    this.expiries.set(nonce, this.now() + this.ttlMs)
    return nonce
  }

  /** Single-use: true only if the nonce was issued, unexpired, and not yet consumed. */
  consume(nonce: string): boolean {
    const expiry = this.expiries.get(nonce)
    if (expiry === undefined) return false
    this.expiries.delete(nonce)
    return expiry >= this.now()
  }

  private prune(): void {
    const t = this.now()
    for (const [nonce, expiry] of this.expiries) {
      if (expiry < t) this.expiries.delete(nonce)
    }
  }
}
```

`backend/src/session.ts`:

```ts
import jwt from 'jsonwebtoken'
import type { Config } from './config'

export const SESSION_COOKIE = 'session'

export function signSession(address: string, config: Config): string {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: address.toLowerCase(),
    expiresIn: config.sessionTtlSeconds,
  })
}

export function verifySession(token: string, config: Config): string | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
    if (typeof payload === 'string' || typeof payload.sub !== 'string') return null
    return payload.sub.toLowerCase()
  } catch {
    return null
  }
}
```

- [ ] **Step 4: Implement auth router and middleware**

`backend/src/auth.ts`:

```ts
import { Router, type RequestHandler, type Response, type CookieOptions } from 'express'
import { SiweMessage } from 'siwe'
import type { Config } from './config'
import type { Db } from './db'
import type { NonceStore } from './nonces'
import { SESSION_COOKIE, signSession, verifySession } from './session'
import { loginSchema, validateBody } from './validation'

function cookieOptions(config: Config): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: config.isProduction, path: '/' }
}

export function callerAddress(res: Response): string {
  return res.locals.address as string
}

export function requireAuth(db: Db, config: Config): RequestHandler {
  return (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE]
    const address = typeof token === 'string' ? verifySession(token, config) : null
    const exists = address ? db.prepare('SELECT 1 FROM users WHERE address = ?').get(address) : undefined
    if (!address || !exists) {
      res.status(401).json({ error: 'Not authenticated' })
      return
    }
    res.locals.address = address
    next()
  }
}

interface AuthDeps {
  db: Db
  config: Config
  nonces: NonceStore
  now: () => number
}

export function authRouter({ db, config, nonces, now }: AuthDeps): Router {
  const router = Router()

  router.get('/nonce', (_req, res) => {
    res.json({ nonce: nonces.issue() })
  })

  router.post('/login', validateBody(loginSchema), async (req, res) => {
    const { message, signature } = req.body as { message: string; signature: string }

    let siwe: SiweMessage
    try {
      siwe = new SiweMessage(message)
    } catch {
      res.status(401).json({ error: 'Invalid SIWE message' })
      return
    }

    if (!nonces.consume(siwe.nonce)) {
      res.status(401).json({ error: 'Invalid or expired nonce' })
      return
    }

    try {
      const result = await siwe.verify(
        { signature, domain: config.siweDomain, nonce: siwe.nonce },
        { suppressExceptions: true },
      )
      if (!result.success) {
        res.status(401).json({ error: 'Signature verification failed' })
        return
      }
    } catch {
      res.status(401).json({ error: 'Signature verification failed' })
      return
    }

    const address = siwe.address.toLowerCase()
    db.prepare('INSERT OR IGNORE INTO users (address, created_at) VALUES (?, ?)').run(address, now())
    res
      .cookie(SESSION_COOKIE, signSession(address, config), {
        ...cookieOptions(config),
        maxAge: config.sessionTtlSeconds * 1000,
      })
      .json({ address })
  })

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions(config)).status(204).end()
  })

  return router
}
```

(If the installed `siwe` major has a different `verify` signature — e.g. it only rejects instead of supporting `suppressExceptions` — keep the observable behavior: any failure → 401, success → proceed.)

- [ ] **Step 5: Implement the app factory**

`backend/src/app.ts`:

```ts
import express, { type ErrorRequestHandler, type Express } from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import type { Config } from './config'
import type { Db } from './db'
import { NonceStore } from './nonces'
import { authRouter, requireAuth } from './auth'

export interface AppDeps {
  db: Db
  config: Config
  now?: () => number
}

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500
  if (status === 500) console.error(err)
  res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Bad request' })
}

export function createApp({ db, config, now = Date.now }: AppDeps): Express {
  const app = express()
  app.disable('x-powered-by')
  app.use(cors({ origin: config.corsOrigin, credentials: true }))
  app.use(express.json({ limit: '100kb' }))
  app.use(cookieParser())

  const nonces = new NonceStore(config.nonceTtlMs, now)
  app.use(authRouter({ db, config, nonces, now }))

  app.use('/api', requireAuth(db, config))
  // Task 4 mounts /api/applications; Task 5 mounts the reminders router.

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })
  app.use(errorHandler)
  return app
}
```

- [ ] **Step 6: Run tests + typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all PASS (Tasks 1–3); tsc clean.

- [ ] **Step 7: Commit and push**

```bash
cd .. && git add backend && git commit -m "feat(backend): SIWE auth with JWT cookie session" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin master
```

---

### Task 4: Applications CRUD (owner-scoped)

**Files:**
- Create: `backend/src/applications.ts`
- Modify: `backend/src/app.ts` (mount router)
- Test: `backend/test/applications.test.ts`

**Interfaces:**
- Consumes: `Db`, `callerAddress`, `createApplicationSchema`, `updateApplicationSchema`, `validateBody`, `parseId`; test helpers `makeTestApp`, `loginAgent`
- Produces:
  - `interface ApplicationRow` (raw row; `reminder_dismissed: number`) and `type Application` (same, `reminder_dismissed: boolean`); `toApplication(row: ApplicationRow): Application` — exported for the reminders module
  - `applicationsRouter(deps: { db: Db; now: () => number }): Router` mounted at `/api/applications`: `GET /` → `Application[]` (newest first); `POST /` → `201 Application`; `PATCH /:id` → `200 Application` (404 if not owner's; resets `reminder_dismissed` when `follow_up_date` present in body); `DELETE /:id` → `204` (404 if not owner's)

- [ ] **Step 1: Write the failing tests**

`backend/test/applications.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { Wallet } from 'ethers'
import { makeTestApp, loginAgent } from './helpers'

const sample = { company: 'Acme', role: 'Engineer' }
const HASH = '0x' + 'cd'.repeat(32)

async function setup() {
  const t = makeTestApp()
  const alice = Wallet.createRandom()
  const bob = Wallet.createRandom()
  return {
    ...t,
    alice,
    bob,
    a: await loginAgent(t.app, alice),
    b: await loginAgent(t.app, bob),
  }
}

describe('authentication', () => {
  it('rejects every applications route without a session', async () => {
    const { app } = makeTestApp()
    expect((await request(app).get('/api/applications')).status).toBe(401)
    expect((await request(app).post('/api/applications').send(sample)).status).toBe(401)
    expect((await request(app).patch('/api/applications/1').send({ notes: 'x' })).status).toBe(401)
    expect((await request(app).delete('/api/applications/1')).status).toBe(401)
  })
})

describe('POST /api/applications', () => {
  it('creates an application owned by the JWT address with defaults', async () => {
    const { a, alice, setNow } = await setup()
    setNow(1_800_000_000_000)
    const res = await a.post('/api/applications').send(sample)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      company: 'Acme',
      role: 'Engineer',
      status: 'Saved',
      user_address: alice.address.toLowerCase(),
      reminder_dismissed: false,
      applied_date: null,
      follow_up_date: null,
      created_at: 1_800_000_000_000,
      updated_at: 1_800_000_000_000,
    })
    expect(typeof res.body.id).toBe('number')
  })

  it('refuses a client-supplied user_address (400)', async () => {
    const { a, bob } = await setup()
    const res = await a.post('/api/applications').send({ ...sample, user_address: bob.address })
    expect(res.status).toBe(400)
  })

  it.each([
    ['invalid status', { ...sample, status: 'Ghosted' }],
    ['empty company', { company: '', role: 'x' }],
    ['missing role', { company: 'x' }],
    ['string date', { ...sample, applied_date: '2026-01-01' }],
    ['bad hash', { ...sample, portfolio_hash: '0x12' }],
  ])('400 with zod details for %s', async (_name, body) => {
    const { a } = await setup()
    const res = await a.post('/api/applications').send(body)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Invalid request')
    expect(Array.isArray(res.body.details)).toBe(true)
  })
})

describe('GET /api/applications', () => {
  it('lists only the caller’s applications', async () => {
    const { a, b } = await setup()
    await a.post('/api/applications').send({ company: 'A1', role: 'r' })
    await a.post('/api/applications').send({ company: 'A2', role: 'r' })
    await b.post('/api/applications').send({ company: 'B1', role: 'r' })

    const mine = await a.get('/api/applications')
    expect(mine.status).toBe(200)
    expect(mine.body.map((x: { company: string }) => x.company).sort()).toEqual(['A1', 'A2'])
    const theirs = await b.get('/api/applications')
    expect(theirs.body.map((x: { company: string }) => x.company)).toEqual(['B1'])
  })
})

describe('PATCH /api/applications/:id', () => {
  it('updates own application and bumps updated_at', async () => {
    const { a, setNow } = await setup()
    setNow(1_800_000_000_000)
    const created = (await a.post('/api/applications').send(sample)).body
    setNow(1_800_000_005_000)
    const res = await a.patch(`/api/applications/${created.id}`).send({ status: 'Applied', notes: 'sent cv' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      status: 'Applied',
      notes: 'sent cv',
      updated_at: 1_800_000_005_000,
      created_at: 1_800_000_000_000,
    })
  })

  it('stores portfolio proof metadata', async () => {
    const { a } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    const res = await a
      .patch(`/api/applications/${created.id}`)
      .send({ portfolio_cid: 'bafyTEST', portfolio_hash: HASH, tx_hash: HASH })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ portfolio_cid: 'bafyTEST', portfolio_hash: HASH, tx_hash: HASH })
  })

  it('404s (and changes nothing) when patching another user’s application', async () => {
    const { a, b } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    const res = await b.patch(`/api/applications/${created.id}`).send({ company: 'Hacked' })
    expect(res.status).toBe(404)
    const still = (await a.get('/api/applications')).body[0]
    expect(still.company).toBe('Acme')
  })

  it('404 for a nonexistent id; 400 for a bad id, empty body, unknown key, bad status', async () => {
    const { a } = await setup()
    expect((await a.patch('/api/applications/9999').send({ notes: 'x' })).status).toBe(404)
    expect((await a.patch('/api/applications/abc').send({ notes: 'x' })).status).toBe(400)
    const created = (await a.post('/api/applications').send(sample)).body
    expect((await a.patch(`/api/applications/${created.id}`).send({})).status).toBe(400)
    expect((await a.patch(`/api/applications/${created.id}`).send({ user_address: '0x1' })).status).toBe(400)
    expect((await a.patch(`/api/applications/${created.id}`).send({ status: 'nope' })).status).toBe(400)
  })
})

describe('DELETE /api/applications/:id', () => {
  it('deletes own application', async () => {
    const { a } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    expect((await a.delete(`/api/applications/${created.id}`)).status).toBe(204)
    expect((await a.get('/api/applications')).body).toEqual([])
  })

  it('404s (and deletes nothing) for another user’s application', async () => {
    const { a, b } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    expect((await b.delete(`/api/applications/${created.id}`)).status).toBe(404)
    expect((await a.get('/api/applications')).body).toHaveLength(1)
  })

  it('400 for a non-numeric id', async () => {
    const { a } = await setup()
    expect((await a.delete('/api/applications/abc')).status).toBe(400)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run test/applications.test.ts`
Expected: FAIL — authenticated routes return 404 (no router mounted yet).

- [ ] **Step 3: Implement the router**

`backend/src/applications.ts`:

```ts
import { Router } from 'express'
import type { Db } from './db'
import { callerAddress } from './auth'
import {
  createApplicationSchema,
  updateApplicationSchema,
  validateBody,
  parseId,
  type CreateApplicationInput,
  type UpdateApplicationInput,
  type Status,
} from './validation'

export interface ApplicationRow {
  id: number
  user_address: string
  company: string
  role: string
  status: Status
  applied_date: number | null
  follow_up_date: number | null
  reminder_dismissed: number
  notes: string | null
  portfolio_cid: string | null
  portfolio_hash: string | null
  tx_hash: string | null
  created_at: number
  updated_at: number
}

export type Application = Omit<ApplicationRow, 'reminder_dismissed'> & { reminder_dismissed: boolean }

export function toApplication(row: ApplicationRow): Application {
  return { ...row, reminder_dismissed: row.reminder_dismissed === 1 }
}

// Column whitelist for the dynamic UPDATE — column names never come from user input.
const UPDATABLE = [
  'company',
  'role',
  'status',
  'applied_date',
  'follow_up_date',
  'notes',
  'portfolio_cid',
  'portfolio_hash',
  'tx_hash',
] as const

interface Deps {
  db: Db
  now: () => number
}

const badId = { error: 'Invalid request', details: [{ path: 'id', message: 'Invalid id' }] }

export function applicationsRouter({ db, now }: Deps): Router {
  const router = Router()

  const findOwned = (id: number, address: string) =>
    db.prepare('SELECT * FROM applications WHERE id = ? AND user_address = ?').get(id, address) as
      | ApplicationRow
      | undefined

  router.get('/', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM applications WHERE user_address = ? ORDER BY created_at DESC, id DESC')
      .all(callerAddress(res)) as ApplicationRow[]
    res.json(rows.map(toApplication))
  })

  router.post('/', validateBody(createApplicationSchema), (req, res) => {
    const input = req.body as CreateApplicationInput
    const t = now()
    const info = db
      .prepare(
        `INSERT INTO applications
           (user_address, company, role, status, applied_date, follow_up_date, notes,
            portfolio_cid, portfolio_hash, tx_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        callerAddress(res),
        input.company,
        input.role,
        input.status,
        input.applied_date ?? null,
        input.follow_up_date ?? null,
        input.notes ?? null,
        input.portfolio_cid ?? null,
        input.portfolio_hash ?? null,
        input.tx_hash ?? null,
        t,
        t,
      )
    const row = findOwned(Number(info.lastInsertRowid), callerAddress(res))!
    res.status(201).json(toApplication(row))
  })

  router.patch('/:id', (req, res, next) => {
    // Validate the id first so a bad id is 400 regardless of body.
    if (parseId(req.params.id) === null) {
      res.status(400).json(badId)
      return
    }
    next()
  }, validateBody(updateApplicationSchema), (req, res) => {
    const id = parseId(req.params.id)!
    const input = req.body as UpdateApplicationInput
    const columns = UPDATABLE.filter((c) => input[c] !== undefined)
    const sets = columns.map((c) => `${c} = ?`)
    const values: unknown[] = columns.map((c) => input[c])
    if (input.follow_up_date !== undefined) sets.push('reminder_dismissed = 0')
    sets.push('updated_at = ?')
    values.push(now(), id, callerAddress(res))

    const info = db
      .prepare(`UPDATE applications SET ${sets.join(', ')} WHERE id = ? AND user_address = ?`)
      .run(...values)
    if (info.changes === 0) {
      res.status(404).json({ error: 'Application not found' })
      return
    }
    res.json(toApplication(findOwned(id, callerAddress(res))!))
  })

  router.delete('/:id', (req, res) => {
    const id = parseId(req.params.id)
    if (id === null) {
      res.status(400).json(badId)
      return
    }
    const info = db.prepare('DELETE FROM applications WHERE id = ? AND user_address = ?').run(id, callerAddress(res))
    if (info.changes === 0) {
      res.status(404).json({ error: 'Application not found' })
      return
    }
    res.status(204).end()
  })

  return router
}
```

- [ ] **Step 4: Mount the router**

Edit `backend/src/app.ts`: add `import { applicationsRouter } from './applications'` and replace the comment line `// Task 4 mounts ...` with:

```ts
  app.use('/api/applications', applicationsRouter({ db, now }))
  // Task 5 mounts the reminders router here.
```

- [ ] **Step 5: Run tests + typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all PASS; tsc clean.

- [ ] **Step 6: Commit and push**

```bash
cd .. && git add backend && git commit -m "feat(backend): owner-scoped applications CRUD" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin master
```

---

### Task 5: Reminders (computed on read) + dismiss

**Files:**
- Create: `backend/src/reminders.ts`
- Modify: `backend/src/app.ts` (mount router)
- Test: `backend/test/reminders.test.ts`

**Interfaces:**
- Consumes: `Db`, `callerAddress`, `parseId`, `toApplication`, `ApplicationRow`, `Application`
- Produces:
  - `startOfUtcDay(ms: number): number`
  - `classifyReminders(rows: ApplicationRow[], now: number): { due: Application[]; overdue: Application[] }` (pure; `due`: `startOfUtcDay(now) <= follow_up_date`; `overdue`: `follow_up_date < startOfUtcDay(now)`; each sorted by `follow_up_date` ascending)
  - `remindersRouter(deps: { db: Db; now: () => number }): Router` mounted at `/api`: `GET /reminders` → `{ due, overdue }`; `POST /applications/:id/reminder/dismiss` → `200 Application` (404 if not owner's, 400 on bad id)

- [ ] **Step 1: Write the failing tests**

`backend/test/reminders.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { Wallet } from 'ethers'
import { makeTestApp, loginAgent } from './helpers'
import { startOfUtcDay, classifyReminders } from '../src/reminders'
import { toApplication, type ApplicationRow } from '../src/applications'

const NOW = Date.UTC(2026, 10, 19, 15, 0, 0) // 2026-11-19 15:00 UTC
const DAY = 86_400_000
const HOUR = 3_600_000
const TODAY_START = Date.UTC(2026, 10, 19)

function row(id: number, follow_up_date: number | null): ApplicationRow {
  return {
    id,
    user_address: '0xabc',
    company: 'c',
    role: 'r',
    status: 'Applied',
    applied_date: null,
    follow_up_date,
    reminder_dismissed: 0,
    notes: null,
    portfolio_cid: null,
    portfolio_hash: null,
    tx_hash: null,
    created_at: 1,
    updated_at: 1,
  }
}

describe('startOfUtcDay', () => {
  it('floors to 00:00 UTC', () => {
    expect(startOfUtcDay(NOW)).toBe(TODAY_START)
    expect(startOfUtcDay(TODAY_START)).toBe(TODAY_START)
  })
})

describe('classifyReminders (pure)', () => {
  it('splits into due (today) and overdue (before today), sorted ascending', () => {
    const rows = [
      row(1, TODAY_START + 9 * HOUR), // today 09:00 -> due
      row(2, TODAY_START - 1), // 1ms before today -> overdue
      row(3, TODAY_START), // exactly start of today -> due
      row(4, TODAY_START - 3 * DAY), // overdue, earliest
    ]
    const { due, overdue } = classifyReminders(rows, NOW)
    expect(due.map((a) => a.id)).toEqual([3, 1])
    expect(overdue.map((a) => a.id)).toEqual([4, 2])
    expect(due[0]).toEqual(toApplication(rows[2]))
  })
})

async function setup() {
  const t = makeTestApp()
  t.setNow(NOW)
  const a = await loginAgent(t.app, Wallet.createRandom())
  const b = await loginAgent(t.app, Wallet.createRandom())
  return { ...t, a, b }
}
type Agent = Awaited<ReturnType<typeof loginAgent>>

async function add(agent: Agent, company: string, follow_up_date?: number | null) {
  const res = await agent.post('/api/applications').send({ company, role: 'r', follow_up_date })
  expect(res.status).toBe(201)
  return res.body as { id: number }
}

describe('GET /api/reminders', () => {
  it('requires auth', async () => {
    const { app } = await setup()
    expect((await request(app).get('/api/reminders')).status).toBe(401)
  })

  it('returns due and overdue, excludes future, null, and dismissed', async () => {
    const { a } = await setup()
    await add(a, 'overdue', NOW - DAY)
    await add(a, 'due-today', TODAY_START + 9 * HOUR)
    await add(a, 'later-today', NOW + 3 * HOUR) // after now -> not yet
    await add(a, 'tomorrow', NOW + DAY)
    await add(a, 'no-date', null)
    const dismissed = await add(a, 'dismissed-overdue', NOW - 2 * DAY)
    expect((await a.post(`/api/applications/${dismissed.id}/reminder/dismiss`)).status).toBe(200)

    const res = await a.get('/api/reminders')
    expect(res.status).toBe(200)
    expect(res.body.overdue.map((x: { company: string }) => x.company)).toEqual(['overdue'])
    expect(res.body.due.map((x: { company: string }) => x.company)).toEqual(['due-today'])
  })

  it('only returns the caller’s reminders', async () => {
    const { a, b } = await setup()
    await add(a, 'alice-overdue', NOW - DAY)
    const res = await b.get('/api/reminders')
    expect(res.body).toEqual({ due: [], overdue: [] })
  })
})

describe('POST /api/applications/:id/reminder/dismiss', () => {
  async function withOverdue() {
    const s = await setup()
    const created = await add(s.a, 'x', NOW - DAY)
    return { ...s, created }
  }

  it('dismisses and returns the application with reminder_dismissed true', async () => {
    const { a, created } = await withOverdue()
    const res = await a.post(`/api/applications/${created.id}/reminder/dismiss`)
    expect(res.status).toBe(200)
    expect(res.body.reminder_dismissed).toBe(true)
    expect((await a.get('/api/reminders')).body).toEqual({ due: [], overdue: [] })
  })

  it('404s for another user’s application and leaves it undismissed', async () => {
    const { a, b, created } = await withOverdue()
    expect((await b.post(`/api/applications/${created.id}/reminder/dismiss`)).status).toBe(404)
    expect((await a.get('/api/reminders')).body.overdue).toHaveLength(1)
  })

  it('404 for a nonexistent id, 400 for a bad id', async () => {
    const { a } = await setup()
    expect((await a.post('/api/applications/9999/reminder/dismiss')).status).toBe(404)
    expect((await a.post('/api/applications/abc/reminder/dismiss')).status).toBe(400)
  })

  it('a new follow_up_date re-arms a dismissed reminder', async () => {
    const { a, created } = await withOverdue()
    await a.post(`/api/applications/${created.id}/reminder/dismiss`)
    const patched = await a.patch(`/api/applications/${created.id}`).send({ follow_up_date: NOW - 2 * DAY })
    expect(patched.body.reminder_dismissed).toBe(false)
    expect((await a.get('/api/reminders')).body.overdue).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run test/reminders.test.ts`
Expected: FAIL — cannot resolve `../src/reminders`.

- [ ] **Step 3: Implement**

`backend/src/reminders.ts`:

```ts
import { Router } from 'express'
import type { Db } from './db'
import { callerAddress } from './auth'
import { toApplication, type Application, type ApplicationRow } from './applications'
import { parseId } from './validation'

const DAY_MS = 86_400_000

export function startOfUtcDay(ms: number): number {
  return ms - (((ms % DAY_MS) + DAY_MS) % DAY_MS)
}

export function classifyReminders(
  rows: ApplicationRow[],
  now: number,
): { due: Application[]; overdue: Application[] } {
  const dayStart = startOfUtcDay(now)
  const sorted = [...rows].sort((x, y) => (x.follow_up_date ?? 0) - (y.follow_up_date ?? 0))
  const due: Application[] = []
  const overdue: Application[] = []
  for (const row of sorted) {
    if (row.follow_up_date === null) continue
    ;(row.follow_up_date >= dayStart ? due : overdue).push(toApplication(row))
  }
  return { due, overdue }
}

interface Deps {
  db: Db
  now: () => number
}

export function remindersRouter({ db, now }: Deps): Router {
  const router = Router()

  router.get('/reminders', (_req, res) => {
    const t = now()
    const rows = db
      .prepare(
        `SELECT * FROM applications
         WHERE user_address = ?
           AND follow_up_date IS NOT NULL
           AND follow_up_date <= ?
           AND reminder_dismissed = 0`,
      )
      .all(callerAddress(res), t) as ApplicationRow[]
    res.json(classifyReminders(rows, t))
  })

  router.post('/applications/:id/reminder/dismiss', (req, res) => {
    const id = parseId(req.params.id)
    if (id === null) {
      res.status(400).json({ error: 'Invalid request', details: [{ path: 'id', message: 'Invalid id' }] })
      return
    }
    const address = callerAddress(res)
    const info = db
      .prepare('UPDATE applications SET reminder_dismissed = 1, updated_at = ? WHERE id = ? AND user_address = ?')
      .run(now(), id, address)
    if (info.changes === 0) {
      res.status(404).json({ error: 'Application not found' })
      return
    }
    const row = db
      .prepare('SELECT * FROM applications WHERE id = ? AND user_address = ?')
      .get(id, address) as ApplicationRow
    res.json(toApplication(row))
  })

  return router
}
```

- [ ] **Step 4: Mount the router**

Edit `backend/src/app.ts`: add `import { remindersRouter } from './reminders'` and replace the comment line `// Task 5 mounts ...` with:

```ts
  app.use('/api', remindersRouter({ db, now }))
```

- [ ] **Step 5: Run tests + typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all PASS; tsc clean.

- [ ] **Step 6: Commit and push**

```bash
cd .. && git add backend && git commit -m "feat(backend): computed reminders and dismiss endpoint" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin master
```

---

### Task 6: Server entrypoint, README, and end-to-end smoke

**Files:**
- Create: `backend/src/server.ts`, `backend/README.md`
- Modify: `README.md` (root: mark backend as done)

**Interfaces:**
- Consumes: `loadConfig`, `openDb`, `createApp`
- Produces: runnable server (`npm start`) listening on `config.port`

- [ ] **Step 1: Implement the entrypoint**

`backend/src/server.ts`:

```ts
import 'dotenv/config'
import { loadConfig } from './config'
import { openDb } from './db'
import { createApp } from './app'

const config = loadConfig()
const db = openDb(config.dbPath)
const app = createApp({ db, config })

app.listen(config.port, () => {
  console.log(`job-tracker backend listening on http://localhost:${config.port}`)
})
```

- [ ] **Step 2: Write `backend/README.md`**

Must document: what it is; `npm install`, `npm test`, `npm run dev`, `npm start`; env vars table (`PORT` default 3001, `JWT_SECRET` (required when `NODE_ENV=production`; insecure dev default otherwise), `DB_PATH` default `./data/tracker.db`, `SIWE_DOMAIN` default `localhost:5173` (must equal the `domain` in the SIWE message the frontend builds, i.e. the frontend's `window.location.host`), `CORS_ORIGIN` default `http://localhost:5173`, `NODE_ENV`); how to create a local `.env` (user-created, git-ignored; no `.env.example` is committed); the route table; the JSON conventions section from this plan's Global Constraints; the SIWE login flow for the frontend (GET /nonce → build SIWE message with that nonce and `domain = SIWE_DOMAIN` → sign → POST /login `{message, signature}` → cookie; fetch with `credentials: 'include'`); and a "Not included (by design)" list: no rate limiting, no email/SMS, no on-chain access, in-memory nonces (single process only).

- [ ] **Step 3: Update root README**

In `README.md` change the backend line to `` `backend/`   — Express + SQLite API with SIWE auth (done) ``.

- [ ] **Step 4: Smoke test the real server**

Run in background: `cd backend && DB_PATH=./data/smoke.db npx tsx src/server.ts` (use `run_in_background`).
Then: `curl -s localhost:3001/nonce` → `{"nonce":"..."}`; `curl -s -i localhost:3001/api/applications` → `401`. Stop the server, delete `backend/data/`.

- [ ] **Step 5: Full verification**

Run: `npx vitest run && npx tsc --noEmit`
Expected: all tests PASS (record the count); tsc clean; `git status` shows no `.env` and no `data/`.

- [ ] **Step 6: Commit and push**

```bash
cd .. && git add backend README.md && git commit -m "feat(backend): server entrypoint and docs" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin master
```

---

## Self-Review (spec coverage)

- Express + SQLite via `better-sqlite3`, exact schema → Task 1.
- SIWE `GET /nonce`, `POST /login`, `POST /logout`, JWT httpOnly cookie, address from JWT only → Task 3 (+ scoping in Tasks 4–5).
- Applications CRUD, owner-scoped, cross-user 404 → Task 4.
- Reminders computed on read, due/overdue split, dismiss → Task 5.
- zod at every route boundary, status enum, epoch-ms dates, 400 with detail → Tasks 2, 3, 4.
- Tests (vitest + supertest): SIWE happy/failure (Task 3), ownership scoping (Task 4), reminder computation (Task 5), zod rejections (Tasks 2, 4).
- `.env`-free config with documented vars → Tasks 1, 6.
