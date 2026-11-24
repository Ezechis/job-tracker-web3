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
   - Optional: `VITE_WALLETCONNECT_PROJECT_ID` (only needed for the WalletConnect option; MetaMask works without it)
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
| Vercel build fails on `shared/deployment.json` | In Vercel Project Settings > General, enable "Include source files outside of the Root Directory in the Build Step" and redeploy. |
| Changed an env var on Vercel but nothing changed | Vercel bakes `VITE_*` values in at build time: Deployments → **Redeploy**. |

## Updating later
Push to `master` — Render and Vercel redeploy automatically.
