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
