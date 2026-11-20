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
| `backend/` | Express + SQLite REST API with SIWE wallet auth | `backend/README.md` |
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

## Testing status

Each layer has its own automated tests (`npm test` in `contracts/`, `backend/`
and `frontend/`). The frontend's wallet, IPFS and on-chain flows are unit-tested
with mocks; they are **not** exercised end-to-end by any automated test. The full
flow (MetaMask + Sepolia + Pinata) is verified by running the manual demo script.

## Known limitations

- Development setup only; no production hosting.
- The Pinata JWT lives in the browser bundle (testnet class project). See the
  security note in `frontend/README.md`.
- Backend nonces are in memory, so run a single backend process.
