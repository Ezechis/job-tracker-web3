# Job Application Tracker (Web3)

TalentsCode Web3 — W9. A job-application tracker with on-chain, tamper-proof
portfolio provenance. Users sign in with their wallet, track applications, and
anchor a hash of their portfolio file on Sepolia so anyone can later check that
a file has not been altered.

**New here?** See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the big picture — the three
layers, the on-chain/off-chain split, and the portfolio proof/verify data flow.

## Layers

| Folder | What it is | Docs |
|--------|------------|------|
| `contracts/` | Solidity `PortfolioRegistry` (Hardhat, deployed to Sepolia) | tests: `npm test` |
| `backend/` | Express + SQLite (libSQL/Turso) REST API with SIWE wallet auth | `backend/README.md` |
| `frontend/` | Vite + React + wagmi/RainbowKit single-page app | `frontend/README.md` |
| `shared/` | Generated `deployment.json` (contract address + ABI) read by the frontend | |

Design spec: `../docs/superpowers/specs/2026-11-19-job-tracker-web3-design.md`.

## Run everything locally

Prerequisites: Node.js 18+, MetaMask on Sepolia with test ETH, and a Pinata JWT.

```bash
# 1. Contracts (only needed to test, or to redeploy and regenerate shared/deployment.json)
cd contracts && npm install
npm test
# npm run deploy:sepolia   # needs a funded key and RPC URL in contracts/.env (not committed)

# 2. Backend (port 3001, no .env needed locally)
cd ../backend && npm install
npm run dev

# 3. Frontend (port 5173) - in a second terminal
cd frontend && npm install
# create frontend/.env with VITE_PINATA_JWT=... (see frontend/README.md)
npm run dev
```

Then open http://localhost:5173 and follow the manual demo script in
`frontend/README.md`.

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

## Testing status

Each layer has its own automated tests (`npm test` in `contracts/`, `backend/`
and `frontend/`). The frontend's wallet, IPFS and on-chain flows are unit-tested
with mocks; they are **not** exercised end-to-end by any automated test. The full
flow (MetaMask + Sepolia + Pinata) is verified by running the manual demo script.

## Known limitations

- Free backend sleeps after ~15 min idle (30–60 s first request); browsers that block third-party cookies can't keep a session.
- The Pinata JWT lives in the browser bundle (testnet class project). See the
  security note in `frontend/README.md`.
- Backend nonces are in memory, so run a single backend process.
