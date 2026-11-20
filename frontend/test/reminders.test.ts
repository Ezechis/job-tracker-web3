import { describe, it, expect } from 'vitest'
import { reminderFlag } from '../src/lib/reminders'
import type { Application } from '../src/lib/types'

const base: Application = {
  id: 1, user_address: '0x1', company: 'A', role: 'B', status: 'Applied',
  applied_date: null, follow_up_date: null, reminder_dismissed: false, notes: null,
  portfolio_cid: null, portfolio_hash: null, tx_hash: null, created_at: 0, updated_at: 0,
}
const now = Date.UTC(2026, 10, 20, 12)

describe('reminderFlag', () => {
  it('is null without a follow-up date', () => expect(reminderFlag(base, now)).toBeNull())
  it('is due for today', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 20) }, now)).toBe('due'))
  it('is overdue for a past day', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 19) }, now)).toBe('overdue'))
  it('is null for a future day', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 21) }, now)).toBeNull())
  it('is null once dismissed', () =>
    expect(reminderFlag({ ...base, follow_up_date: Date.UTC(2026, 10, 1), reminder_dismissed: true }, now)).toBeNull())
})
