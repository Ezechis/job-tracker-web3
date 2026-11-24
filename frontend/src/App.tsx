import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { ThemeToggle } from './components/ThemeToggle'
import { ConnectGate } from './components/ConnectGate'
import { NetworkBanner, useIsOnSepolia } from './components/NetworkBanner'
import { useAuth } from './hooks/AuthContext'
import { Dashboard } from './components/Dashboard'
import { ApplicationForm } from './components/ApplicationForm'
import { ProofPanel } from './components/ProofPanel'
import { VerifyPanel } from './components/VerifyPanel'
import { NotificationsBell, NotificationsPanel, useReminders } from './components/NotificationsPanel'
import { useProofServices } from './hooks/useProofServices'
import { api } from './lib/api'
import { changedFields } from './lib/applicationPatch'
import type { Application, ApplicationInput, ApplicationPatch } from './lib/types'

type SaveRequest = { kind: 'create'; input: ApplicationInput } | { kind: 'update'; id: number; patch: ApplicationPatch }

export type View = { name: 'dashboard' } | { name: 'form'; id?: number } | { name: 'proof'; id: number } | { name: 'verify' }

function FormView({ id, onDone }: { id?: number; onDone: () => void }) {
  const qc = useQueryClient()
  const apps = useQuery({ queryKey: ['applications'], queryFn: api.listApplications, enabled: id !== undefined })
  const mutation = useMutation({
    mutationFn: (req: SaveRequest) =>
      req.kind === 'create' ? api.createApplication(req.input) : api.updateApplication(req.id, req.patch),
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

  function handleSubmit(values: ApplicationInput) {
    if (!initial) {
      mutation.mutate({ kind: 'create', input: values })
      return
    }
    // PATCH only what changed (see changedFields); nothing changed means no request.
    const patch = changedFields(initial, values)
    if (Object.keys(patch).length === 0) {
      onDone()
      return
    }
    mutation.mutate({ kind: 'update', id: initial.id, patch })
  }

  return (
    <ApplicationForm
      initial={initial}
      submitting={mutation.isPending}
      error={mutation.error instanceof Error ? mutation.error.message : null}
      onSubmit={handleSubmit}
      onCancel={onDone}
    />
  )
}

function ProofView({ id, onBack }: { id: number; onBack: () => void }) {
  const qc = useQueryClient()
  const services = useProofServices()
  const onSepolia = useIsOnSepolia()
  const apps = useQuery({ queryKey: ['applications'], queryFn: api.listApplications })

  if (apps.isPending) return <p>Loading…</p>
  if (apps.isError) return <p className="alert alert-error">Could not load the application.</p>
  const application = apps.data.find((a) => a.id === id)
  if (!application) return <p className="alert alert-error">Application not found.</p>

  function handleAnchored(updated: Application) {
    qc.setQueryData<Application[]>(['applications'], (prev) =>
      prev?.map((a) => (a.id === updated.id ? updated : a)),
    )
    void qc.invalidateQueries({ queryKey: ['applications'] })
  }

  return (
    <ProofPanel
      application={application}
      services={services}
      canTransact={onSepolia}
      onAnchored={handleAnchored}
      onBack={onBack}
    />
  )
}

function VerifyView() {
  const { sessionAddress } = useAuth()
  const services = useProofServices()
  const apps = useQuery({ queryKey: ['applications'], queryFn: api.listApplications })
  return <VerifyPanel services={services} defaultAddress={sessionAddress ?? ''} applications={apps.data ?? []} />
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
      return <ProofView key={view.id} id={view.id} onBack={() => setView({ name: 'dashboard' })} />
    case 'verify':
      return <VerifyView />
  }
}

function HeaderBell({ onClick }: { onClick: () => void }) {
  const reminders = useReminders()
  const count = reminders.data ? reminders.data.due.length + reminders.data.overdue.length : 0
  return <NotificationsBell count={count} onClick={onClick} />
}

export default function App() {
  const { status, signOut } = useAuth()
  const [view, setView] = useState<View>({ name: 'dashboard' })
  const [showNotifications, setShowNotifications] = useState(false)
  const authenticated = status === 'authenticated'
  const onVerify = view.name === 'verify'

  function openApplication(id: number) {
    setShowNotifications(false)
    setView({ name: 'form', id })
  }

  return (
    <>
      <header className="app-header">
        <div className="container header-row">
          <span className="brand">
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="7" width="18" height="13" rx="3" />
              <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <path d="M9 13.5l2 2 4-4" />
            </svg>
            Job Tracker Web3
          </span>
          <div className="header-actions">
            <ThemeToggle />
            {authenticated && <HeaderBell onClick={() => setShowNotifications((v) => !v)} />}
            <ConnectButton showBalance={false} />
            {authenticated && (
              <button className="btn" onClick={() => void signOut()}>
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>
      {authenticated && showNotifications && (
        <div className="container">
          <NotificationsPanel onOpenApplication={openApplication} />
        </div>
      )}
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
