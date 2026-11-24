# Job Tracker Frontend Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Theming + visual polish of the existing React frontend (light/dark, indigo accent, explanatory landing hero + "How it works" strip) with zero functional change.

**Architecture:** Plain CSS custom-property design system split into `src/styles/{tokens,base,components}.css` imported from `src/index.css`. Theme = `data-theme` attribute on `<html>`, managed by a tiny `theme.ts` + `ThemeToggle` component. Components keep logic/props; only classNames/markup wrappers change. Existing Vitest tests query by role/text, so DOM *text* and roles must stay stable.

**Tech Stack:** React 18, Vite, TypeScript, Vitest + Testing Library, wagmi/RainbowKit. No Tailwind / UI libs.

Spec: `C:\Users\Ezeking\Grok\docs\superpowers\specs\2026-11-24-job-tracker-frontend-redesign-design.md`
Work dir: `C:\Users\Ezeking\Grok\job-tracker-web3\frontend` (branch `master`). Edit only `frontend/` (+ this plan under `docs/plans/`).

## Global Constraints

- NO changes to component logic, props, state, routes, API calls, wallet/SIWE/IPFS/on-chain flows. Presentation only.
- No Tailwind / component library. Plain CSS custom properties only.
- The 94 existing Vitest tests must pass (`cd frontend && npm test`); `npm run build` (tsc + vite build, ~6 min — let it finish) must be clean. Only allowed test edits: update an assertion on literal landing copy the redesign intentionally changed; adding NEW tests (theme) is fine.
- Keep DOM text/roles stable: tests rely on `getByText('Globex')`, `getByText('Overdue')` (single match), `findByText(/No applications yet/)`, `getByRole('button',{name:'Connect Wallet'})` (exactly one — the ConnectButton is mocked), `'Sign in with Ethereum'`, `'Anchored'` link, `.badge` element existing, `'Current proof'`, `/Switch to Sepolia/`, `Retry`, `aria-label="Notifications"`, `data-testid="notifications-count"`.
- Tokens exact — Light: `--bg:#f8fafc --surface:#ffffff --surface-2:#f1f5f9 --border:#e2e8f0 --text:#0f172a --text-muted:#64748b --primary:#4f46e5 --primary-hover:#4338ca --primary-contrast:#ffffff --focus:rgba(79,70,229,0.45) --shadow-sm:0 1px 2px rgba(15,23,42,.06) --shadow-md:0 4px 16px rgba(15,23,42,.10)`. Dark (`:root[data-theme="dark"]`): `--bg:#0b1120 --surface:#111827 --surface-2:#0f172a --border:#243244 --text:#e8edf5 --text-muted:#94a3b8 --primary:#6366f1 --primary-hover:#818cf8 --primary-contrast:#ffffff --focus:rgba(129,140,248,0.5) --shadow-sm:0 1px 2px rgba(0,0,0,.4) --shadow-md:0 6px 20px rgba(0,0,0,.45)`.
- Semantic: status Saved #64748b · Applied #2563eb · Interviewing #d97706 · Offer #16a34a · Rejected #dc2626; verify verified #16a34a / tampered #dc2626 / not-found #d97706; feedback success #16a34a error #dc2626 warning #d97706 info #2563eb.
- Type: Inter (Google Fonts) fallback `system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; scale 12/14/16/18/24/32/40px; line-height 1.5 body / 1.2 headings. Spacing 4/8/12/16/24/32/48. Radius sm 6, base 10, lg 16, full 999.
- Theme: light default; dark toggle; persisted in `localStorage` key `jt.theme`; respect `prefers-color-scheme` on first load; ALL storage access in try/catch.
- A11y: visible `:focus-visible` ring using `--focus`; color never the only signal; AA contrast both themes; toggle has accessible label; layout works at 360px.
- Commit messages end with trailing line: `Co-Authored-By: Claude Opus 4.8 <noreply＠anthropic.com>` (copy that line exactly, including the full-width ＠).
- Environment notes: Windows; Bash tool = Git Bash. A GateGuard hook blocks the first Bash command / each new-file Write until you state one sentence of facts (request + what it does + nothing existing serves it) — state it, retry the same op. An RTK hook may rewrite Bash commands; if told to re-issue the shown command, do so once.
- After each task: `cd frontend && npm test` → all 94 (+ new) pass; then commit and `git push origin master`.

## File Structure

- Create `frontend/src/theme.ts` — `getInitialTheme`, `applyTheme`, `saveTheme`, `Theme` type.
- Create `frontend/src/components/ThemeToggle.tsx` — sun/moon button.
- Create `frontend/src/components/Landing.tsx` — hero + "How it works" strip (presentational; receives `children` = the ConnectButton + callouts).
- Create `frontend/src/components/Skeleton.tsx` — `Skeleton`, `ListSkeleton` presentational helpers.
- Create `frontend/src/styles/tokens.css`, `base.css`, `components.css`; `index.css` becomes `@import` aggregator.
- Create `frontend/test/theme.test.ts`.
- Modify `frontend/index.html`, `src/main.tsx` (apply theme before render), `src/App.tsx`, `ConnectGate.tsx`, `Dashboard.tsx`, `ApplicationForm.tsx`, `ProofPanel.tsx`, `VerifyPanel.tsx`, `NotificationsPanel.tsx`, `StatusBadge.tsx`, `NetworkBanner.tsx`.

---

### Task 1: Design tokens, base styles, Inter font, theme module + toggle

**Files:** Create `src/theme.ts`, `src/components/ThemeToggle.tsx`, `src/styles/tokens.css`, `src/styles/base.css`, `test/theme.test.ts`; Modify `index.html`, `src/index.css`, `src/main.tsx`.

**Interfaces — Produces:** `export type Theme = 'light'|'dark'`; `getInitialTheme(): Theme`; `applyTheme(t: Theme): void`; `saveTheme(t: Theme): void`; `<ThemeToggle />` (no props). CSS available to later tasks: tokens above plus `--radius-sm/--radius/--radius-lg/--radius-full`, `--space-1..7` (4,8,12,16,24,32,48), `--fs-xs..--fs-3xl` (12,14,16,18,24,32,40), `--c-saved/applied/interviewing/offer/rejected`, `--c-success/error/warning/info`, `.sr-only`.

- [ ] **Step 1: Failing test** `frontend/test/theme.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, getInitialTheme, saveTheme } from '../src/theme'

function mockMatchMedia(dark: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: dark && q.includes('dark'), media: q }))
}

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    mockMatchMedia(false)
  })

  it('defaults to light when nothing saved and OS is light', () => {
    expect(getInitialTheme()).toBe('light')
  })
  it('follows prefers-color-scheme on first load', () => {
    mockMatchMedia(true)
    expect(getInitialTheme()).toBe('dark')
  })
  it('prefers the saved choice over the OS', () => {
    mockMatchMedia(true)
    localStorage.setItem('jt.theme', 'light')
    expect(getInitialTheme()).toBe('light')
  })
  it('ignores garbage saved values', () => {
    localStorage.setItem('jt.theme', 'purple')
    expect(getInitialTheme()).toBe('light')
  })
  it('applyTheme sets data-theme on <html>', () => {
    applyTheme('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
  it('saveTheme persists and survives a throwing localStorage', () => {
    saveTheme('dark')
    expect(localStorage.getItem('jt.theme')).toBe('dark')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => saveTheme('light')).not.toThrow()
    vi.restoreAllMocks()
  })
  it('getInitialTheme survives a throwing localStorage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(getInitialTheme()).toBe('light')
    vi.restoreAllMocks()
  })
})
```

- [ ] **Step 2:** `cd frontend && npx vitest run test/theme.test.ts` → FAIL (module missing).
- [ ] **Step 3: `src/theme.ts`**

```ts
export type Theme = 'light' | 'dark'
const KEY = 'jt.theme'

export function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* storage unavailable — fall through to OS preference */
  }
  try {
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark'
  } catch {
    /* ignore */
  }
  return 'light'
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme)
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* storage unavailable — theme just won't persist */
  }
}
```

- [ ] **Step 4: `src/components/ThemeToggle.tsx`**

```tsx
import { useState } from 'react'
import { applyTheme, getInitialTheme, saveTheme, type Theme } from '../theme'

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => {
    const attr = document.documentElement.getAttribute('data-theme')
    return attr === 'dark' || attr === 'light' ? attr : getInitialTheme()
  })
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  function toggle() {
    applyTheme(next)
    saveTheme(next)
    setTheme(next)
  }
  return (
    <button type="button" className="btn btn-icon" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      {theme === 'dark' ? (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  )
}
```

- [ ] **Step 5: `src/styles/tokens.css`**

```css
:root {
  --bg: #f8fafc; --surface: #ffffff; --surface-2: #f1f5f9; --border: #e2e8f0;
  --text: #0f172a; --text-muted: #64748b;
  --primary: #4f46e5; --primary-hover: #4338ca; --primary-contrast: #ffffff;
  --focus: rgba(79, 70, 229, 0.45);
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);
  --shadow-md: 0 4px 16px rgba(15, 23, 42, 0.1);

  --c-saved: #64748b; --c-applied: #2563eb; --c-interviewing: #d97706; --c-offer: #16a34a; --c-rejected: #dc2626;
  --c-success: #16a34a; --c-error: #dc2626; --c-warning: #d97706; --c-info: #2563eb;

  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px; --space-7: 48px;
  --fs-xs: 12px; --fs-sm: 14px; --fs-md: 16px; --fs-lg: 18px; --fs-xl: 24px; --fs-2xl: 32px; --fs-3xl: 40px;
  --radius-sm: 6px; --radius: 10px; --radius-lg: 16px; --radius-full: 999px;
  --font: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  color-scheme: light;
}

:root[data-theme='dark'] {
  --bg: #0b1120; --surface: #111827; --surface-2: #0f172a; --border: #243244;
  --text: #e8edf5; --text-muted: #94a3b8;
  --primary: #6366f1; --primary-hover: #818cf8; --primary-contrast: #ffffff;
  --focus: rgba(129, 140, 248, 0.5);
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.4);
  --shadow-md: 0 6px 20px rgba(0, 0, 0, 0.45);
  color-scheme: dark;
}
```

(Contrast note: if `.btn-primary` fails AA in dark, make its font-weight 600/700 — do not change token values.)

- [ ] **Step 6: `src/styles/base.css`**

```css
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0; background: var(--bg); color: var(--text);
  font-family: var(--font); font-size: var(--fs-md); line-height: 1.5;
}
h1, h2, h3 { line-height: 1.2; margin: 0 0 var(--space-2); font-weight: 700; letter-spacing: -0.01em; }
h1 { font-size: var(--fs-2xl); } h2 { font-size: var(--fs-xl); } h3 { font-size: var(--fs-lg); }
p { margin: 0 0 var(--space-3); }
a { color: var(--primary); text-underline-offset: 2px; }
a:hover { color: var(--primary-hover); }
:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; box-shadow: 0 0 0 4px var(--focus); border-radius: var(--radius-sm); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
.muted { color: var(--text-muted); }
.mono { font-family: ui-monospace, 'SF Mono', Consolas, monospace; font-size: var(--fs-sm); word-break: break-all; }
.container { max-width: 1040px; margin: 0 auto; padding: var(--space-4); }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }
```

- [ ] **Step 7:** `src/index.css`: put `@import './styles/tokens.css'; @import './styles/base.css';` at the very top and DELETE the old `:root{…}` block, `* {box-sizing}`, `body`, `h1,h2,h3`, `a`, `.container`, `.muted`, `.mono` rules (now in base). Remaining old rules still use old var names, so append to `tokens.css` a TEMPORARY alias block (removed in Task 7): `:root{--muted:var(--text-muted);--primary-text:var(--primary-contrast);--danger:var(--c-error);--warn-bg:#fff4e0;--warn-text:#8a5300;--error-bg:#ffe8e8;--error-text:#a51d1d;--ok-bg:#e6f6ea;--ok-text:#1e6b34}`.
- [ ] **Step 8: `index.html`** — in `<head>` add:
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
<meta name="color-scheme" content="light dark" />
```
- [ ] **Step 9: `src/main.tsx`** — add `import { applyTheme, getInitialTheme } from './theme'` and call `applyTheme(getInitialTheme())` immediately before `createRoot(...)`.
- [ ] **Step 10:** `npx vitest run test/theme.test.ts` → PASS; `npm test` → 94 + 7 pass; `npx tsc --noEmit` clean.
- [ ] **Step 11: Commit** `feat(frontend): design tokens, base styles, Inter font, theme module` (+ trailer), `git push origin master`.

---

### Task 2: Top bar, brand mark, theme toggle, nav tabs, buttons, banners

**Files:** Modify `src/App.tsx` (header markup only), `src/components/NetworkBanner.tsx` (classNames only, if needed), create `src/styles/components.css` (import from index.css after base), `src/index.css` (remove superseded `.app-header/.header-row/.app-title/.header-actions/.tabs/.btn*/.alert*/.card/.section-head/.form-actions` rules).

**Interfaces — Consumes:** `ThemeToggle` (Task 1). **Produces:** shared classes `.btn .btn-primary .btn-danger .btn-icon .btn-lg`, `.alert .alert-error .alert-warn .alert-ok .alert-info`, `.card`, `.section-head`, `.form-actions`, `.tabs`, `.brand`.

- [ ] **Step 1:** Create `src/styles/components.css` with:

```css
/* Buttons */
.btn { font: inherit; font-size: var(--fs-sm); font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2);
  padding: 8px 16px; min-height: 38px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--surface); color: var(--text); cursor: pointer;
  box-shadow: var(--shadow-sm); transition: background .15s, border-color .15s, transform .05s; }
.btn:hover:not(:disabled) { background: var(--surface-2); border-color: var(--text-muted); }
.btn:active:not(:disabled) { transform: translateY(1px); }
.btn:disabled { opacity: .55; cursor: not-allowed; }
.btn-primary { background: var(--primary); border-color: var(--primary); color: var(--primary-contrast); }
.btn-primary:hover:not(:disabled) { background: var(--primary-hover); border-color: var(--primary-hover); }
.btn-danger { background: var(--c-error); border-color: var(--c-error); color: #fff; }
.btn-danger:hover:not(:disabled) { background: #b91c1c; border-color: #b91c1c; }
.btn-icon { padding: 0; width: 38px; }
.btn-lg { min-height: 46px; padding: 12px 24px; font-size: var(--fs-md); }

/* Alerts / banners */
.alert { display: block; padding: var(--space-3) var(--space-4); margin: var(--space-3) 0; border-radius: var(--radius);
  border: 1px solid var(--border); border-left-width: 4px; background: var(--surface-2); color: var(--text); font-size: var(--fs-sm); }
.alert p:last-child { margin-bottom: 0; }
.alert-error { --a: var(--c-error); } .alert-warn { --a: var(--c-warning); } .alert-ok { --a: var(--c-success); } .alert-info { --a: var(--c-info); }
.alert-error, .alert-warn, .alert-ok, .alert-info { border-color: var(--a); background: color-mix(in srgb, var(--a) 10%, var(--surface)); }

/* Card + layout helpers */
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: var(--space-5); margin: var(--space-4) 0; box-shadow: var(--shadow-sm); }
.section-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-4); }
.section-head h2, .section-head h3 { margin: 0; }
.form-actions { display: flex; gap: var(--space-2); flex-wrap: wrap; }

/* Top bar */
.app-header { position: sticky; top: 0; z-index: 20; background: color-mix(in srgb, var(--surface) 88%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border); }
.header-row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; padding-block: var(--space-3); }
.brand { display: inline-flex; align-items: center; gap: var(--space-2); font-weight: 700; font-size: var(--fs-lg); color: var(--text); }
.brand svg { color: var(--primary); }
.header-actions { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }

/* Tabs */
.tabs { display: inline-flex; gap: var(--space-1); padding: var(--space-1); margin-bottom: var(--space-4); background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius); }
.tabs .btn { border-color: transparent; background: transparent; box-shadow: none; }
.tabs .btn-primary { background: var(--primary); color: var(--primary-contrast); box-shadow: var(--shadow-sm); }
```

- [ ] **Step 2:** `src/index.css`: add `@import './styles/components.css';` after base import; delete the superseded old rules listed above.
- [ ] **Step 3: `App.tsx`** — import `ThemeToggle`. Replace `<strong className="app-title">Job Tracker Web3</strong>` with:

```tsx
<span className="brand">
  <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="7" width="18" height="13" rx="3" />
    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M9 13.5l2 2 4-4" />
  </svg>
  Job Tracker Web3
</span>
```
Add `<ThemeToggle />` as the FIRST child of `.header-actions`. Do not touch any logic.
- [ ] **Step 4:** `npm test` (94+7 pass). Visual check: `npm run dev`, open in the browser pane, toggle theme, screenshot header in both themes.
- [ ] **Step 5: Commit** `feat(frontend): redesigned top bar, theme toggle, buttons and banners`, push.

---

### Task 3: Landing hero + "How it works" + sign-in screen

**Files:** Create `src/components/Landing.tsx`; Modify `src/components/ConnectGate.tsx` (markup only), `src/styles/components.css` (append).

**Interfaces — Produces:** `export function Landing({ children }: { children: ReactNode })` renders hero (children in the CTA slot) + steps strip. **Consumes:** existing `ConnectGate` hooks unchanged.

- [ ] **Step 1: `Landing.tsx`**

```tsx
import type { ReactNode } from 'react'

const STEPS = [
  { title: 'Connect', body: 'Sign in with your Ethereum wallet. No password, no sign-up.',
    icon: <path d="M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7zm0 0V6a2 2 0 0 1 2-2h11M17 13.5h.01" /> },
  { title: 'Track', body: 'Add job applications and move them through your pipeline.',
    icon: <path d="M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01" /> },
  { title: 'Prove', body: "Upload your portfolio; its fingerprint is anchored on-chain, so anyone can verify it hasn't changed.",
    icon: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zm-3 9l2 2 4-4" /> },
]

export function Landing({ children }: { children: ReactNode }) {
  return (
    <div className="landing">
      <section className="hero">
        <h1>Track your job hunt. Prove your portfolio.</h1>
        <p className="hero-sub">
          Anchor a tamper-proof fingerprint of your portfolio on Ethereum — no password, just your wallet.
        </p>
        <div className="hero-cta">{children}</div>
      </section>
      <section className="how" aria-labelledby="how-title">
        <h2 id="how-title" className="how-title">How it works</h2>
        <ol className="how-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="how-step">
              <span className="how-icon" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{s.icon}</svg>
              </span>
              <h3><span className="how-num">{i + 1}.</span> {s.title}</h3>
              <p className="muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
```

- [ ] **Step 2: `ConnectGate.tsx`** — import `Landing`. Disconnected branch becomes (keep the existing alert JSX/links/`notice` block, moved INSIDE Landing's children, keep exactly ONE `<ConnectButton />`):

```tsx
return (
  <Landing>
    <ConnectButton />
    {/* existing hasBrowserWallet() alert, className → "alert alert-info", unchanged text/link */}
    {/* existing notice alert, unchanged */}
  </Landing>
)
```
Drop the old `<h1>Job Tracker</h1>` + intro `<p>` (replaced by hero copy; confirm with grep that no test asserts them). Anonymous branch: keep text/buttons/roles, wrapper becomes `<section className="container"><div className="card signin-card">…</div></section>`. Loading branch: `<p className="container muted">Loading…</p>`.
- [ ] **Step 3:** append to `components.css`:

```css
.landing { padding-block: var(--space-6); }
.hero { text-align: center; max-width: 720px; margin: 0 auto; padding: var(--space-6) var(--space-4);
  background: radial-gradient(ellipse at top, color-mix(in srgb, var(--primary) 12%, transparent), transparent 70%); border-radius: var(--radius-lg); }
.hero h1 { font-size: clamp(28px, 6vw, var(--fs-3xl)); margin-bottom: var(--space-3); }
.hero-sub { font-size: var(--fs-lg); color: var(--text-muted); max-width: 560px; margin: 0 auto var(--space-5); }
.hero-cta { display: flex; flex-direction: column; align-items: center; gap: var(--space-3); }
.hero-cta .alert { max-width: 560px; text-align: left; }
.how { margin-top: var(--space-6); }
.how-title { text-align: center; font-size: var(--fs-lg); color: var(--text-muted); text-transform: uppercase; letter-spacing: .08em; margin-bottom: var(--space-4); }
.how-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-4); }
.how-step { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: var(--space-5); box-shadow: var(--shadow-sm); }
.how-step h3 { margin-top: var(--space-3); } .how-step p { margin: 0; }
.how-num { color: var(--primary); }
.how-icon { display: inline-flex; width: 44px; height: 44px; align-items: center; justify-content: center; border-radius: var(--radius); background: color-mix(in srgb, var(--primary) 12%, var(--surface)); color: var(--primary); }
.signin-card { max-width: 480px; margin: var(--space-6) auto; text-align: center; }
```

- [ ] **Step 4:** `npm test` — ConnectGate tests must still pass (only one "Connect Wallet" button). If a test asserts removed copy, update ONLY that assertion.
- [ ] **Step 5:** Visual check both themes at 1280px and 360px (`mcp__Claude_Browser__resize_window`), hero + 3 cards legible. Commit `feat(frontend): landing hero and How it works strip`, push.

---

### Task 4: Dashboard — responsive table/cards, status badges, reminder pills, skeleton, empty state

**Files:** Create `src/components/Skeleton.tsx`; Modify `Dashboard.tsx` (classNames/markup only), `StatusBadge.tsx`, `src/styles/components.css`.

**Constraints:** keep `<table>` structure and all text (`Overdue`, `Due today`, `Anchored`, `—`, `Retry`, `No applications yet — add your first one.`); keep `.badge` class. Mobile: CSS stacks rows into cards via `td::before{content:attr(data-label)}`, so add `data-label` to each `<td>`.

- [ ] **Step 1: `Skeleton.tsx`**

```tsx
export function Skeleton({ height = 16, width = '100%' }: { height?: number; width?: number | string }) {
  return <span className="skeleton" style={{ height, width }} aria-hidden="true" />
}

export function ListSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-busy="true" className="list-skeleton">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-row"><Skeleton width="30%" /><Skeleton width="18%" /><Skeleton width="22%" /></div>
      ))}
    </div>
  )
}
```
- [ ] **Step 2: `Dashboard.tsx`** — `if (query.isPending) return <ListSkeleton label="Loading applications…" />` (text preserved). Empty state: wrap in `<div className="empty-state">` with an aria-hidden inline SVG icon above the existing `<p className="muted">No applications yet — add your first one.</p>`; do NOT add a second "Add application" button (tests use a single-match role query). Add `data-label` to every `<td>` ("Company / Role", "Status", "Applied", "Follow-up", "Proof", "Actions"). Replace flag spans: `<span className="pill pill-overdue">Overdue</span>` / `<span className="pill pill-due">Due today</span>`. Keep the status `<select>` + `StatusBadge`.
- [ ] **Step 3: `StatusBadge.tsx`** — `<span className={`badge badge-${status}`}><span className="badge-dot" aria-hidden="true" />{status}</span>`.
- [ ] **Step 4: CSS** (delete old `.badge*`, `table`, `th/td`, `.table-wrap`, `.row-actions`, `td select.badge` rules from index.css):

```css
.badge { display: inline-flex; align-items: center; gap: 6px; padding: 2px 10px; border-radius: var(--radius-full); font-size: var(--fs-xs); font-weight: 600;
  color: var(--s); background: color-mix(in srgb, var(--s) 14%, var(--surface)); border: 1px solid color-mix(in srgb, var(--s) 30%, transparent); }
.badge-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--s); }
.badge-Saved { --s: var(--c-saved); } .badge-Applied { --s: var(--c-applied); } .badge-Interviewing { --s: var(--c-interviewing); }
.badge-Offer { --s: var(--c-offer); } .badge-Rejected { --s: var(--c-rejected); }
:root[data-theme='dark'] .badge { color: color-mix(in srgb, var(--s) 70%, white); }
td select.badge { appearance: auto; font: inherit; font-size: var(--fs-xs); cursor: pointer; background: var(--surface); color: var(--text); border: 1px solid var(--border); }

.pill { display: inline-block; margin-left: var(--space-2); padding: 1px 8px; border-radius: var(--radius-full); font-size: var(--fs-xs); font-weight: 700; }
.pill-due { color: var(--c-warning); background: color-mix(in srgb, var(--c-warning) 14%, var(--surface)); border: 1px solid color-mix(in srgb, var(--c-warning) 35%, transparent); }
.pill-overdue { color: var(--c-error); background: color-mix(in srgb, var(--c-error) 12%, var(--surface)); border: 1px solid color-mix(in srgb, var(--c-error) 35%, transparent); }
.flag-due { color: var(--c-warning); font-weight: 600; } .flag-overdue { color: var(--c-error); font-weight: 600; }

.table-wrap { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); vertical-align: middle; }
th { font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: .05em; color: var(--text-muted); background: var(--surface-2); }
tbody tr:last-child td { border-bottom: 0; } tbody tr:hover { background: var(--surface-2); }
.row-actions { display: flex; gap: var(--space-2); flex-wrap: wrap; } .row-actions .btn { min-height: 32px; padding: 4px 12px; }

.skeleton { display: block; border-radius: var(--radius-sm); background: linear-gradient(90deg, var(--surface-2) 25%, var(--border) 50%, var(--surface-2) 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }
@keyframes shimmer { to { background-position: -200% 0; } }
.list-skeleton { display: grid; gap: var(--space-3); } .skeleton-row { display: flex; gap: var(--space-4); padding: var(--space-4); background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.empty-state { text-align: center; padding: var(--space-7) var(--space-4); background: var(--surface); border: 1px dashed var(--border); border-radius: var(--radius-lg); }

@media (max-width: 720px) {
  table, thead, tbody, tr, td { display: block; width: 100%; }
  thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
  tbody tr { padding: var(--space-3) 0; border-bottom: 1px solid var(--border); }
  td { border: 0; padding: var(--space-2) var(--space-4); display: flex; justify-content: space-between; gap: var(--space-3); }
  td::before { content: attr(data-label); font-size: var(--fs-xs); font-weight: 600; text-transform: uppercase; color: var(--text-muted); flex-shrink: 0; }
}
```
- [ ] **Step 5:** `npm test` (Dashboard tests: `.badge` exists, single 'Overdue' match). Visual check light/dark, 1280 and 360px. Commit `feat(frontend): polished dashboard, badges, pills, skeletons`, push.

---

### Task 5: Application form + notifications panel

**Files:** Modify `ApplicationForm.tsx`, `NotificationsPanel.tsx` (classNames/ids only), `src/styles/components.css`.

- [ ] **Step 1:** Form: keep markup/logic; form becomes `<form className="card form-card">`; inputs add `aria-invalid={errors.X ? true : undefined}` and error spans get ids (`app-company-err` etc.) with matching `aria-describedby` on the input (only when an error shows). No logic edits.
- [ ] **Step 2:** Notifications: panel keeps `card notif-panel`; empty text "You're all caught up." unchanged; loading `<p>Loading reminders…</p>` → `<ListSkeleton label="Loading reminders…" rows={2} />` (import from `./Skeleton`).
- [ ] **Step 3: CSS** (delete superseded `.field*`, `.form-row`, `.notif*`, `.link-btn` from index.css):

```css
.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: var(--space-4); }
.field label, .field > span:first-child { font-weight: 600; font-size: var(--fs-sm); }
.field input, .field select, .field textarea { font: inherit; font-size: var(--fs-md); padding: 10px 12px; min-height: 42px; border: 1px solid var(--border); border-radius: var(--radius);
  background: var(--surface); color: var(--text); transition: border-color .15s, box-shadow .15s; }
.field input:hover, .field select:hover, .field textarea:hover { border-color: var(--text-muted); }
.field input:focus-visible, .field select:focus-visible, .field textarea:focus-visible { border-color: var(--primary); }
.field input[aria-invalid='true'] { border-color: var(--c-error); }
.field textarea { min-height: 112px; resize: vertical; }
.field-error { color: var(--c-error); font-size: var(--fs-sm); font-weight: 500; }
.form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0 var(--space-4); }
.form-card { max-width: 760px; }

.btn[aria-label='Notifications'] { position: relative; gap: 6px; }
.notif-count { background: var(--c-error); color: #fff; border-radius: var(--radius-full); padding: 0 6px; min-width: 18px; text-align: center; font-size: var(--fs-xs); font-weight: 700; line-height: 18px; }
.notif-panel { margin-top: var(--space-3); } .notif-panel h2 { font-size: var(--fs-lg); }
.notif-panel h3 { margin: var(--space-4) 0 var(--space-2); font-size: var(--fs-sm); text-transform: uppercase; letter-spacing: .05em; }
.notif-list { list-style: none; margin: 0; padding: 0; }
.notif-item { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-3) 0; border-top: 1px solid var(--border); flex-wrap: wrap; }
.link-btn { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: var(--primary); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
```
- [ ] **Step 4:** `npm test` (ApplicationForm + NotificationsPanel suites). Visual check. Commit `feat(frontend): styled form and notifications`, push.

---

### Task 6: Proof stepper + success banner; Verify result banners

**Files:** Modify `ProofPanel.tsx`, `VerifyPanel.tsx` (markup/classNames; no logic), `components.css`.

- [ ] **Step 1: ProofPanel** — keep the existing `<p className="alert" role="status">{STEP_LABELS[...]}</p>` EXACTLY. Add above it (same `running && step &&` block, in a fragment) a decorative stepper:

```tsx
const STEP_ORDER = ['hashing', 'uploading', 'signing', 'confirming', 'saving'] as const
const STEP_SHORT = { hashing: 'Hash', uploading: 'Upload', signing: 'Sign', confirming: 'Confirm', saving: 'Save' } as const
// …
<ol className="stepper" aria-hidden="true">
  {STEP_ORDER.map((s, i) => {
    const cur = STEP_ORDER.indexOf(step as (typeof STEP_ORDER)[number])
    return (
      <li key={s} className={i < cur ? 'is-done' : i === cur ? 'is-active' : ''}>
        <span className="stepper-dot">{i < cur ? '✓' : i + 1}</span>
        <span className="stepper-label">{STEP_SHORT[s]}</span>
      </li>
    )
  })}
</ol>
```
Success wrapper → `alert alert-ok proof-success` (keep `<strong>Proof anchored</strong>` + `ProofDetails`). If any `getByText` in tests collides with the short labels, rename the labels (e.g. "1 · Hash") — never edit tests.
- [ ] **Step 2: VerifyPanel** — keep all text. Classes: verified `alert alert-ok verify-result`, tampered `alert alert-error verify-result`, not-found `alert alert-warn verify-result`; first `<p>` in each gets `className="verify-headline"`. File inputs get `className="file-input"` (ProofPanel's too).
- [ ] **Step 3: CSS**

```css
.stepper { list-style: none; display: flex; gap: var(--space-2); padding: 0; margin: var(--space-4) 0 var(--space-2); flex-wrap: wrap; }
.stepper li { display: flex; align-items: center; gap: 6px; color: var(--text-muted); font-size: var(--fs-sm); }
.stepper li:not(:last-child)::after { content: ''; width: 20px; height: 2px; background: var(--border); margin-left: 4px; }
.stepper-dot { display: inline-flex; width: 24px; height: 24px; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid var(--border); font-size: var(--fs-xs); font-weight: 700; }
.stepper .is-active { color: var(--text); font-weight: 600; } .stepper .is-active .stepper-dot { border-color: var(--primary); color: var(--primary); box-shadow: 0 0 0 4px var(--focus); }
.stepper .is-done .stepper-dot { background: var(--c-success); border-color: var(--c-success); color: #fff; } .stepper .is-done::after { background: var(--c-success); }
.proof-success { border-left-width: 6px; } .proof-success strong { display: block; font-size: var(--fs-lg); margin-bottom: var(--space-2); }
dl { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-1) var(--space-4); margin: var(--space-3) 0 0; } dt { font-weight: 600; color: var(--text-muted); } dd { margin: 0; min-width: 0; }
.verify-result { font-size: var(--fs-md); } .verify-headline { font-weight: 700; font-size: var(--fs-lg); }
.file-input { font: inherit; padding: var(--space-2); border: 1px dashed var(--border); border-radius: var(--radius); background: var(--surface-2); }
.file-input::file-selector-button { font: inherit; font-weight: 600; margin-right: var(--space-3); padding: 6px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface); color: var(--text); cursor: pointer; }
@media (max-width: 480px) { dl { grid-template-columns: 1fr; } }
```
- [ ] **Step 4:** `npm test`; visual check (do not commit temporary preview code). Commit `feat(frontend): proof stepper and verify banners`, push.

---

### Task 7: Global polish, cleanup, contrast & responsive audit

**Files:** `src/index.css`, `src/styles/*.css`, `frontend/README.md` (one short "Theming" paragraph).

- [ ] **Step 1:** Remove the temporary alias block from `tokens.css`; fix any remaining uses (`grep -rn "var(--muted\|--primary-text\|--danger\|--warn-\|--error-\|--ok-" src`). `index.css` should contain only `@import`s. Keep each CSS file < 800 lines.
- [ ] **Step 2:** RainbowKit modal keeps its default theme (out of scope). At 360px verify no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`) in both themes on the landing page; header actions wrap.
- [ ] **Step 3:** Contrast audit (muted text, badges, primary button, alerts) in both themes; fix at component level (e.g. darken badge text with `color-mix(... black)` in light) — never change spec token values.
- [ ] **Step 4:** Keyboard pass: Tab through landing + header; every control shows the focus ring.
- [ ] **Step 5:** `npm test` (all pass) and `npm run build` (clean; wait ~6 min). Commit `chore(frontend): remove legacy css aliases, polish and a11y pass`, push.

---

### Task 8: Final whole-branch review & fixes

- [ ] Dispatch a fresh reviewer over `git diff <base>..HEAD -- frontend` against the spec (tokens exact, files, a11y, non-goals: `.tsx` diffs show only className/markup/import changes). Fix Critical/Important findings; re-run `npm test` + `npm run build`; commit, push; report.
