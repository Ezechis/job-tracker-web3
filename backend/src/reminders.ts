import { Router } from 'express'
import { all, get, run, type Db } from './db'
import { asyncHandler } from './async-handler'
import { callerAddress } from './auth'
import { toApplication, type Application, type ApplicationRow } from './applications'
import { parseId } from './validation'

const DAY_MS = 86_400_000

export function startOfUtcDay(ms: number): number {
  return ms - (((ms % DAY_MS) + DAY_MS) % DAY_MS)
}

export function classifyReminders(
  rows: ApplicationRow[],
  now: number,
): { due: Application[]; overdue: Application[] } {
  const dayStart = startOfUtcDay(now)
  const sorted = [...rows].sort((x, y) => (x.follow_up_date ?? 0) - (y.follow_up_date ?? 0) || x.id - y.id)
  const due: Application[] = []
  const overdue: Application[] = []
  for (const row of sorted) {
    if (row.follow_up_date === null) continue
    ;(row.follow_up_date >= dayStart ? due : overdue).push(toApplication(row))
  }
  return { due, overdue }
}

interface Deps {
  db: Db
  now: () => number
}

export function remindersRouter({ db, now }: Deps): Router {
  const router = Router()

  router.get('/reminders', asyncHandler(async (_req, res) => {
    const t = now()
    const rows = await all<ApplicationRow>(
      db,
      `SELECT * FROM applications
       WHERE user_address = ?
         AND follow_up_date IS NOT NULL
         AND follow_up_date <= ?
         AND reminder_dismissed = 0`,
      [callerAddress(res), t],
    )
    res.json(classifyReminders(rows, t))
  }))

  router.post('/applications/:id/reminder/dismiss', asyncHandler(async (req, res) => {
    const id = parseId(req.params.id)
    if (id === null) {
      res.status(400).json({ error: 'Invalid request', details: [{ path: 'id', message: 'Invalid id' }] })
      return
    }
    const address = callerAddress(res)
    const info = await run(
      db,
      'UPDATE applications SET reminder_dismissed = 1, updated_at = ? WHERE id = ? AND user_address = ?',
      [now(), id, address],
    )
    if (info.changes === 0) {
      res.status(404).json({ error: 'Application not found' })
      return
    }
    const row = (await get<ApplicationRow>(db, 'SELECT * FROM applications WHERE id = ? AND user_address = ?', [id, address]))!
    res.json(toApplication(row))
  }))

  return router
}
