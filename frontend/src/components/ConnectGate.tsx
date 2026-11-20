import type { ReactNode } from 'react'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useAccount } from 'wagmi'
import { useAuth } from '../hooks/AuthContext'

const hasBrowserWallet = () => typeof (window as { ethereum?: unknown }).ethereum !== 'undefined'

export function ConnectGate({ children }: { children: ReactNode }) {
  const { isConnected, status: walletStatus } = useAccount()
  const { status, busy, error, notice, signIn } = useAuth()

  if (status === 'checking' || walletStatus === 'connecting' || walletStatus === 'reconnecting') {
    return <p className="container">Loading…</p>
  }

  if (!isConnected) {
    return (
      <section className="container card">
        <h1>Job Tracker</h1>
        <p>Track your job applications and anchor tamper-proof portfolio proofs on Sepolia. Connect a wallet to begin.</p>
        <ConnectButton />
        {!hasBrowserWallet() && (
          <p className="alert alert-warn">
            No browser wallet detected — install MetaMask (
            <a href="https://metamask.io/download/" target="_blank" rel="noreferrer">
              https://metamask.io/download/
            </a>
            ) to use proof features.
          </p>
        )}
        {notice && (
          <p className="alert alert-warn" role="alert">
            {notice}
          </p>
        )}
      </section>
    )
  }

  if (status === 'anonymous') {
    return (
      <section className="container card">
        <h1>Sign in</h1>
        <p>Sign a message with your wallet to prove you own this address. No transaction, no gas.</p>
        <button className="btn btn-primary" disabled={busy} onClick={() => void signIn()}>
          Sign in with Ethereum
        </button>
        {(error || notice) && (
          <p className={`alert ${error ? 'alert-error' : 'alert-warn'}`} role="alert">
            {error ?? notice}
          </p>
        )}
        <div style={{ marginTop: '1rem' }}>
          <ConnectButton />
        </div>
      </section>
    )
  }

  return <>{children}</>
}
