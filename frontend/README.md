# Job Tracker Web3 - Frontend

Vite + React + TypeScript single-page app for the Job Tracker. Users connect a wallet (wagmi + RainbowKit), sign in, track job applications through the backend REST API, and anchor portfolio proofs on-chain via the deployed registry contract (Sepolia).

## Run

Start the backend first (`cd backend && npm run dev`, listens on port 3001), then:

```bash
cd frontend && npm install && npm run dev
```

The dev server runs at http://localhost:5173.

## Environment

Create `frontend/.env` yourself with plain `KEY=value` lines. It is not committed (git-ignored).

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:3001` | Backend API base URL (trailing slashes stripped) |
| `VITE_PINATA_JWT` | empty | Pinata JWT used to pin portfolio files to IPFS from the browser |
| `VITE_SEPOLIA_RPC_URL` | unset (public RPC) | Optional Sepolia JSON-RPC endpoint |
| `VITE_WALLETCONNECT_PROJECT_ID` | `job-tracker-dev` | WalletConnect Cloud project id for RainbowKit |

## Security note

A client-side Pinata JWT is exposed in the browser bundle: anyone who opens the site can extract it. That is acceptable for this testnet class project. The production hardening is a backend upload proxy that holds the JWT server-side. Until then, use a JWT scoped to pinning only, and rotate it if it leaks.

## Sign-in (SIWE)

Sign-in follows the SIWE (EIP-4361) flow but uses viem's built-in `viem/siwe` helpers rather than the `siwe` npm package, so no extra dependency is needed.

## Scripts

- `npm run dev` - start the Vite dev server
- `npm run build` - typecheck, then production build
- `npm run preview` - serve the production build
- `npm run typecheck` - `tsc --noEmit`
- `npm test` - run the Vitest suite once

## Tests

```bash
npm test
```
