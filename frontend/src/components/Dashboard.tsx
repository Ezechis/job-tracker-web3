import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { formatDate } from '../lib/dates'
import { reminderFlag } from '../lib/reminders'
import { STATUSES, type Application, type Status } from '../lib/types'
import { ListSkeleton } from './Skeleton'
import { StatusBadge } from './StatusBadge'

interface Props {
  onAdd: () => void
  onEdit: (id: number) => void
  onProof: (id: number) => void
}

const ETHERSCAN_TX = 'https://sepolia.etherscan.io/tx/'

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong'
}

export function Dashboard({ onAdd, onEdit, onProof }: Props) {
  const qc = useQueryClient()
  const [confirmingId, setConfirmingId] = useState<number | null>(null)
  const query = useQuery({ queryKey: ['applications'], queryFn: api.listApplications })

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['applications'] })
    void qc.invalidateQueries({ queryKey: ['reminders'] })
  }
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: Status }) => api.updateApplication(id, { status }),
    onSuccess: refresh,
  })
  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.deleteApplication(id),
    onSuccess: () => {
      setConfirmingId(null)
      refresh()
    },
  })

  if (query.isPending) return <ListSkeleton label="Loading applications…" />
  if (query.isError) {
    return (
      <div className="alert alert-error" role="alert">
        {errorMessage(query.error)}{' '}
        <button className="btn" onClick={() => void query.refetch()}>
          Retry
        </button>
      </div>
    )
  }

  const apps = query.data
  const mutationError = statusMutation.error ?? deleteMutation.error

  return (
    <section>
      <div className="section-head">
        <h2>Applications</h2>
        <button className="btn btn-primary" onClick={onAdd}>
          Add application
        </button>
      </div>
      {mutationError && (
        <div className="alert alert-error" role="alert">
          {errorMessage(mutationError)}
        </div>
      )}
      {apps.length === 0 ? (
        <div className="empty-state">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="muted">
            <rect x="3" y="7" width="18" height="13" rx="2" />
            <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <path d="M3 13h18" />
          </svg>
          <p className="muted">No applications yet — add your first one.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Company / Role</th>
                <th>Status</th>
                <th>Applied</th>
                <th>Follow-up</th>
                <th>Proof</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((app) => (
                <Row
                  key={app.id}
                  app={app}
                  confirming={confirmingId === app.id}
                  deleting={deleteMutation.isPending}
                  onStatus={(status) => statusMutation.mutate({ id: app.id, status })}
                  onEdit={() => onEdit(app.id)}
                  onProof={() => onProof(app.id)}
                  onAskDelete={() => setConfirmingId(app.id)}
                  onCancelDelete={() => setConfirmingId(null)}
                  onConfirmDelete={() => deleteMutation.mutate(app.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

interface RowProps {
  app: Application
  confirming: boolean
  deleting: boolean
  onStatus: (s: Status) => void
  onEdit: () => void
  onProof: () => void
  onAskDelete: () => void
  onCancelDelete: () => void
  onConfirmDelete: () => void
}

function Row({ app, confirming, deleting, onStatus, onEdit, onProof, onAskDelete, onCancelDelete, onConfirmDelete }: RowProps) {
  const flag = reminderFlag(app, Date.now())
  return (
    <tr>
      <td data-label="Company / Role">
        <strong>{app.company}</strong>
        <div className="muted">{app.role}</div>
      </td>
      <td data-label="Status">
        <StatusBadge status={app.status} />{' '}
        <select
          className={`badge badge-${app.status}`}
          aria-label={`Status for ${app.company}`}
          value={app.status}
          onChange={(e) => onStatus(e.target.value as Status)}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </td>
      <td data-label="Applied">{formatDate(app.applied_date)}</td>
      <td data-label="Follow-up">
        <span>
          {formatDate(app.follow_up_date)}
          {flag === 'overdue' && <span className="pill pill-overdue">Overdue</span>}
          {flag === 'due' && <span className="pill pill-due">Due today</span>}
        </span>
      </td>
      <td data-label="Proof">
        {app.tx_hash ? (
          <a href={`${ETHERSCAN_TX}${app.tx_hash}`} target="_blank" rel="noreferrer">
            Anchored
          </a>
        ) : (
          '—'
        )}
      </td>
      <td data-label="Actions">
        <div className="row-actions">
          <button className="btn" onClick={onEdit}>
            Edit
          </button>
          <button className="btn" onClick={onProof}>
            Proof
          </button>
          {confirming ? (
            <>
              <button className="btn btn-danger" disabled={deleting} onClick={onConfirmDelete}>
                Confirm delete
              </button>
              <button className="btn" onClick={onCancelDelete}>
                Cancel
              </button>
            </>
          ) : (
            <button className="btn" onClick={onAskDelete}>
              Delete
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}
