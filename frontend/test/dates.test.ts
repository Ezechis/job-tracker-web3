import { describe, it, expect } from 'vitest'
import { dateInputToMs, msToDateInput, formatDate, formatTimestamp } from '../src/lib/dates'

describe('dates', () => {
  it('converts yyyy-mm-dd to UTC midnight epoch ms and back', () => {
    const ms = dateInputToMs('2026-11-20')
    expect(ms).toBe(Date.UTC(2026, 10, 20))
    expect(msToDateInput(ms)).toBe('2026-11-20')
  })
  it('maps empty/null to null/empty', () => {
    expect(dateInputToMs('')).toBeNull()
    expect(msToDateInput(null)).toBe('')
    expect(formatDate(null)).toBe('—')
    expect(formatDate(Date.UTC(2026, 0, 5))).toBe('2026-01-05')
  })
  it('formats a chain timestamp (seconds, bigint or number) as a non-empty string', () => {
    expect(formatTimestamp(1_700_000_000n)).toBe(formatTimestamp(1_700_000_000))
    expect(formatTimestamp(1_700_000_000n).length).toBeGreaterThan(5)
  })
})
