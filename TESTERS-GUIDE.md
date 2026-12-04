# Job Tracker Web3 — Tester's Guide

Welcome, and thank you for testing! This guide walks you through the whole thing from
scratch. **You do not need to know anything about crypto, blockchain, or coding.** If you
can install a browser extension and click buttons, you can do this. It takes about
**15–20 minutes** the first time, and **everything is free** — no real money is ever
involved.

The live app is here:

### 🔗 https://job-tracker-web3.vercel.app

Read the one-minute "What is this?" below, then follow the steps in order.

---

## 1. What is this, in plain English?

It's a **job-application tracker** (like a to-do list for jobs you're applying to) with one
special power: it can **prove your portfolio or résumé hasn't been secretly changed**.

Think of it like a **tamper-proof wax seal** on an envelope. When you upload your résumé,
the app creates a unique "fingerprint" of that exact file and stamps it onto a public,
permanent record (the Ethereum blockchain) with the date and time. Later, anyone can check
a file against that stamp:

- If it's the **same file** → ✅ it matches the seal.
- If **even one character changed** → ❌ the seal is broken.

So you could tell an employer, *"Here's proof this is the exact résumé I had on this date,
untouched."* That's the whole idea.

**You'll be testing three things:**
1. **Connect** — logging in with a crypto wallet (instead of email/password).
2. **Track** — adding job applications and moving them along.
3. **Prove** — stamping a file on the blockchain and verifying it.

---

## 2. Before you start (please read)

You'll need:
- A **laptop or desktop computer**.
- **Google Chrome** — ⚠️ **this matters.** Please use *normal* Chrome, **not** Safari,
  Brave, Firefox, or an Incognito/Private window. Those block a cookie the app needs to
  keep you signed in, and you'll get bounced back to the login screen. Chrome (normal
  window) works perfectly.
- About **15–20 minutes** for first-time setup.

You will **not** need:
- Any real money. Everything runs on a free "practice" network called **Sepolia**, where
  the coins have **zero real-world value**.
- A credit card, an email sign-up for the app, or any coding.

> **A note on speed:** the app runs on a free server that "goes to sleep" when nobody's
> using it. So the **very first time you open it (or after a quiet period), it can take
> 30–60 seconds to load.** That's normal — just wait, and refresh once if needed. After
> it wakes up, it's fast.

---

## PART A — Set up your wallet (one time, ~10 min)

A "wallet" is how you log into this app — there's **no email or password**. We'll use the
most common one, **MetaMask**. It's a free browser extension.

> **Why a wallet instead of a password?** Your wallet acts as your identity. Logging in is
> done by clicking "Sign" in a popup — no password to forget or leak.

### Step A1 — Install MetaMask

1. In Chrome, go to **https://metamask.io/download**.
2. Click **Install MetaMask for Chrome** → **Add to Chrome** → **Add extension**.
3. When it's added, click the **puzzle-piece icon** (top-right of Chrome) and **pin**
   MetaMask (click the pin 📌) so you can always see the little fox icon.

### Step A2 — Create a wallet

1. Click the **MetaMask fox icon** → **Get started** → **Create a new wallet**.
2. Agree to the terms, then **create a password** (this unlocks MetaMask on your computer).
3. MetaMask shows a **Secret Recovery Phrase** (12 words).
   - ⚠️ **Never share these 12 words with anyone, or type them into any website.** No
     legitimate site will ever ask for them.
   - For *this testing*, you can create a **brand-new wallet just for testing** and not
     worry — there's nothing valuable in it. But still, keep the phrase private.
4. Confirm the phrase when asked, and finish. You now have a wallet. 🦊

### Step A3 — Switch to the "Sepolia" test network

The app runs on **Sepolia**, a free practice version of Ethereum.

1. Open MetaMask (click the fox).
2. Click the **network name at the top** (it probably says "Ethereum Mainnet").
3. Turn on **"Show test networks"** if you see a toggle. (If you don't see test networks:
   click the ⋮ menu → **Settings → Advanced → Show test networks → ON**, then reopen the
   network list.)
4. Select **Sepolia** (sometimes "Sepolia test network"). The network name at the top
   should now say **Sepolia**.

### Step A4 — Get free test coins (needed only for the "Prove" step)

Stamping a file on the blockchain costs a **tiny "gas" fee**, paid in **test ETH** — which
is **free**. Let's grab some.

1. In MetaMask (on **Sepolia**), click your **account name/address at the top** to copy
   your wallet address (it looks like `0x1234…abcd`).
2. Open a **faucet** (a site that gives out free test coins). Any of these work:
   - **https://cloud.google.com/application/web3/faucet/ethereum/sepolia** (Google's)
   - or **https://sepoliafaucet.com**
3. **Paste your wallet address**, complete any "I'm not a robot" step, and request the
   coins (usually 0.05 test ETH).
4. Wait about a minute, then check MetaMask (on Sepolia) — you should see a small balance.

> You only need this for **Step B4 (Prove)**. Connecting, signing in, and adding job
> applications cost **nothing** and need no coins.

**Setup done!** You now have a wallet, on the right network, with some free test coins. 🎉

---

## PART B — Use the app (~10 min)

Open **https://job-tracker-web3.vercel.app** in Chrome. (Remember: first load can take up
to a minute while the server wakes up.)

### Step B1 — Connect your wallet

1. Click **Connect Wallet** (top-right or in the middle of the landing page).
2. Choose **MetaMask**.
3. A MetaMask popup asks to connect → click **Connect**.

If MetaMask asks to switch to the Sepolia network, click **Approve/Switch**.

### Step B2 — Sign in

1. Click **Sign in**.
2. MetaMask shows a **Signature request** (it says "Sign-in" with the site name).
3. Click **Sign**.
   - ⚠️ This is **not a payment** — it's a free signature that proves you own the wallet.
     It costs **nothing** and moves no coins.
4. You should land on the **Dashboard**. ✅ You're in!

### Step B3 — Add a job application (the "Track" feature)

1. Click **Add application**.
2. Fill in a **company** and **role** (e.g. "Chowdeck" / "Senior Data Engineer"), pick a
   **status** (Saved, Applied, Interviewing, Offer, Rejected), and optionally some dates.
3. Save. It appears in your list with a coloured status badge.
4. Try **changing the status** on the row.
5. Now **refresh the page** (F5). Your application should **still be there** — it's saved
   in the cloud, tied to your wallet. ✅

### Step B4 — Prove a portfolio file (the headline feature)

> This step uses your free test coins (Step A4). Make sure MetaMask is on **Sepolia** and
> has a small balance.

1. Pick any file to use as your "portfolio" — a **PDF résumé**, an image, anything.
2. On one of your applications, click **Proof**.
3. Click **Choose File** and select your file.
4. Click **Hash & anchor on-chain**. The app will:
   - **fingerprint** the file (a unique code for its exact contents),
   - **upload** the file to decentralised storage (IPFS),
   - then **MetaMask pops up** asking you to confirm a transaction.
5. Click **Confirm** in MetaMask. (The gas fee is a tiny amount of your free test ETH.)
6. Wait **15–60 seconds** for it to confirm. You'll see a **transaction hash** and a
   **timestamp** — that's your proof, now permanently on the blockchain. ✅

> **If you see "IPFS upload failed" instead:** the file-upload service is still being
> finished by the project owner. Everything *else* works — just let the owner know you hit
> this, and skip to Step B6.

### Step B5 — Verify a file (see the tamper-proofing in action)

1. Go to the **Verify** tab (top of the app).
2. Choose the **exact same file** you just anchored → **Verify**.
   → You should see **✅ Verified**, with the date/time it was anchored.
3. Now make a **copy** of that file and change something tiny (edit one character in the
   document — changing the *contents*, not just the name). Save the copy.
4. **Verify** the changed copy.
   → You should see **❌ Tampered / not found**.

That contrast — same file passes, changed file fails — is the whole point of the app. 🔐

### Step B6 — Reminders (the "Notification" feature)

1. **Edit** one of your applications and set its **follow-up date** to a day **in the
   past**.
2. A **reminder** should appear (look for the bell/notification icon or a flag on the row).
3. **Dismiss** it — it goes away.

### Step B7 — Bonus: theme + mobile

- Click the **sun/moon icon** (top bar) to switch **light/dark** mode.
- Make your browser window **narrow**, or open the app **on your phone's browser** — the
  layout should adapt nicely.

---

## 3. Troubleshooting (if something breaks)

| What you see | What to do |
|---|---|
| Page stuck "Loading…" or "Cannot reach the server" | The free server is waking up. Wait up to a minute and **refresh**. |
| You sign in, but it bounces back to the login screen | You're on **Safari, Brave, Firefox, or Incognito** — they block the login cookie. Use a **normal Chrome window**. |
| A "Wrong network" banner, or sign-in won't start | Open MetaMask and switch to the **Sepolia** network. |
| Transaction fails / "insufficient funds" on the Proof step | Your wallet needs **test ETH**. Get some free from the faucet (Step A4), make sure you're on **Sepolia**. |
| "IPFS upload failed" on the Proof step | The upload service is still being set up by the owner — report it; the rest of the app works. |
| MetaMask popup didn't appear | Click the **MetaMask fox icon** to see pending requests, or try the action again. |
| Verify says "not found" for a file you anchored | Make sure it's the **exact same file** (same contents), and that you're checking with the **same wallet** that anchored it. |

---

## 4. Frequently asked questions

**Is any of this real money?** No. It's a **test network** with **test coins** that have
**no value**. You can't spend or lose anything real.

**Is it safe to connect my wallet?** Yes, for a test wallet. The app only ever asks you to
**sign in** and **anchor proofs** — it can't take anything. ⚠️ Just never share your
**12-word Secret Recovery Phrase** with anyone or any website, ever.

**Do I need to install anything besides MetaMask?** No.

**Why does the first load take so long?** The free server sleeps when idle and takes
30–60s to wake. After that it's quick.

**Can I use my phone?** You can use MetaMask's built-in browser on mobile, but **desktop
Chrome is the smoothest** experience for testing.

**Why MetaMask / why a wallet at all?** It's how the "prove your file on the blockchain"
feature works, and it means no passwords to manage.

---

## 5. What to tell us (your feedback helps!)

After you've tried it, please let the team know:

1. **Did sign-in work?** (Connect → Sign → reached the Dashboard?)
2. **Did your data stick** after you refreshed the page?
3. **Did Proof + Verify work?** (Same file passed, changed file failed?)
4. **Anything confusing, slow, or broken?** Screenshots are hugely helpful.
5. **How did it look** — the design, and on mobile?

Thank you for testing — this really helps. 🙌
