import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { formatDate } from '../lib/dates'
import type { Application } from '../lib/types'
import { ListSkeleton } from './Skeleton'

const REFETCH_INTERVAL_MS = 60_000

export function useReminders() {
  return useQuery({ queryKey: ['reminders'], queryFn: api.getReminders, refetchInterval: REFETCH_INTERVAL_MS })
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong'
}

export function NotificationsBell({ onClick, count }: { onClick: () => void; count: number }) {
  return (
    <button className="btn" aria-label="Notifications" onClick={onClick}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      {count > 0 && (
        <span className="notif-count" data-testid="notifications-count">
          {count}
        </span>
      )}
    </button>
  )
}

interface SectionProps {
  title: string
  items: Application[]
  flagClass: string
  dismissingId: number | null
  onOpen: (id: number) => void
  onDismiss: (id: number) => void
}

function ReminderSection({ title, items, flagClass, dismissingId, onOpen, onDismiss }: SectionProps) {
  if (items.length === 0) return null
  const headingId = `notif-${title.replace(/\s+/g, '-').toLowerCase()}`
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className={flagClass}>
        {title}
      </h3>
      <ul className="notif-list">
        {items.map((app) => (
          <li key={app.id} className="notif-item">
            <div>
              <button className="link-btn" onClick={() => onOpen(app.id)}>
                {app.company}
              </button>
              <span className="muted"> — {app.role}</span>
              <div className="muted">Follow-up: {formatDate(app.follow_up_date)}</div>
            </div>
            <button className="btn" disabled={dismissingId === app.id} onClick={() => onDismiss(app.id)}>
              Dismiss
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function NotificationsPanel({ onOpenApplication }: { onOpenApplication: (id: number) => void }) {
  const qc = useQueryClient()
  const query = useReminders()
  const dismiss = useMutation({
    mutationFn: (id: number) => api.dismissReminder(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reminders'] })
      void qc.invalidateQueries({ queryKey: ['applications'] })
    },
  })

  let body
  if (query.isPending) {
    body = <ListSkeleton label="Loading reminders…" rows={2} />
  } else if (query.isError) {
    body = (
      <div className="alert alert-error" role="alert">
        {errorMessage(query.error)}
      </div>
    )
  } else if (query.data.due.length === 0 && query.data.overdue.length === 0) {
    body = <p className="muted">You're all caught up.</p>
  } else {
    const dismissingId = dismiss.isPending ? (dismiss.variables ?? null) : null
    body = (
      <>
        {dismiss.error && (
          <div className="alert alert-error" role="alert">
            {errorMessage(dismiss.error)}
          </div>
        )}
        <ReminderSection
          title="Due today"
          items={query.data.due}
          flagClass="flag-due"
          dismissingId={dismissingId}
          onOpen={onOpenApplication}
          onDismiss={(id) => dismiss.mutate(id)}
        />
        <ReminderSection
          title="Overdue"
          items={query.data.overdue}
          flagClass="flag-overdue"
          dismissingId={dismissingId}
          onOpen={onOpenApplication}
          onDismiss={(id) => dismiss.mutate(id)}
        />
      </>
    )
  }

  return (
    <div className="card notif-panel">
      <h2>Reminders</h2>
      {body}
    </div>
  )
}
