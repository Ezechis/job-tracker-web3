import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { ConnectGate } from './components/ConnectGate'
import { NetworkBanner } from './components/NetworkBanner'
import { useAuth } from './hooks/AuthContext'
import { Dashboard } from './components/Dashboard'
import { ApplicationForm } from './components/ApplicationForm'
import { api } from './lib/api'
import type { ApplicationInput } from './lib/types'

export type View = { name: 'dashboard' } | { name: 'form'; id?: number } | { name: 'proof'; id: number } | { name: 'verify' }

function FormView({ id, onDone }: { id?: number; onDone: () => void }) {
  const qc = useQueryClient()
  const apps = useQuery({ queryKey: ['applications'], queryFn: api.listApplications, enabled: id !== undefined })
  const mutation = useMutation({
    mutationFn: (values: ApplicationInput) =>
      id === undefined ? api.createApplication(values) : api.updateApplication(id, values),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['applications'] })
      void qc.invalidateQueries({ queryKey: ['reminders'] })
      onDone()
    },
  })

  if (id !== undefined) {
    if (apps.isPending) return <p>Loading…</p>
    if (apps.isError) return <p className="alert alert-error">Could not load the application.</p>
  }
  const initial = id === undefined ? undefined : apps.data?.find((a) => a.id === id)
  if (id !== undefined && !initial) return <p className="alert alert-error">Application not found.</p>

  return (
    <ApplicationForm
      initial={initial}
      submitting={mutation.isPending}
      error={mutation.error instanceof Error ? mutation.error.message : null}
      onSubmit={(values) => mutation.mutate(values)}
      onCancel={onDone}
    />
  )
}

function ViewBody({ view, setView }: { view: View; setView: (v: View) => void }) {
  switch (view.name) {
    case 'dashboard':
      return (
        <Dashboard
          onAdd={() => setView({ name: 'form' })}
          onEdit={(id) => setView({ name: 'form', id })}
          onProof={(id) => setView({ name: 'proof', id })}
        />
      )
    case 'form':
      return <FormView key={view.id ?? 'new'} id={view.id} onDone={() => setView({ name: 'dashboard' })} />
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
          <ViewBody view={view} setView={setView} />
        </ConnectGate>
      </main>
    </>
  )
}
