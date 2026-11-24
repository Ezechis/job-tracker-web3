import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { Wallet } from 'ethers'
import { makeTestApp, loginAgent } from './helpers'
import { startOfUtcDay, classifyReminders } from '../src/reminders'
import { toApplication, type ApplicationRow } from '../src/applications'

const NOW = Date.UTC(2026, 10, 19, 15, 0, 0) // 2026-11-19 15:00 UTC
const DAY = 86_400_000
const HOUR = 3_600_000
const TODAY_START = Date.UTC(2026, 10, 19)

function row(id: number, follow_up_date: number | null): ApplicationRow {
  return {
    id,
    user_address: '0xabc',
    company: 'c',
    role: 'r',
    status: 'Applied',
    applied_date: null,
    follow_up_date,
    reminder_dismissed: 0,
    notes: null,
    portfolio_cid: null,
    portfolio_hash: null,
    tx_hash: null,
    created_at: 1,
    updated_at: 1,
  }
}

describe('startOfUtcDay', () => {
  it('floors to 00:00 UTC', () => {
    expect(startOfUtcDay(NOW)).toBe(TODAY_START)
    expect(startOfUtcDay(TODAY_START)).toBe(TODAY_START)
  })
})

describe('classifyReminders (pure)', () => {
  it('splits into due (today) and overdue (before today), sorted ascending', () => {
    const rows = [
      row(1, TODAY_START + 9 * HOUR), // today 09:00 -> due
      row(2, TODAY_START - 1), // 1ms before today -> overdue
      row(3, TODAY_START), // exactly start of today -> due
      row(4, TODAY_START - 3 * DAY), // overdue, earliest
    ]
    const { due, overdue } = classifyReminders(rows, NOW)
    expect(due.map((a) => a.id)).toEqual([3, 1])
    expect(overdue.map((a) => a.id)).toEqual([4, 2])
    expect(due[0]).toEqual(toApplication(rows[2]))
  })
})

async function setup() {
  const t = await makeTestApp()
  t.setNow(NOW)
  const a = await loginAgent(t.app, Wallet.createRandom())
  const b = await loginAgent(t.app, Wallet.createRandom())
  return { ...t, a, b }
}
type Agent = Awaited<ReturnType<typeof loginAgent>>

async function add(agent: Agent, company: string, follow_up_date?: number | null) {
  const res = await agent.post('/api/applications').send({ company, role: 'r', follow_up_date })
  expect(res.status).toBe(201)
  return res.body as { id: number }
}

describe('GET /api/reminders', () => {
  it('requires auth', async () => {
    const { app } = await setup()
    expect((await request(app).get('/api/reminders')).status).toBe(401)
  })

  it('returns due and overdue, excludes future, null, and dismissed', async () => {
    const { a } = await setup()
    await add(a, 'overdue', NOW - DAY)
    await add(a, 'due-today', TODAY_START + 9 * HOUR)
    await add(a, 'later-today', NOW + 3 * HOUR) // after now -> not yet
    await add(a, 'tomorrow', NOW + DAY)
    await add(a, 'no-date', null)
    const dismissed = await add(a, 'dismissed-overdue', NOW - 2 * DAY)
    expect((await a.post(`/api/applications/${dismissed.id}/reminder/dismiss`)).status).toBe(200)

    const res = await a.get('/api/reminders')
    expect(res.status).toBe(200)
    expect(res.body.overdue.map((x: { company: string }) => x.company)).toEqual(['overdue'])
    expect(res.body.due.map((x: { company: string }) => x.company)).toEqual(['due-today'])
  })

  it('only returns the caller’s reminders', async () => {
    const { a, b } = await setup()
    await add(a, 'alice-overdue', NOW - DAY)
    const res = await b.get('/api/reminders')
    expect(res.body).toEqual({ due: [], overdue: [] })
  })
})

describe('POST /api/applications/:id/reminder/dismiss', () => {
  async function withOverdue() {
    const s = await setup()
    const created = await add(s.a, 'x', NOW - DAY)
    return { ...s, created }
  }

  it('dismisses and returns the application with reminder_dismissed true', async () => {
    const { a, created } = await withOverdue()
    const res = await a.post(`/api/applications/${created.id}/reminder/dismiss`)
    expect(res.status).toBe(200)
    expect(res.body.reminder_dismissed).toBe(true)
    expect((await a.get('/api/reminders')).body).toEqual({ due: [], overdue: [] })
  })

  it('404s for another user’s application and leaves it undismissed', async () => {
    const { a, b, created } = await withOverdue()
    expect((await b.post(`/api/applications/${created.id}/reminder/dismiss`)).status).toBe(404)
    expect((await a.get('/api/reminders')).body.overdue).toHaveLength(1)
  })

  it('404 for a nonexistent id, 400 for a bad id', async () => {
    const { a } = await setup()
    expect((await a.post('/api/applications/9999/reminder/dismiss')).status).toBe(404)
    expect((await a.post('/api/applications/abc/reminder/dismiss')).status).toBe(400)
  })

  it('a new follow_up_date re-arms a dismissed reminder', async () => {
    const { a, created } = await withOverdue()
    await a.post(`/api/applications/${created.id}/reminder/dismiss`)
    const patched = await a.patch(`/api/applications/${created.id}`).send({ follow_up_date: NOW - 2 * DAY })
    expect(patched.body.reminder_dismissed).toBe(false)
    expect((await a.get('/api/reminders')).body.overdue).toHaveLength(1)
  })
})

describe('classifyReminders tiebreak', () => {
  it('orders rows with equal follow_up_date by id', () => {
    const t = TODAY_START + HOUR
    const { due } = classifyReminders([row(9, t), row(2, t), row(5, t)], NOW)
    expect(due.map((a) => a.id)).toEqual([2, 5, 9])
  })
})
