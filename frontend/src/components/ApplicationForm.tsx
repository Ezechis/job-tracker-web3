import { useState, type FormEvent } from 'react'
import { dateInputToMs, msToDateInput } from '../lib/dates'
import { STATUSES, type Application, type ApplicationInput, type Status } from '../lib/types'

interface Props {
  initial?: Application
  submitting?: boolean
  error?: string | null
  onSubmit: (values: ApplicationInput) => void
  onCancel: () => void
}

// Same limits as the backend's zod schema (backend/src/validation.ts).
const MAX_TEXT = 200
const MAX_NOTES = 5000

interface Errors {
  company?: string
  role?: string
  notes?: string
}

function requiredText(value: string, label: string): string | undefined {
  if (!value) return `${label} is required`
  if (value.length > MAX_TEXT) return `${label} must be ${MAX_TEXT} characters or fewer`
  return undefined
}

export function ApplicationForm({ initial, submitting = false, error = null, onSubmit, onCancel }: Props) {
  const [company, setCompany] = useState(initial?.company ?? '')
  const [role, setRole] = useState(initial?.role ?? '')
  const [status, setStatus] = useState<Status>(initial?.status ?? 'Saved')
  const [appliedDate, setAppliedDate] = useState(msToDateInput(initial?.applied_date))
  const [followUpDate, setFollowUpDate] = useState(msToDateInput(initial?.follow_up_date))
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [errors, setErrors] = useState<Errors>({})

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmedNotes = notes.trim()
    const next: Errors = {
      company: requiredText(company.trim(), 'Company'),
      role: requiredText(role.trim(), 'Role'),
      notes: trimmedNotes.length > MAX_NOTES ? `Notes must be ${MAX_NOTES} characters or fewer` : undefined,
    }
    setErrors(next)
    if (next.company || next.role || next.notes) return
    onSubmit({
      company: company.trim(),
      role: role.trim(),
      status,
      applied_date: dateInputToMs(appliedDate),
      follow_up_date: dateInputToMs(followUpDate),
      notes: trimmedNotes || null,
    })
  }

  return (
    <form className="card form-card" onSubmit={handleSubmit} noValidate>
      <h2>{initial ? 'Edit application' : 'Add application'}</h2>
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      <div className="form-row">
        <div className="field">
          <label htmlFor="app-company">Company</label>
          <input
            id="app-company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            aria-invalid={errors.company ? true : undefined}
            aria-describedby={errors.company ? 'app-company-err' : undefined}
          />
          {errors.company && <span id="app-company-err" className="field-error">{errors.company}</span>}
        </div>
        <div className="field">
          <label htmlFor="app-role">Role</label>
          <input
            id="app-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-invalid={errors.role ? true : undefined}
            aria-describedby={errors.role ? 'app-role-err' : undefined}
          />
          {errors.role && <span id="app-role-err" className="field-error">{errors.role}</span>}
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="app-status">Status</label>
          <select id="app-status" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="app-applied">Applied date</label>
          <input id="app-applied" type="date" value={appliedDate} onChange={(e) => setAppliedDate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="app-followup">Follow-up date</label>
          <input id="app-followup" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="app-notes">Notes</label>
        <textarea
          id="app-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={errors.notes ? 'app-notes-err' : undefined}
        />
        {errors.notes && <span id="app-notes-err" className="field-error">{errors.notes}</span>}
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          Save
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
