import { describe, it, expect } from 'vitest'
import {
  STATUSES,
  loginSchema,
  createApplicationSchema,
  updateApplicationSchema,
  parseId,
} from '../src/validation'

const HASH = '0x' + 'ab'.repeat(32)

describe('createApplicationSchema', () => {
  it('accepts minimal input and defaults status to Saved', () => {
    const r = createApplicationSchema.parse({ company: 'Acme', role: 'Engineer' })
    expect(r.status).toBe('Saved')
  })

  it('trims company/role', () => {
    const r = createApplicationSchema.parse({ company: '  Acme ', role: ' Eng ' })
    expect(r.company).toBe('Acme')
    expect(r.role).toBe('Eng')
  })

  it.each(STATUSES)('accepts status %s', (status) => {
    expect(createApplicationSchema.safeParse({ company: 'A', role: 'B', status }).success).toBe(true)
  })

  it('rejects an unknown status', () => {
    expect(createApplicationSchema.safeParse({ company: 'A', role: 'B', status: 'Ghosted' }).success).toBe(false)
  })

  it('rejects empty/whitespace company and missing role', () => {
    expect(createApplicationSchema.safeParse({ company: '   ', role: 'B' }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ company: 'A' }).success).toBe(false)
  })

  it('requires dates to be non-negative integers (epoch ms) or null', () => {
    const base = { company: 'A', role: 'B' }
    expect(createApplicationSchema.safeParse({ ...base, applied_date: 1700000000000 }).success).toBe(true)
    expect(createApplicationSchema.safeParse({ ...base, follow_up_date: null }).success).toBe(true)
    expect(createApplicationSchema.safeParse({ ...base, applied_date: '2026-01-01' }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ ...base, applied_date: 1.5 }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ ...base, applied_date: -1 }).success).toBe(false)
  })

  it('validates portfolio_hash / tx_hash as 0x + 64 hex', () => {
    const base = { company: 'A', role: 'B' }
    expect(createApplicationSchema.safeParse({ ...base, portfolio_hash: HASH, tx_hash: HASH }).success).toBe(true)
    expect(createApplicationSchema.safeParse({ ...base, portfolio_hash: '0x1234' }).success).toBe(false)
    expect(createApplicationSchema.safeParse({ ...base, tx_hash: 'nothex' }).success).toBe(false)
  })

  it('rejects unknown keys (e.g. user_address)', () => {
    expect(createApplicationSchema.safeParse({ company: 'A', role: 'B', user_address: '0x1' }).success).toBe(false)
  })
})

describe('updateApplicationSchema', () => {
  it('accepts a partial update without applying the status default', () => {
    const r = updateApplicationSchema.parse({ notes: 'hi' })
    expect(r).toEqual({ notes: 'hi' })
  })

  it('rejects an empty object', () => {
    expect(updateApplicationSchema.safeParse({}).success).toBe(false)
  })

  it('rejects unknown keys and bad values', () => {
    expect(updateApplicationSchema.safeParse({ id: 5 }).success).toBe(false)
    expect(updateApplicationSchema.safeParse({ status: 'nope' }).success).toBe(false)
  })
})

describe('loginSchema', () => {
  it('requires message and 0x-hex signature', () => {
    expect(loginSchema.safeParse({ message: 'm', signature: '0xabcdef' }).success).toBe(true)
    expect(loginSchema.safeParse({ message: '', signature: '0xabcdef' }).success).toBe(false)
    expect(loginSchema.safeParse({ message: 'm', signature: 'zzz' }).success).toBe(false)
    expect(loginSchema.safeParse({ message: 'm' }).success).toBe(false)
  })
})

describe('parseId', () => {
  it('parses positive integers only', () => {
    expect(parseId('7')).toBe(7)
    expect(parseId('0')).toBeNull()
    expect(parseId('-3')).toBeNull()
    expect(parseId('1.5')).toBeNull()
    expect(parseId('abc')).toBeNull()
  })

  it('is strict about the raw string', () => {
    expect(parseId('12')).toBe(12)
    for (const bad of ['1e2', '0x10', ' 7 ', '7.0', '9007199254740993', '', '07', '+7']) {
      expect(parseId(bad)).toBeNull()
    }
  })
})
