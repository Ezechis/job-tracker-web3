# Job Tracker Web3 - Frontend

Vite + React + TypeScript single-page app for the Job Tracker. Users connect a wallet (wagmi + RainbowKit), sign in, track job applications through the backend REST API, and anchor portfolio proofs on-chain via the deployed registry contract (Sepolia).

## Prerequisites

- Node.js 18+ and npm.
- MetaMask (or another injected wallet) switched to the **Sepolia** testnet with a little test ETH for gas.
- A Pinata account and a JWT (pinning scope is enough) to upload portfolio files to IPFS.
- The backend running on port 3001 (see `backend/README.md`; it needs no `.env` for local use).
- `shared/deployment.json` must hold the address and ABI of a `PortfolioRegistry` deployed on Sepolia (`cd contracts && npm run deploy:sepolia` regenerates it).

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
| `VITE_API_BASE_URL` | `http://localhost:3001` | Backend API base URL (trailing slashes stripped). Set this in Vercel to the deployed backend URL for production. |
| `VITE_PINATA_JWT` | empty | Pinata JWT used to pin portfolio files to IPFS from the browser |
| `VITE_SEPOLIA_RPC_URL` | unset (public RPC) | Optional Sepolia JSON-RPC endpoint |
| `VITE_WALLETCONNECT_PROJECT_ID` | `job-tracker-dev` | WalletConnect Cloud project id for RainbowKit |

## Manual demo script

This is the acceptance walkthrough (spec section 13). It needs a real wallet, Sepolia gas and a Pinata JWT, so you run it yourself.

1. Set `VITE_PINATA_JWT` in `frontend/.env`, start the backend and the frontend, open http://localhost:5173.
2. Connect the wallet, approve the network switch to Sepolia if prompted, and sign the SIWE message.
3. Add a job application.
4. Open it and upload a portfolio file. Approve the transaction in the wallet. The app shows the transaction hash and the on-chain timestamp (the proof).
5. Pick the same file again and verify: it passes.
6. Change one byte of a copy of the file and verify it: verification **fails**.
7. Verify the original file again: it **passes**.
8. Edit an application and set its follow-up date to a past day. The reminder appears in the notifications panel. Dismiss it and it disappears.

## Testing status and known limitations

- `npm test` (94 Vitest tests) and `npm run typecheck` cover the logic, components and API client. The wallet, IPFS (Pinata) and on-chain flows are tested with **mocks**; they have not been exercised end-to-end in any automated way. The demo script above is the only end-to-end check, and it is manual.
- An automated smoke check confirmed that the production build succeeds, the dev server renders the connect screen with no unexpected console errors, and the backend sends CORS headers for `http://localhost:5173`. The Reown/WalletConnect 400/403 console errors are expected with the placeholder project id.
- This is a development setup: `npm run dev` against a local backend and Sepolia. There is no production deployment, no hosting config and no backend upload proxy.
- The production bundle is a single large chunk (about 890 kB, over the 500 kB Vite warning). It builds fine; code splitting is not done.
- The production build is slow on low-end machines (about 6 minutes on the development machine).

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

## Theming

The UI uses plain CSS custom properties (`src/styles/tokens.css`) with a light default and a dark theme set via `data-theme` on `<html>`. The header toggle persists the choice in `localStorage` (`jt.theme`); first load follows `prefers-color-scheme`. The RainbowKit modal keeps its default theme.
