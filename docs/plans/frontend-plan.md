# Job Tracker Web3 — Frontend Implementation Plan (plan 3 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the React + wagmi frontend (`frontend/`) that ties the deployed `PortfolioRegistry` contract and the Express/SQLite backend together: SIWE login, application dashboard/CRUD, portfolio hash-proof upload (IPFS + on-chain), verify, and reminder notifications.

**Architecture:** Vite + React + TS single-page app. Pure logic lives in `src/lib/*` (API client, hashing, IPFS, proof/verify orchestration, dates, reminder flags) with injected dependencies so it is unit-testable with mocks. Thin React components call those via hooks. wagmi/viem handle wallet + contract calls; TanStack Query handles server state. No router: a small `view` state switches screens.

**Tech Stack:** React 18, Vite, TypeScript, wagmi v2, viem v2, @rainbow-me/rainbowkit v2, @tanstack/react-query v5, vitest + @testing-library/react (+ jsdom per-file).

## Global Constraints

- Repo `C:\Users\Ezeking\Grok\job-tracker-web3`, branch `master`; new code only under `frontend/` (plus README tweaks). Do not modify `contracts/` or `backend/`.
- Chain: Sepolia only (chainId 11155111). Contract address/ABI come from `shared/deployment.json` (`address` `0x9AC8E1fbdEF0Ae11b8d377B79ec450770BC365e3`, `abi`). Functions: `storeProof(bytes32 hash, string cid)`, `verify(address user, bytes32 hash) -> (bool exists, uint256 timestamp)`.
- Backend (default `http://localhost:3001`, CORS origin `http://localhost:5173`, SIWE domain `localhost:5173`): `GET /nonce -> {nonce}`; `POST /login {message, signature} -> {address}` sets httpOnly cookie; `POST /logout -> 204`; `GET /api/applications -> Application[]`; `POST /api/applications -> 201 Application`; `PATCH /api/applications/:id`; `DELETE /api/applications/:id -> 204`; `GET /api/reminders -> {due: Application[], overdue: Application[]}`; `POST /api/applications/:id/reminder/dismiss -> Application`. Errors: `{error, details?}`; 401 = not authenticated. Every request uses `credentials: 'include'`.
- Application fields: `id, user_address, company, role, status('Saved'|'Applied'|'Interviewing'|'Offer'|'Rejected'), applied_date, follow_up_date (epoch-ms UTC or null), reminder_dismissed (boolean), notes, portfolio_cid, portfolio_hash (0x + 64 hex), tx_hash (0x + 64 hex), created_at, updated_at`. `PATCH` requires at least one field; setting `follow_up_date` resets the dismissal.
- Env via Vite: `VITE_API_BASE_URL` (default `http://localhost:3001`), `VITE_PINATA_JWT` (no default; upload fails with a clear message when empty), optional `VITE_SEPOLIA_RPC_URL`, optional `VITE_WALLETCONNECT_PROJECT_ID`. NEVER create or commit a `.env`; `.env` must be in `frontend/.gitignore`.
- Tx rule: never PATCH proof metadata until the tx receipt status is `success`. If IPFS upload fails, do not call the chain.
- Dev server on port 5173 with `strictPort: true` (must match backend CORS/SIWE domain).
- Every commit message ends with a blank line then `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- Environment: Windows, Git Bash. A GateGuard hook blocks the first Bash command and each new-file Write until you state one sentence of facts (the request, what the command/file does, that nothing existing serves it), then retry the same operation. `npm install` is slow: let it finish.
- Deviation from spec §7 (note in README): the SIWE message is built with `createSiweMessage` from `viem/siwe` instead of the `siwe` package (same EIP-4361 format; avoids the `ethers` peer dependency). The backend still verifies with `siwe`.

## File Structure

```
frontend/
  package.json  tsconfig.json  vite.config.ts  index.html  .gitignore  README.md
  src/
    main.tsx  App.tsx  index.css  vite-env.d.ts
    config.ts            env access
    wagmi.ts             wagmi/RainbowKit config
    contract.ts          registry address + ABI from shared/deployment.json
    lib/types.ts         Application, Status, Reminders, input types
    lib/api.ts           typed fetch client + ApiError + unauthorized handler
    lib/hash.ts          hashFile (keccak256 of file bytes)
    lib/ipfs.ts          uploadToIpfs (Pinata, retries)
    lib/proof.ts         anchorPortfolio / verifyPortfolio (injected deps)
    lib/dates.ts         date helpers
    lib/reminders.ts     reminderFlag
    lib/siwe.ts          buildSiweMessage
    hooks/AuthContext.tsx  session + SIWE login
    hooks/useProofServices.ts  real wagmi-backed ProofServices
    components/ConnectGate.tsx  NetworkBanner.tsx  StatusBadge.tsx  Dashboard.tsx
                ApplicationForm.tsx  ProofPanel.tsx  VerifyPanel.tsx  NotificationsPanel.tsx
  test/*.test.ts(x)
```

---

### Task 1: Scaffold, config, tooling

**Files:** Create `frontend/package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `README.md`, `src/vite-env.d.ts`, `src/config.ts`, `src/contract.ts`, `src/lib/types.ts`, `test/config.test.ts`.

**Interfaces — Produces:** `API_BASE_URL: string`, `PINATA_JWT: string`, `SEPOLIA_RPC_URL: string | undefined`, `WALLETCONNECT_PROJECT_ID: string` from `src/config.ts`; `registryAddress: \`0x${string}\``, `registryAbi: Abi` from `src/contract.ts`; types from `src/lib/types.ts`.

- [ ] **Step 1: Create files**

`frontend/package.json`:
```json
{
  "name": "job-tracker-frontend",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@rainbow-me/rainbowkit": "^2.2.0",
    "@tanstack/react-query": "^5.59.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "viem": "^2.21.0",
    "wagmi": "^2.12.0"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.0",
    "@testing-library/react": "^16.0.1",
    "@testing-library/user-event": "^14.5.2",
    "@types/react": "^18.3.11",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.3",
    "jsdom": "^25.0.1",
    "typescript": "~5.6.3",
    "vite": "^5.4.10",
    "vitest": "^2.1.4"
  }
}
```

`frontend/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "types": ["vite/client", "vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "test", "vite.config.ts"]
}
```

`frontend/vite.config.ts`:
```ts
/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, fs: { allow: ['..'] } },
  test: {
    globals: true,
    environment: 'node', // component tests opt in with `// @vitest-environment jsdom`
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['./test/setup.ts'],
  },
})
```

`frontend/test/setup.ts`:
```ts
import '@testing-library/jest-dom/vitest'
```

`frontend/index.html`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Job Tracker Web3</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`frontend/.gitignore`:
```
node_modules/
dist/
.env
.env.*
!.env.example
*.log
coverage/
```

`frontend/src/vite-env.d.ts`:
```ts
/// <reference types="vite/client" />
```

`frontend/src/config.ts`:
```ts
const env = import.meta.env

export const API_BASE_URL: string = (env.VITE_API_BASE_URL || 'http://localhost:3001').replace(/\/+$/, '')
export const PINATA_JWT: string = env.VITE_PINATA_JWT || ''
export const SEPOLIA_RPC_URL: string | undefined = env.VITE_SEPOLIA_RPC_URL || undefined
export const WALLETCONNECT_PROJECT_ID: string = env.VITE_WALLETCONNECT_PROJECT_ID || 'job-tracker-dev'
```

`frontend/src/contract.ts`:
```ts
import type { Abi } from 'viem'
import deployment from '../../shared/deployment.json'

export const registryAddress = deployment.address as `0x${string}`
export const registryAbi = deployment.abi as Abi
```

`frontend/src/lib/types.ts`:
```ts
export const STATUSES = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'] as const
export type Status = (typeof STATUSES)[number]

export interface Application {
  id: number
  user_address: string
  company: string
  role: string
  status: Status
  applied_date: number | null
  follow_up_date: number | null
  reminder_dismissed: boolean
  notes: string | null
  portfolio_cid: string | null
  portfolio_hash: string | null
  tx_hash: string | null
  created_at: number
  updated_at: number
}

export interface ApplicationInput {
  company: string
  role: string
  status: Status
  applied_date: number | null
  follow_up_date: number | null
  notes: string | null
}

export type ApplicationPatch = Partial<ApplicationInput> & {
  portfolio_cid?: string | null
  portfolio_hash?: string | null
  tx_hash?: string | null
}

export interface Reminders {
  due: Application[]
  overdue: Application[]
}
```

`frontend/test/config.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { API_BASE_URL, PINATA_JWT } from '../src/config'
import { registryAddress, registryAbi } from '../src/contract'

describe('config', () => {
  it('defaults the API base URL to the local backend without a trailing slash', () => {
    expect(API_BASE_URL).toBe('http://localhost:3001')
  })
  it('has an empty Pinata JWT by default', () => {
    expect(PINATA_JWT).toBe('')
  })
  it('loads the deployed registry address and ABI', () => {
    expect(registryAddress).toBe('0x9AC8E1fbdEF0Ae11b8d377B79ec450770BC365e3')
    const names = registryAbi.filter((x) => x.type === 'function').map((x) => (x as { name: string }).name)
    expect(names).toEqual(expect.arrayContaining(['storeProof', 'verify']))
  })
})
```

`frontend/README.md`: sections — what it is; `cd frontend && npm install && npm run dev`; env table (`VITE_API_BASE_URL`, `VITE_PINATA_JWT`, `VITE_SEPOLIA_RPC_URL`, `VITE_WALLETCONNECT_PROJECT_ID` with defaults/meaning); "create `frontend/.env` yourself with plain `KEY=value` lines (not committed)"; **security note: a client-side Pinata JWT is exposed in the browser bundle — acceptable for this testnet class project; a backend upload proxy is the production hardening (use a JWT scoped to pinning only)**; SIWE note (viem/siwe deviation); run backend first (`cd backend && npm run dev`, port 3001); scripts; test command.

- [ ] **Step 2: Install** — `cd /c/Users/Ezeking/Grok/job-tracker-web3/frontend && npm install` (slow; wait).
- [ ] **Step 3: Run test** — `npx vitest run` → config test PASS. Then `npx tsc --noEmit` → no errors.
- [ ] **Step 4: Commit**
```bash
cd /c/Users/Ezeking/Grok/job-tracker-web3
git add frontend
git commit -m "feat(frontend): scaffold Vite React TS app with config and contract wiring

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```
(Do not commit `node_modules`; confirm `git status` shows no `.env`.)

---

### Task 2: API client, dates, reminder flags, SIWE message (TDD)

**Files:** Create `src/lib/api.ts`, `src/lib/dates.ts`, `src/lib/reminders.ts`, `src/lib/siwe.ts`; tests `test/api.test.ts`, `test/dates.test.ts`, `test/reminders.test.ts`, `test/siwe.test.ts`.

**Interfaces — Consumes:** `API_BASE_URL`, types. **Produces:**
- `class ApiError extends Error { status: number; details?: unknown }`
- `setUnauthorizedHandler(fn: (() => void) | null): void`
- `api = { getNonce(): Promise<string>, login(message, signature): Promise<{address:string}>, logout(): Promise<void>, listApplications(): Promise<Application[]>, createApplication(i: ApplicationInput): Promise<Application>, updateApplication(id:number, p: ApplicationPatch): Promise<Application>, deleteApplication(id:number): Promise<void>, getReminders(): Promise<Reminders>, dismissReminder(id:number): Promise<Application> }`
- `dateInputToMs(v:string): number|null`, `msToDateInput(ms): string`, `formatDate(ms): string`, `formatTimestamp(seconds: bigint|number): string`
- `type ReminderFlag = 'overdue'|'due'|null`, `reminderFlag(app, now:number): ReminderFlag`, `startOfUtcDay(ms)`
- `buildSiweMessage(p:{address:\`0x${string}\`, chainId:number, nonce:string, host:string, origin:string}): string`

- [ ] **Step 1: Write failing tests**

`test/api.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { api, ApiError, setUnauthorizedHandler } from '../src/lib/api'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

describe('api client', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    setUnauthorizedHandler(null)
  })

  it('sends credentials: include and parses JSON', async () => {
    fetchMock.mockResolvedValue(json(200, []))
    await expect(api.listApplications()).resolves.toEqual([])
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:3001/api/applications')
    expect(init.credentials).toBe('include')
  })

  it('POSTs a JSON body with a content-type header', async () => {
    fetchMock.mockResolvedValue(json(200, { address: '0xabc' }))
    await api.login('msg', '0xsig')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:3001/login')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ message: 'msg', signature: '0xsig' })
  })

  it('getNonce unwraps the nonce', async () => {
    fetchMock.mockResolvedValue(json(200, { nonce: 'abc12345' }))
    await expect(api.getNonce()).resolves.toBe('abc12345')
  })

  it('PATCHes /api/applications/:id', async () => {
    fetchMock.mockResolvedValue(json(200, { id: 7 }))
    await api.updateApplication(7, { status: 'Offer' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:3001/api/applications/7')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body)).toEqual({ status: 'Offer' })
  })

  it('handles 204 on delete and posts dismiss', async () => {
    fetchMock.mockResolvedValueOnce(json(204))
    await expect(api.deleteApplication(3)).resolves.toBeUndefined()
    fetchMock.mockResolvedValueOnce(json(200, { id: 3 }))
    await api.dismissReminder(3)
    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:3001/api/applications/3/reminder/dismiss')
    expect(fetchMock.mock.calls[1][1].method).toBe('POST')
  })

  it('throws ApiError with status, message and details', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'Invalid request', details: [{ path: 'company', message: 'Required' }] }))
    await expect(api.createApplication({} as never)).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Invalid request',
    })
  })

  it('calls the unauthorized handler on 401 for /api routes but not for /login', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fetchMock.mockResolvedValueOnce(json(401, { error: 'Not authenticated' }))
    await expect(api.listApplications()).rejects.toBeInstanceOf(ApiError)
    expect(handler).toHaveBeenCalledTimes(1)
    fetchMock.mockResolvedValueOnce(json(401, { error: 'Signature verification failed' }))
    await expect(api.login('m', '0x1')).rejects.toBeInstanceOf(ApiError)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('wraps network failures in an ApiError with status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(api.getReminders()).rejects.toMatchObject({ status: 0, message: 'Cannot reach the server' })
  })
})
```

`test/dates.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { dateInputToMs, msToDateInput, formatDate, formatTimestamp } from '../src/lib/dates'

describe('dates', () => {
  it('converts yyyy-mm-dd to UTC midnight epoch ms and back', () => {
    const ms = dateInputToMs('2026-11-20')
    expect(ms).toBe(Date.UTC(2026, 10, 20))
    expect(msToDateInput(ms)).toBe('2026-11-20')
  })
  it('maps empty/null to null/empty', () => {
    expect(dateInputToMs('')).toBeNull()
    expect(msToDateInput(null)).toBe('')
    expect(formatDate(null)).toBe('—')
    expect(formatDate(Date.UTC(2026, 0, 5))).toBe('2026-01-05')
  })
  it('formats a chain timestamp (seconds, bigint or number) as a non-empty string', () => {
    expect(formatTimestamp(1_700_000_000n)).toBe(formatTimestamp(1_700_000_000))
    expect(formatTimestamp(1_700_000_000n).length).toBeGreaterThan(5)
  })
})
```

`test/reminders.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { reminderFlag } from '../src/lib/reminders'
import type { Application } from '../src/lib/types'

const base: Application = {
  id: 1, user_address: '0x1', company: 'A', role: 'B', status: 'Applied',
  applied_date: null, follow_up_date: null, reminder_dismissed: false, notes: null,
  portfolio_cid: null, portfolio_hash: null, tx_hash: null, created_at: 0, updated_at: 0,
}
const now = Date.UTC(2026, 10, 20, 12)

describe('reminderFlag', () => {
  it('is null without a follow-up date', () => expect(reminderFlag(base, now)).toBeNull())
  it('is due for today', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 20) }, now)).toBe('due'))
  it('is overdue for a past day', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 19) }, now)).toBe('overdue'))
  it('is null for a future day', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 21) }, now)).toBeNull())
  it('is null once dismissed', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 1), reminder_dismissed: true }, now)).toBeNull())
})
```

`test/siwe.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { buildSiweMessage } from '../src/lib/siwe'

describe('buildSiweMessage', () => {
  it('builds an EIP-4361 message bound to the host, address, chain and nonce', () => {
    const msg = buildSiweMessage({
      address: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
      chainId: 11155111,
      nonce: 'abcDEF1234567',
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
    })
    expect(msg.startsWith('localhost:5173 wants you to sign in with your Ethereum account:')).toBe(true)
    expect(msg).toContain('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045')
    expect(msg).toContain('Nonce: abcDEF1234567')
    expect(msg).toContain('Chain ID: 11155111')
    expect(msg).toContain('URI: http://localhost:5173')
    expect(msg).toContain('Version: 1')
  })
})
```

- [ ] **Step 2: Run** `npx vitest run` → FAIL (modules missing).
- [ ] **Step 3: Implement**

`src/lib/api.ts`:
```ts
import { API_BASE_URL } from '../config'
import type { Application, ApplicationInput, ApplicationPatch, Reminders } from './types'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  onUnauthorized = fn
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}, auth = true): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'include',
      headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server')
  }
  if (res.status === 204) return undefined as T
  let body: { error?: string; details?: unknown } | null = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  if (!res.ok) {
    if (res.status === 401 && auth) onUnauthorized?.()
    throw new ApiError(res.status, body?.error ?? res.statusText ?? 'Request failed', body?.details)
  }
  return body as T
}

export const api = {
  getNonce: async () => (await request<{ nonce: string }>('/nonce', {}, false)).nonce,
  login: (message: string, signature: string) =>
    request<{ address: string }>('/login', { method: 'POST', body: { message, signature } }, false),
  logout: () => request<void>('/logout', { method: 'POST' }, false),
  listApplications: () => request<Application[]>('/api/applications'),
  createApplication: (input: ApplicationInput) =>
    request<Application>('/api/applications', { method: 'POST', body: input }),
  updateApplication: (id: number, patch: ApplicationPatch) =>
    request<Application>(`/api/applications/${id}`, { method: 'PATCH', body: patch }),
  deleteApplication: (id: number) => request<void>(`/api/applications/${id}`, { method: 'DELETE' }),
  getReminders: () => request<Reminders>('/api/reminders'),
  dismissReminder: (id: number) =>
    request<Application>(`/api/applications/${id}/reminder/dismiss`, { method: 'POST' }),
}
```

`src/lib/dates.ts`:
```ts
export function dateInputToMs(v: string): number | null {
  if (!v) return null
  const [y, m, d] = v.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function msToDateInput(ms: number | null | undefined): string {
  return ms == null ? '' : new Date(ms).toISOString().slice(0, 10)
}

export function formatDate(ms: number | null | undefined): string {
  return ms == null ? '—' : new Date(ms).toISOString().slice(0, 10)
}

export function formatTimestamp(seconds: bigint | number): string {
  return new Date(Number(seconds) * 1000).toLocaleString()
}
```

`src/lib/reminders.ts`:
```ts
import type { Application } from './types'

const DAY_MS = 86_400_000
export type ReminderFlag = 'overdue' | 'due' | null

export function startOfUtcDay(ms: number): number {
  return ms - (((ms % DAY_MS) + DAY_MS) % DAY_MS)
}

/** Mirrors backend: follow_up_date <= now and not dismissed; `due` = today (UTC), else `overdue`. */
export function reminderFlag(app: Application, now: number): ReminderFlag {
  if (app.follow_up_date == null || app.reminder_dismissed) return null
  if (app.follow_up_date > now) return null
  return app.follow_up_date >= startOfUtcDay(now) ? 'due' : 'overdue'
}
```

`src/lib/siwe.ts`:
```ts
import { createSiweMessage } from 'viem/siwe'

export function buildSiweMessage(p: {
  address: `0x${string}`
  chainId: number
  nonce: string
  host: string
  origin: string
}): string {
  return createSiweMessage({
    address: p.address,
    chainId: p.chainId,
    domain: p.host,
    nonce: p.nonce,
    uri: p.origin,
    version: '1',
    statement: 'Sign in to Job Tracker.',
  })
}
```

- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` → all PASS.
- [ ] **Step 5: Commit** — `git add frontend && git commit -m "feat(frontend): API client, date/reminder helpers, SIWE message builder` + trailer.

---

### Task 3: Hash, IPFS, proof/verify orchestration (TDD — the core logic)

**Files:** Create `src/lib/hash.ts`, `src/lib/ipfs.ts`, `src/lib/proof.ts`; tests `test/hash.test.ts`, `test/ipfs.test.ts`, `test/proof.test.ts`.

**Interfaces — Consumes:** `Application`, `ApplicationPatch`. **Produces:**
- `hashFile(file: Blob): Promise<Hex>` — `keccak256` of the file bytes.
- `uploadToIpfs(file: File, opts: { jwt: string; fetchFn?: typeof fetch; attempts?: number }): Promise<string>` (returns CID).
- In `proof.ts`:
```ts
export interface ProofServices {
  hashFile(file: Blob): Promise<Hex>
  uploadToIpfs(file: File): Promise<string>
  storeProof(hash: Hex, cid: string): Promise<Hex>                  // submits tx, resolves tx hash
  waitForReceipt(txHash: Hex): Promise<'success' | 'reverted'>
  saveProof(appId: number, p: { portfolio_cid: string; portfolio_hash: string; tx_hash: string }): Promise<Application>
  readVerify(user: Address, hash: Hex): Promise<{ exists: boolean; timestamp: bigint }>
}
export type AnchorStep = 'hashing' | 'uploading' | 'signing' | 'confirming' | 'saving' | 'done'
export class ProofError extends Error { step: AnchorStep; cause?: unknown }
export interface AnchorResult { hash: Hex; cid: string; txHash: Hex; application: Application }
export function anchorPortfolio(svc: ProofServices, appId: number, file: File, onStep?: (s: AnchorStep) => void): Promise<AnchorResult>
export type VerifyResult =
  | { status: 'verified'; hash: Hex; timestamp: bigint }
  | { status: 'not-found'; hash: Hex }
  | { status: 'tampered'; hash: Hex; expected: string }
export function verifyPortfolio(svc: Pick<ProofServices,'hashFile'|'readVerify'>, user: Address, file: Blob, expectedHash?: string | null): Promise<VerifyResult>
```
Semantics: `anchorPortfolio` runs hashing → uploading (IPFS failure throws `ProofError('uploading')`, `storeProof` never called) → signing (`storeProof`; user rejection → `ProofError('signing')`, nothing saved) → confirming (`reverted` → `ProofError('confirming')`, nothing saved) → saving (`saveProof` only after `success`) → done. `verifyPortfolio`: if `expectedHash` is given and differs (case-insensitive) from the file's hash → `tampered` (no chain read); else read the chain: `exists` → `verified` with timestamp, otherwise `not-found`.

- [ ] **Step 1: Write failing tests**

`test/hash.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { keccak256 } from 'viem'
import { hashFile } from '../src/lib/hash'

describe('hashFile', () => {
  it('matches keccak256 of the raw bytes', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    expect(await hashFile(new Blob([bytes]))).toBe(keccak256(bytes))
  })
  it('hashes the empty file to the known keccak256 of empty input', async () => {
    expect(await hashFile(new Blob([]))).toBe(
      '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470',
    )
  })
  it('changes when a single byte changes', async () => {
    const a = await hashFile(new Blob([new Uint8Array([1, 2, 3])]))
    const b = await hashFile(new Blob([new Uint8Array([1, 2, 4])]))
    expect(a).not.toBe(b)
  })
})
```

`test/ipfs.test.ts`:
```ts
import { describe, it, expect, vi } from 'vitest'
import { uploadToIpfs } from '../src/lib/ipfs'

const file = new File(['hello'], 'cv.pdf', { type: 'application/pdf' })
const ok = (cid: string) => new Response(JSON.stringify({ IpfsHash: cid }), { status: 200 })

describe('uploadToIpfs', () => {
  it('POSTs multipart to Pinata with the bearer JWT and returns the CID', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok('QmCid'))
    await expect(uploadToIpfs(file, { jwt: 'JWT', fetchFn })).resolves.toBe('QmCid')
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://api.pinata.cloud/pinning/pinFileToIPFS')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer JWT')
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get('file')).toBeTruthy()
  })
  it('retries a failed upload then succeeds', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response('boom', { status: 500 }))
      .mockResolvedValueOnce(ok('QmRetry'))
    await expect(uploadToIpfs(file, { jwt: 'J', fetchFn, attempts: 3 })).resolves.toBe('QmRetry')
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })
  it('throws after exhausting attempts', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('boom', { status: 500 }))
    await expect(uploadToIpfs(file, { jwt: 'J', fetchFn, attempts: 2 })).rejects.toThrow(/IPFS upload failed/)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })
  it('fails fast with a clear message when no JWT is configured', async () => {
    const fetchFn = vi.fn()
    await expect(uploadToIpfs(file, { jwt: '', fetchFn })).rejects.toThrow(/VITE_PINATA_JWT/)
    expect(fetchFn).not.toHaveBeenCalled()
  })
})
```

`test/proof.test.ts`:
```ts
import { describe, it, expect, vi } from 'vitest'
import { anchorPortfolio, verifyPortfolio, ProofError, type ProofServices } from '../src/lib/proof'
import type { Application } from '../src/lib/types'

const HASH = ('0x' + 'ab'.repeat(32)) as `0x${string}`
const TX = ('0x' + 'cd'.repeat(32)) as `0x${string}`
const USER = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045' as const
const file = new File(['x'], 'cv.pdf')
const app = { id: 5, portfolio_cid: 'QmCid', portfolio_hash: HASH, tx_hash: TX } as Application

function services(over: Partial<ProofServices> = {}): ProofServices {
  return {
    hashFile: vi.fn().mockResolvedValue(HASH),
    uploadToIpfs: vi.fn().mockResolvedValue('QmCid'),
    storeProof: vi.fn().mockResolvedValue(TX),
    waitForReceipt: vi.fn().mockResolvedValue('success'),
    saveProof: vi.fn().mockResolvedValue(app),
    readVerify: vi.fn().mockResolvedValue({ exists: true, timestamp: 1_700_000_000n }),
    ...over,
  }
}

describe('anchorPortfolio', () => {
  it('hashes, uploads, stores on-chain, waits, then saves — in order', async () => {
    const svc = services()
    const steps: string[] = []
    const result = await anchorPortfolio(svc, 5, file, (s) => steps.push(s))
    expect(steps).toEqual(['hashing', 'uploading', 'signing', 'confirming', 'saving', 'done'])
    expect(svc.storeProof).toHaveBeenCalledWith(HASH, 'QmCid')
    expect(svc.saveProof).toHaveBeenCalledWith(5, { portfolio_cid: 'QmCid', portfolio_hash: HASH, tx_hash: TX })
    expect(result).toMatchObject({ hash: HASH, cid: 'QmCid', txHash: TX, application: app })
  })

  it('does not touch the chain or backend when the IPFS upload fails', async () => {
    const svc = services({ uploadToIpfs: vi.fn().mockRejectedValue(new Error('pinata down')) })
    await expect(anchorPortfolio(svc, 5, file)).rejects.toMatchObject({ name: 'ProofError', step: 'uploading' })
    expect(svc.storeProof).not.toHaveBeenCalled()
    expect(svc.saveProof).not.toHaveBeenCalled()
  })

  it('does not save when the user rejects the transaction', async () => {
    const svc = services({ storeProof: vi.fn().mockRejectedValue(new Error('User rejected the request.')) })
    await expect(anchorPortfolio(svc, 5, file)).rejects.toMatchObject({ step: 'signing' })
    expect(svc.saveProof).not.toHaveBeenCalled()
  })

  it('does not save when the transaction reverts', async () => {
    const svc = services({ waitForReceipt: vi.fn().mockResolvedValue('reverted') })
    await expect(anchorPortfolio(svc, 5, file)).rejects.toMatchObject({ step: 'confirming' })
    expect(svc.saveProof).not.toHaveBeenCalled()
  })

  it('reports a save failure after a mined tx, preserving the tx hash in the message', async () => {
    const svc = services({ saveProof: vi.fn().mockRejectedValue(new Error('Cannot reach the server')) })
    const err = (await anchorPortfolio(svc, 5, file).catch((e) => e)) as ProofError
    expect(err).toBeInstanceOf(ProofError)
    expect(err.step).toBe('saving')
    expect(err.message).toContain(TX)
  })
})

describe('verifyPortfolio', () => {
  it('returns verified with the anchored timestamp', async () => {
    const svc = services()
    await expect(verifyPortfolio(svc, USER, file)).resolves.toEqual({
      status: 'verified', hash: HASH, timestamp: 1_700_000_000n,
    })
    expect(svc.readVerify).toHaveBeenCalledWith(USER, HASH)
  })
  it('returns not-found when the chain has no such proof', async () => {
    const svc = services({ readVerify: vi.fn().mockResolvedValue({ exists: false, timestamp: 0n }) })
    await expect(verifyPortfolio(svc, USER, file)).resolves.toEqual({ status: 'not-found', hash: HASH })
  })
  it('returns tampered (without a chain read) when the hash differs from the expected one', async () => {
    const svc = services()
    const expected = '0x' + '11'.repeat(32)
    await expect(verifyPortfolio(svc, USER, file, expected)).resolves.toEqual({
      status: 'tampered', hash: HASH, expected,
    })
    expect(svc.readVerify).not.toHaveBeenCalled()
  })
  it('compares the expected hash case-insensitively', async () => {
    const svc = services()
    const res = await verifyPortfolio(svc, USER, file, HASH.toUpperCase().replace('0X', '0x'))
    expect(res.status).toBe('verified')
  })
})
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**

`src/lib/hash.ts`:
```ts
import { keccak256, type Hex } from 'viem'

export async function hashFile(file: Blob): Promise<Hex> {
  return keccak256(new Uint8Array(await file.arrayBuffer()))
}
```

`src/lib/ipfs.ts`:
```ts
const PINATA_URL = 'https://api.pinata.cloud/pinning/pinFileToIPFS'

export interface UploadOptions {
  jwt: string
  fetchFn?: typeof fetch
  attempts?: number
}

export async function uploadToIpfs(file: File, { jwt, fetchFn = fetch, attempts = 3 }: UploadOptions): Promise<string> {
  if (!jwt) throw new Error('IPFS upload is not configured: set VITE_PINATA_JWT in frontend/.env')
  let lastError: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      const body = new FormData()
      body.append('file', file, file.name)
      const res = await fetchFn(PINATA_URL, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body })
      if (!res.ok) throw new Error(`Pinata responded ${res.status}`)
      const data = (await res.json()) as { IpfsHash?: string }
      if (!data.IpfsHash) throw new Error('Pinata response missing IpfsHash')
      return data.IpfsHash
    } catch (err) {
      lastError = err
    }
  }
  throw new Error(`IPFS upload failed after ${attempts} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}
```

`src/lib/proof.ts`:
```ts
import type { Address, Hex } from 'viem'
import type { Application } from './types'

export interface ProofServices {
  hashFile(file: Blob): Promise<Hex>
  uploadToIpfs(file: File): Promise<string>
  storeProof(hash: Hex, cid: string): Promise<Hex>
  waitForReceipt(txHash: Hex): Promise<'success' | 'reverted'>
  saveProof(
    appId: number,
    p: { portfolio_cid: string; portfolio_hash: string; tx_hash: string },
  ): Promise<Application>
  readVerify(user: Address, hash: Hex): Promise<{ exists: boolean; timestamp: bigint }>
}

export type AnchorStep = 'hashing' | 'uploading' | 'signing' | 'confirming' | 'saving' | 'done'

export class ProofError extends Error {
  constructor(
    public step: AnchorStep,
    message: string,
    public cause?: unknown,
  ) {
    super(message)
    this.name = 'ProofError'
  }
}

export interface AnchorResult {
  hash: Hex
  cid: string
  txHash: Hex
  application: Application
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function anchorPortfolio(
  svc: ProofServices,
  appId: number,
  file: File,
  onStep: (s: AnchorStep) => void = () => {},
): Promise<AnchorResult> {
  onStep('hashing')
  let hash: Hex
  try {
    hash = await svc.hashFile(file)
  } catch (e) {
    throw new ProofError('hashing', `Could not read the file: ${msg(e)}`, e)
  }

  onStep('uploading')
  let cid: string
  try {
    cid = await svc.uploadToIpfs(file)
  } catch (e) {
    throw new ProofError('uploading', msg(e), e)
  }

  onStep('signing')
  let txHash: Hex
  try {
    txHash = await svc.storeProof(hash, cid)
  } catch (e) {
    throw new ProofError('signing', `Transaction not sent: ${msg(e)}`, e)
  }

  onStep('confirming')
  let status: 'success' | 'reverted'
  try {
    status = await svc.waitForReceipt(txHash)
  } catch (e) {
    throw new ProofError('confirming', `Could not confirm transaction ${txHash}: ${msg(e)}`, e)
  }
  if (status !== 'success') throw new ProofError('confirming', `Transaction ${txHash} reverted on-chain`)

  onStep('saving')
  let application: Application
  try {
    application = await svc.saveProof(appId, { portfolio_cid: cid, portfolio_hash: hash, tx_hash: txHash })
  } catch (e) {
    throw new ProofError(
      'saving',
      `Proof is anchored on-chain (tx ${txHash}) but saving it to your application failed: ${msg(e)}`,
      e,
    )
  }
  onStep('done')
  return { hash, cid, txHash, application }
}

export type VerifyResult =
  | { status: 'verified'; hash: Hex; timestamp: bigint }
  | { status: 'not-found'; hash: Hex }
  | { status: 'tampered'; hash: Hex; expected: string }

export async function verifyPortfolio(
  svc: Pick<ProofServices, 'hashFile' | 'readVerify'>,
  user: Address,
  file: Blob,
  expectedHash?: string | null,
): Promise<VerifyResult> {
  const hash = await svc.hashFile(file)
  if (expectedHash && expectedHash.toLowerCase() !== hash.toLowerCase()) {
    return { status: 'tampered', hash, expected: expectedHash }
  }
  const { exists, timestamp } = await svc.readVerify(user, hash)
  return exists ? { status: 'verified', hash, timestamp } : { status: 'not-found', hash }
}
```

- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `feat(frontend): file hashing, Pinata upload, anchor/verify orchestration` + trailer.

---

### Task 4: Wallet providers, SIWE auth, app shell

**Files:** Create `src/wagmi.ts`, `src/hooks/AuthContext.tsx`, `src/hooks/useProofServices.ts`, `src/components/ConnectGate.tsx`, `src/components/NetworkBanner.tsx`, `src/main.tsx`, `src/App.tsx` (shell with placeholder view bodies), `src/index.css`; test `test/ConnectGate.test.tsx`.

**Interfaces — Consumes:** `api`, `setUnauthorizedHandler`, `buildSiweMessage`, config, contract, `hashFile`, `uploadToIpfs`, `ProofServices`. **Produces:**
- `wagmiConfig` (chains `[sepolia]`) from `src/wagmi.ts`.
- `AuthProvider`, `useAuth(): { status: 'checking'|'anonymous'|'authenticated'; sessionAddress: string|null; busy: boolean; error: string|null; notice: string|null; signIn(): Promise<void>; signOut(): Promise<void> }`.
- `useProofServices(): ProofServices` (real wagmi/viem/api wiring).
- `ConnectGate` (renders children only when wallet connected + session authenticated), `NetworkBanner`.

- [ ] **Step 1: wagmi config** `src/wagmi.ts`:
```ts
import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { http } from 'wagmi'
import { sepolia } from 'wagmi/chains'
import { SEPOLIA_RPC_URL, WALLETCONNECT_PROJECT_ID } from './config'

export const wagmiConfig = getDefaultConfig({
  appName: 'Job Tracker Web3',
  projectId: WALLETCONNECT_PROJECT_ID,
  chains: [sepolia],
  transports: { [sepolia.id]: http(SEPOLIA_RPC_URL) },
  ssr: false,
})
```

- [ ] **Step 2: AuthContext** `src/hooks/AuthContext.tsx`. Behaviour (implement exactly):
  - Session address persisted in `localStorage['jt.sessionAddress']` (every access wrapped in try/catch).
  - On mount: if a stored address exists → probe `api.listApplications()`; success → `authenticated`, 401/any error → `anonymous` (clear storage). No stored address → `anonymous`.
  - `signIn()`: requires a connected `address` and `chainId` from `useAccount()`; `api.getNonce()` → `buildSiweMessage({address, chainId, nonce, host: window.location.host, origin: window.location.origin})` → `useSignMessage().signMessageAsync({message})` → `api.login(message, signature)` → store the returned address, set `authenticated`. Errors set `error` (user-friendly: `err.message`), `busy` toggles.
  - `signOut()`: `api.logout()` (ignore failure), clear storage, `anonymous`.
  - `setUnauthorizedHandler(...)` registered in an effect: clears storage, sets `anonymous`, sets `notice = 'Your session expired — please sign in again.'`; cleanup sets `null`.
  - Effect: if `authenticated` and wallet `address` exists and differs (case-insensitive) from `sessionAddress`, or wallet `status === 'disconnected'`, call `signOut()`.
```tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAccount, useSignMessage } from 'wagmi'
import { api, setUnauthorizedHandler } from '../lib/api'
import { buildSiweMessage } from '../lib/siwe'

const STORAGE_KEY = 'jt.sessionAddress'
const read = () => { try { return localStorage.getItem(STORAGE_KEY) } catch { return null } }
const write = (v: string | null) => {
  try { v ? localStorage.setItem(STORAGE_KEY, v) : localStorage.removeItem(STORAGE_KEY) } catch { /* storage unavailable */ }
}

type Status = 'checking' | 'anonymous' | 'authenticated'
interface AuthValue {
  status: Status
  sessionAddress: string | null
  busy: boolean
  error: string | null
  notice: string | null
  signIn(): Promise<void>
  signOut(): Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { address, chainId, status: walletStatus } = useAccount()
  const { signMessageAsync } = useSignMessage()
  const [status, setStatus] = useState<Status>('checking')
  const [sessionAddress, setSessionAddress] = useState<string | null>(read)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const clearSession = useCallback(() => { write(null); setSessionAddress(null); setStatus('anonymous') }, [])

  useEffect(() => {
    let cancelled = false
    if (!read()) { setStatus('anonymous'); return }
    api.listApplications()
      .then(() => { if (!cancelled) setStatus('authenticated') })
      .catch(() => { if (!cancelled) clearSession() })
    return () => { cancelled = true }
  }, [clearSession])

  useEffect(() => {
    setUnauthorizedHandler(() => { clearSession(); setNotice('Your session expired — please sign in again.') })
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  const signOut = useCallback(async () => {
    try { await api.logout() } catch { /* cookie may already be gone */ }
    clearSession()
  }, [clearSession])

  const signIn = useCallback(async () => {
    if (!address || !chainId) { setError('Connect your wallet first.'); return }
    setBusy(true); setError(null); setNotice(null)
    try {
      const nonce = await api.getNonce()
      const message = buildSiweMessage({ address, chainId, nonce, host: window.location.host, origin: window.location.origin })
      const signature = await signMessageAsync({ message })
      const { address: who } = await api.login(message, signature)
      write(who); setSessionAddress(who); setStatus('authenticated')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }, [address, chainId, signMessageAsync])

  useEffect(() => {
    if (status !== 'authenticated') return
    const switched = address && sessionAddress && address.toLowerCase() !== sessionAddress.toLowerCase()
    if (switched || walletStatus === 'disconnected') void signOut()
  }, [status, address, sessionAddress, walletStatus, signOut])

  const value = useMemo<AuthValue>(
    () => ({ status, sessionAddress, busy, error, notice, signIn, signOut }),
    [status, sessionAddress, busy, error, notice, signIn, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
```
  Note: the "disconnected → signOut" effect must not fire during wagmi's initial `reconnecting`/`connecting` states (it only fires on `'disconnected'`).

- [ ] **Step 3: useProofServices** `src/hooks/useProofServices.ts`:
```ts
import { useMemo } from 'react'
import { useConfig } from 'wagmi'
import { readContract, waitForTransactionReceipt, writeContract } from 'wagmi/actions'
import { sepolia } from 'wagmi/chains'
import type { Address, Hex } from 'viem'
import { PINATA_JWT } from '../config'
import { registryAbi, registryAddress } from '../contract'
import { api } from '../lib/api'
import { hashFile } from '../lib/hash'
import { uploadToIpfs } from '../lib/ipfs'
import type { ProofServices } from '../lib/proof'

export function useProofServices(): ProofServices {
  const config = useConfig()
  return useMemo<ProofServices>(
    () => ({
      hashFile,
      uploadToIpfs: (file) => uploadToIpfs(file, { jwt: PINATA_JWT }),
      storeProof: (hash: Hex, cid: string) =>
        writeContract(config, {
          abi: registryAbi, address: registryAddress, functionName: 'storeProof', args: [hash, cid], chainId: sepolia.id,
        }),
      waitForReceipt: async (hash) => (await waitForTransactionReceipt(config, { hash, chainId: sepolia.id })).status,
      saveProof: (id, p) => api.updateApplication(id, p),
      readVerify: async (user: Address, hash: Hex) => {
        const [exists, timestamp] = (await readContract(config, {
          abi: registryAbi, address: registryAddress, functionName: 'verify', args: [user, hash], chainId: sepolia.id,
        })) as readonly [boolean, bigint]
        return { exists, timestamp }
      },
    }),
    [config],
  )
}
```

- [ ] **Step 4: Gate + banner components.**
`src/components/NetworkBanner.tsx`: uses `useAccount().chainId` and `useSwitchChain()`; renders nothing when `chainId === sepolia.id`; otherwise a warning banner "Wrong network — switch to Sepolia to anchor proofs" with a "Switch to Sepolia" button (`switchChain({ chainId: sepolia.id })`, shows pending/error text). Export `useIsOnSepolia(): boolean` from the same file.
`src/components/ConnectGate.tsx`: props `{ children }`. Uses `useAccount().isConnected`/`status`, `useAuth()`. Render:
  - `status === 'checking'` or wallet `connecting|reconnecting` → "Loading…".
  - wallet not connected → heading "Job Tracker", paragraph, RainbowKit `<ConnectButton />`; if `typeof window.ethereum === 'undefined'` also show "No browser wallet detected — install MetaMask (https://metamask.io/download/) to use proof features."; show `notice` if any.
  - connected but `anonymous` → "Sign in with Ethereum" button (disabled while `busy`), shows `error`/`notice` in `role="alert"`; plus `<ConnectButton />` to switch account.
  - authenticated → `children`.
`test/ConnectGate.test.tsx` (`// @vitest-environment jsdom`): `vi.mock('wagmi')` (`useAccount`), `vi.mock('@rainbow-me/rainbowkit', () => ({ ConnectButton: () => <button>Connect Wallet</button> }))`, `vi.mock('../src/hooks/AuthContext')` (`useAuth`). Cases: (1) disconnected → shows "Connect Wallet", hides children; (2) connected + anonymous → "Sign in with Ethereum" button calls `signIn` on click; (3) connected + authenticated → renders children; (4) `notice` is displayed when anonymous.

- [ ] **Step 5: main.tsx / App.tsx / css.**
`src/main.tsx`: imports `@rainbow-me/rainbowkit/styles.css` and `./index.css`; renders `<WagmiProvider config={wagmiConfig}><QueryClientProvider client={queryClient}><RainbowKitProvider><AuthProvider><App/></AuthProvider></RainbowKitProvider></QueryClientProvider></WagmiProvider>` (QueryClient default options: `queries: { retry: false, refetchOnWindowFocus: false }`).
`src/App.tsx`: header (title, `NotificationsBell` placeholder slot, `<ConnectButton />`, "Sign out" button) + `<NetworkBanner />` + `<ConnectGate>` containing nav tabs (Dashboard | Verify) and a `view` state: `{name:'dashboard'} | {name:'form', id?: number} | {name:'proof', id: number} | {name:'verify'}`. For now each view renders a `<p>` placeholder; later tasks replace them. (Header actions that need the session are shown only when authenticated.)
`src/index.css`: readable base styling — CSS variables, system font, `.container` (max-width 1000px), `.card`, `table`, `.badge` + `.badge-Saved/Applied/Interviewing/Offer/Rejected` colours, `.btn`, `.btn-primary`, `.btn-danger`, `.alert`/`.alert-error`/`.alert-warn`/`.alert-ok`, form-field layout, `.flag-due`/`.flag-overdue`. Keep it under ~150 lines.

- [ ] **Step 6: Verify** `npx vitest run && npx tsc --noEmit && npm run build` → all pass. Quick smoke: `npm run dev` (background) → open `http://localhost:5173` in the built-in browser; the Connect screen renders with no console errors (other than a WalletConnect warning, acceptable). Stop the dev server.
- [ ] **Step 7: Commit** — `feat(frontend): wallet providers, SIWE sign-in, connect gate and network banner` + trailer.

---

### Task 5: Dashboard + Add/Edit form

**Files:** Create `src/components/StatusBadge.tsx`, `src/components/Dashboard.tsx`, `src/components/ApplicationForm.tsx`; modify `src/App.tsx`; tests `test/ApplicationForm.test.tsx`, `test/Dashboard.test.tsx`.

**Interfaces — Consumes:** `api`, `reminderFlag`, date helpers, types. **Produces:**
- `StatusBadge({ status })`.
- `Dashboard({ onAdd(): void; onEdit(id:number): void; onProof(id:number): void })` — fetches via `useQuery(['applications'], api.listApplications)`.
- `ApplicationForm({ initial?: Application; submitting?: boolean; error?: string|null; onSubmit(values: ApplicationInput): void; onCancel(): void })`.
- Query keys (shared): `['applications']`, `['reminders']`.

- [ ] **Step 1: Tests first.**
`test/ApplicationForm.test.tsx` (`// @vitest-environment jsdom`, `@testing-library/react` + `user-event`):
  - Blank form: submitting with empty company shows validation text "Company is required" and does not call `onSubmit`.
  - Filling company "Acme", role "Engineer", choosing status "Applied", applied date `2026-11-18`, follow-up `2026-11-25`, notes "hi" → `onSubmit` called once with `{ company:'Acme', role:'Engineer', status:'Applied', applied_date: Date.UTC(2026,10,18), follow_up_date: Date.UTC(2026,10,25), notes:'hi' }`.
  - Empty optional fields submit as `null` (`applied_date`, `follow_up_date`, `notes`), strings are trimmed.
  - With `initial` provided, fields are prefilled (dates via `msToDateInput`).
  Use label text queries: "Company", "Role", "Status", "Applied date", "Follow-up date", "Notes"; button "Save".
`test/Dashboard.test.tsx` (`// @vitest-environment jsdom`): `vi.mock('../src/lib/api')` with `api.listApplications` resolving two apps (one with `follow_up_date` yesterday-UTC → overdue, one with proof fields set), wrap in `QueryClientProvider`; assert company names render, a status badge shows, an "Overdue" flag renders for the overdue one, an "Anchored" proof link (href `https://sepolia.etherscan.io/tx/<tx>`) renders for the proof one, an empty list shows "No applications yet", and changing the row's status select calls `api.updateApplication(id, { status: 'Offer' })`. Delete is two-step: first click shows "Confirm delete", second click calls `api.deleteApplication(id)`.

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
  - `StatusBadge`: `<span className={\`badge badge-${status}\`}>{status}</span>`.
  - `ApplicationForm`: controlled inputs (labels wired with `htmlFor`/`id`), `STATUSES` select, `type="date"` inputs, textarea; local `errors` state: company and role required (trimmed) → messages "Company is required"/"Role is required"; build `ApplicationInput` with `dateInputToMs`, `notes.trim() || null`; "Save" (disabled while `submitting`) and "Cancel"; render `error` prop in `role="alert"`.
  - `Dashboard`: `useQuery`; loading/error (`ApiError` message + Retry) states; `useMutation` for status change (`api.updateApplication(id,{status})`) and delete, both `invalidateQueries(['applications'])` + `['reminders']`; table columns Company/Role, Status (a `<select aria-label="Status for {company}">` styled with the badge colour), Applied, Follow-up (+ flag span "Overdue"/"Due today" from `reminderFlag(app, Date.now())`), Proof (`Anchored` link to `https://sepolia.etherscan.io/tx/${tx_hash}` when `tx_hash`, else "—"), Actions (Edit, Proof, Delete → inline "Confirm delete"/"Cancel"). "Add application" button top-right. Empty state "No applications yet — add your first one."
  - `App.tsx`: wire views: `dashboard` → `<Dashboard onAdd onEdit onProof/>`; `form` → `FormView` that loads the application from the `['applications']` cache (`useQuery` same key) for edit, uses `useMutation` (`createApplication` or `updateApplication`) and returns to dashboard on success (invalidate `['applications']`, `['reminders']`), passes mutation error message as `error`.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `feat(frontend): dashboard, status badges, add/edit application form` + trailer.

---

### Task 6: Portfolio Upload & Proof panel + Verify panel (HERO)

**Files:** Create `src/components/ProofPanel.tsx`, `src/components/VerifyPanel.tsx`; modify `src/App.tsx`; tests `test/ProofPanel.test.tsx`, `test/VerifyPanel.test.tsx`.

**Interfaces — Consumes:** `ProofServices`, `anchorPortfolio`, `verifyPortfolio`, `useProofServices`, `useIsOnSepolia`, `useAuth`, `Application`, `isAddress` from viem, `formatTimestamp`. **Produces:**
- `ProofPanel({ application: Application; services: ProofServices; canTransact: boolean; onAnchored(app: Application): void; onBack(): void })` — pure, services injected.
- `VerifyPanel({ services: Pick<ProofServices,'hashFile'|'readVerify'>; defaultAddress: string; applications: Application[] })`.
- In `App.tsx` the `proof` view renders a `ProofView` container (loads app from cache, `useProofServices()`, `useIsOnSepolia()`), and the `verify` view renders `VerifyPanel` with `defaultAddress = sessionAddress`.

- [ ] **Step 1: Tests first.**
`test/ProofPanel.test.tsx` (`// @vitest-environment jsdom`): build a `services` object of `vi.fn()` mocks (as in `proof.test.ts`). Cases:
  1. Shows existing proof (CID + tx link + hash) when the application already has one.
  2. With `canTransact=false`, the "Hash & anchor on-chain" button is disabled and "Switch to Sepolia" hint text shows.
  3. Selecting a file (`userEvent.upload(screen.getByLabelText('Portfolio file'), file)`) and clicking the button runs the full flow: asserts `services.storeProof` called with `(hash, 'QmCid')`, `saveProof` called with the three fields, and success text "Proof anchored" plus a link to `https://sepolia.etherscan.io/tx/<tx>` and the gateway link `https://gateway.pinata.cloud/ipfs/QmCid`; `onAnchored` called with the saved app.
  4. IPFS failure: `uploadToIpfs` rejects → role="alert" shows the error, `storeProof` not called.
  5. User-rejected tx → alert shows "Transaction not sent", `saveProof` not called.
  6. Button disabled until a file is chosen.
`test/VerifyPanel.test.tsx` (`// @vitest-environment jsdom`): mock `hashFile`/`readVerify`. Cases: (1) match → "Verified" and the formatted timestamp text; (2) not on chain → "not found"; (3) choosing an application whose `portfolio_hash` differs from the file's hash → "Tampered" (and `readVerify` not called); (4) invalid wallet address input → "Enter a valid wallet address" and no call; (5) the address field defaults to `defaultAddress` and `readVerify` is called with it.

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
  - `ProofPanel`: `<input type="file" aria-label="Portfolio file">`, button "Hash & anchor on-chain" (disabled when no file, `!canTransact`, or running). State: `step: AnchorStep|null`, `error`, `result`. Step labels: hashing "Hashing file (keccak256)…", uploading "Uploading to IPFS…", signing "Confirm the transaction in your wallet…", confirming "Waiting for Sepolia confirmation…", saving "Saving proof to your application…". On `anchorPortfolio` success set `result`, call `onAnchored(result.application)`; render `Proof anchored` panel with hash, CID link, tx link. On `ProofError`/other, render `error.message` in `role="alert"` and reset `step`. If `application.tx_hash` exists show "Current proof" block (hash, CID gateway link, tx link) above the form; show a note that anchoring again adds a new timestamped proof. Includes a "Back" button calling `onBack`.
  - `VerifyPanel`: fields — wallet address input (default `defaultAddress`, validated with `isAddress`), optional `<select aria-label="Compare against application">` listing apps that have `portfolio_hash` (option label `Company — Role`, value = app id), file input `aria-label="File to verify"`, "Verify" button. Result card: verified → green "✅ Verified — this exact file was anchored on {formatTimestamp(ts)}" + hash; tampered → red "❌ Tampered — this file's hash does not match the anchored proof" showing expected vs actual; not-found → amber "❌ Not found — no proof for this file hash exists for that wallet". Errors from the chain read render in `role="alert"`.
  - App wiring as described under Interfaces.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `feat(frontend): portfolio proof upload and verify panels` + trailer.

---

### Task 7: Notifications panel

**Files:** Create `src/components/NotificationsPanel.tsx`; modify `src/App.tsx`; test `test/NotificationsPanel.test.tsx`.

**Interfaces — Consumes:** `api.getReminders`, `api.dismissReminder`, `formatDate`. **Produces:** `NotificationsPanel({ onOpenApplication(id:number): void })` and `NotificationsBell({ onClick(): void; count: number })`; hook `useReminders()` returning the query (key `['reminders']`, `refetchInterval: 60_000`).

- [ ] **Step 1: Test first** (`// @vitest-environment jsdom`, `vi.mock('../src/lib/api')`): reminders `{ due:[A], overdue:[B] }` → panel shows sections "Due today" (A) and "Overdue" (B) with follow-up dates; clicking "Dismiss" on B calls `api.dismissReminder(B.id)`; clicking the company name calls `onOpenApplication(id)`; empty → "You're all caught up."; error → alert with message.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the panel (list per section, dismiss mutation invalidating `['reminders']` and `['applications']`), the bell button (shows count badge when > 0, `aria-label="Notifications"`), and wire into `App.tsx` header: bell toggles a `showNotifications` card rendered under the header; `onOpenApplication` sets view `{ name: 'form', id }`. Count = `due.length + overdue.length`.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `feat(frontend): reminders notification panel` + trailer.

---

### Task 8: Integration check, docs, final polish

**Files:** Modify `frontend/README.md`, root `README.md`.

- [ ] **Step 1:** `npx vitest run`, `npx tsc --noEmit`, `npm run build` all pass; paste counts in the progress ledger.
- [ ] **Step 2: Live smoke (no wallet needed):** start backend (`cd backend && npm run dev`, port 3001) and frontend (`npm run dev`) in the background; in the built-in browser load `http://localhost:5173`; confirm the connect screen renders and there are no unexpected console errors; confirm `GET http://localhost:3001/nonce` returns CORS headers for origin `http://localhost:5173` (`curl -i -H "Origin: http://localhost:5173" http://localhost:3001/nonce`). Stop both servers. (A real MetaMask + Sepolia + Pinata run is the user's manual demo — document it, don't fake it.)
- [ ] **Step 3: README:** finish `frontend/README.md` with the manual demo script from spec §13 (add application → upload portfolio → see tx hash + timestamp → change one byte → verify fails → re-upload original → verify passes; past follow-up → reminder → dismiss) and prerequisites (MetaMask on Sepolia with test ETH, Pinata JWT, backend running). Update root `README.md` to list the three layers and how to run all of them.
- [ ] **Step 4: Commit and push** — `docs(frontend): README, demo script and run instructions` + trailer; `git push origin master`.
