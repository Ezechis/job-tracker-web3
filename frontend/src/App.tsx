import { useState } from 'react'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { ConnectGate } from './components/ConnectGate'
import { NetworkBanner } from './components/NetworkBanner'
import { useAuth } from './hooks/AuthContext'

export type View = { name: 'dashboard' } | { name: 'form'; id?: number } | { name: 'proof'; id: number } | { name: 'verify' }

function ViewBody({ view }: { view: View }) {
  switch (view.name) {
    case 'dashboard':
      return <p>Dashboard coming soon.</p>
    case 'form':
      return <p>{view.id === undefined ? 'New application form' : `Edit application #${view.id}`} coming soon.</p>
    case 'proof':
      return <p>Proof panel for application #{view.id} coming soon.</p>
    case 'verify':
      return <p>Verify panel coming soon.</p>
  }
}

export default function App() {
  const { status, signOut } = useAuth()
  const [view, setView] = useState<View>({ name: 'dashboard' })
  const authenticated = status === 'authenticated'
  const onVerify = view.name === 'verify'

  return (
    <>
      <header className="app-header">
        <div className="container header-row">
          <strong className="app-title">Job Tracker Web3</strong>
          <div className="header-actions">
            {authenticated && <span data-slot="notifications" />}
            <ConnectButton showBalance={false} />
            {authenticated && (
              <button className="btn" onClick={() => void signOut()}>
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="container">
        <NetworkBanner />
        <ConnectGate>
          <nav className="tabs" aria-label="Main">
            <button
              className={`btn${!onVerify ? ' btn-primary' : ''}`}
              aria-current={!onVerify ? 'page' : undefined}
              onClick={() => setView({ name: 'dashboard' })}
            >
              Dashboard
            </button>
            <button
              className={`btn${onVerify ? ' btn-primary' : ''}`}
              aria-current={onVerify ? 'page' : undefined}
              onClick={() => setView({ name: 'verify' })}
            >
              Verify
            </button>
          </nav>
          <ViewBody view={view} />
        </ConnectGate>
      </main>
    </>
  )
}
