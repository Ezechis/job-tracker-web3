import { describe, expect, it } from 'vitest'
import { changedFields } from '../src/lib/applicationPatch'
import type { Application, ApplicationInput } from '../src/lib/types'

const initial: Application = {
  id: 1,
  user_address: '0xabc',
  company: 'Acme',
  role: 'Engineer',
  status: 'Applied',
  applied_date: Date.UTC(2026, 10, 1),
  follow_up_date: Date.UTC(2026, 10, 9),
  reminder_dismissed: true,
  notes: 'note',
  portfolio_cid: null,
  portfolio_hash: null,
  tx_hash: null,
  created_at: 0,
  updated_at: 0,
}

const unchanged: ApplicationInput = {
  company: 'Acme',
  role: 'Engineer',
  status: 'Applied',
  applied_date: Date.UTC(2026, 10, 1),
  follow_up_date: Date.UTC(2026, 10, 9),
  notes: 'note',
}

describe('changedFields', () => {
  it('returns an empty patch when nothing changed', () => {
    expect(changedFields(initial, unchanged)).toEqual({})
  })

  it('does not resend an unchanged follow_up_date when only notes change', () => {
    const patch = changedFields(initial, { ...unchanged, notes: 'new note' })
    expect(patch).toEqual({ notes: 'new note' })
    expect('follow_up_date' in patch).toBe(false)
  })

  it('treats a stored follow-up time within the same day as unchanged', () => {
    const stored = { ...initial, follow_up_date: Date.UTC(2026, 10, 9, 15, 30) }
    expect('follow_up_date' in changedFields(stored, unchanged)).toBe(false)
  })

  it('sends a changed or cleared follow_up_date', () => {
    expect(changedFields(initial, { ...unchanged, follow_up_date: Date.UTC(2026, 10, 20) })).toEqual({
      follow_up_date: Date.UTC(2026, 10, 20),
    })
    expect(changedFields(initial, { ...unchanged, follow_up_date: null })).toEqual({ follow_up_date: null })
  })

  it('collects every changed field', () => {
    const patch = changedFields(initial, {
      company: 'Globex',
      role: 'Dev',
      status: 'Offer',
      applied_date: null,
      follow_up_date: Date.UTC(2026, 10, 9),
      notes: null,
    })
    expect(patch).toEqual({ company: 'Globex', role: 'Dev', status: 'Offer', applied_date: null, notes: null })
  })
})
