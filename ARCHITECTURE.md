# Architecture Overview

**Job Application Tracker (Web3)** — a job-application tracker whose distinguishing
feature is **tamper-proof portfolio provenance**: your portfolio file is pinned to
IPFS and a hash of it is anchored on the Ethereum **Sepolia** testnet, so anyone can
later prove the file existed at a point in time and has not been altered.

## The guiding principle

> **On-chain for immutable proof. Off-chain for everything that changes.**

The blockchain stores *only* a `keccak256` hash + IPFS CID + timestamp — data that must
never change. Everything mutable (application status, notes, reminders) lives in a normal
database where edits are instant and free. This split is the core design decision.

## The three layers

```
            ┌──────────────────────────────────────────────────────────┐
            │                      FRONTEND (browser)                   │
            │        React + Vite + wagmi/viem + RainbowKit             │
            │                                                           │
            │   Connect → Sign-In With Ethereum → Dashboard             │
            │   Upload portfolio · Prove on-chain · Verify · Reminders  │
            └───────┬───────────────────┬──────────────────────┬───────┘
                    │                   │                      │
          (1) REST, cookie-auth │  (2) file upload │   (3) wallet signs tx + reads
                    │                   │                      │
                    ▼                   ▼                      ▼
        ┌───────────────────┐  ┌────────────────┐   ┌────────────────────────┐
        │     BACKEND       │  │   IPFS / Pinata │   │   Sepolia blockchain    │
        │ Express + SQLite  │  │  (file storage) │   │  PortfolioRegistry.sol  │
        │ SIWE auth (JWT)   │  └────────────────┘   │  (hash + cid + time)    │
        │ Applications CRUD │                        └────────────────────────┘
        │ Reminders API     │                                   ▲
        └───────────────────┘                                   │
                                          shared/deployment.json │ (address + ABI)
                                          ───────────────────────┘
```

| Layer | Stack | Responsibility |
|-------|-------|----------------|
| **`contracts/`** | Solidity `^0.8.24`, Hardhat | `PortfolioRegistry` — stores per-user proofs (hash, CID, timestamp); `storeProof` / `getProofs` / `proofCount` / `verify`. Deployed to Sepolia. |
| **`backend/`** | Express, `@libsql/client` (SQLite locally, Turso in production), `siwe`, JWT, zod | SIWE login (nonce → verify → httpOnly cookie); applications CRUD scoped to the wallet; the reminders / "Notification API". Never touches the chain. |
| **`frontend/`** | React, Vite, TypeScript, wagmi v2, viem, RainbowKit | The whole UI. Talks to the backend (records), IPFS (upload), and the chain (proof tx + verify reads) directly via MetaMask. |
| **`shared/`** | generated JSON | `deployment.json` — the deployed contract address + ABI, the handoff the frontend consumes. |

## Who talks to whom

- **Frontend → Backend** — REST over `fetch(..., { credentials: 'include' })`; the session is an httpOnly cookie, so the browser never holds a token.
- **Frontend → IPFS (Pinata)** — the browser uploads the file and gets back a CID.
- **Frontend → Blockchain** — MetaMask signs the `storeProof` transaction and serves read-only `verify` calls. **The backend never touches the chain.**

## Authentication — Sign-In With Ethereum (no passwords)

```
Wallet connect (RainbowKit)
   → GET /nonce                     (backend issues a one-time nonce)
   → user signs a SIWE message      (MetaMask, EIP-4361)
   → POST /login {message,signature}(backend verifies, sets httpOnly JWT cookie)
   → every /api/* call is scoped to the wallet address in the JWT
```

The wallet **is** the identity. No email, no password. Switching or disconnecting the
wallet clears the session and cached data so one wallet never sees another's records.

## The hero flow — anchor & verify a portfolio

**Anchor** (`frontend/src/lib/proof.ts` → `anchorPortfolio`):

```
pick file
  → keccak256(file bytes)                       [viem]
  → upload file to IPFS                          → CID        [Pinata]
  → storeProof(hash, cid) via MetaMask           → tx         [Sepolia]
  → WAIT for the tx to confirm on-chain
  → only then PATCH the application with {cid, hash, txHash}   [backend]
```

Each step has its own error so a failure is attributable, and the backend is updated
**only after** the transaction is confirmed — a rejected or reverted tx never leaves
stale metadata behind.

**Verify** (`verifyPortfolio`):

```
re-select the file → re-hash → contract verify(user, hash)
  → match  → ✅ verified, with the on-chain timestamp
  → differ → ❌ tampered
  → none   → not found
```

## Build & test status

- **Contracts:** 7 Hardhat tests. Deployed to Sepolia at
  `0x9AC8E1fbdEF0Ae11b8d377B79ec450770BC365e3`.
- **Backend:** 88 tests (Vitest + supertest) — SIWE auth, CRUD ownership, reminder
  computation, validation.
- **Frontend:** 101 tests (Vitest), `tsc` + production build clean. Wallet / IPFS /
  on-chain calls are unit-tested with mocks; the full MetaMask→Sepolia→Pinata path is
  checked via the manual demo script in `frontend/README.md`.

## Running it

See the root [`README.md`](README.md) (all three layers) and
[`frontend/README.md`](frontend/README.md) (env vars + the manual demo script). In short:
backend on `:3001` (no `.env` needed locally), frontend on `:5173`, plus MetaMask on
Sepolia and a Pinata JWT for the upload step.

## Accepted trade-offs (testnet class project)

- The `verify` / `getProofs` on-chain scan grows per user (fine at this scale; documented
  non-goal).
- The Pinata JWT is client-side (exposed in the bundle). Production hardening is a backend
  upload proxy that holds the JWT server-side.
- In-app reminders only (no email). Single backend process (in-memory nonces).
