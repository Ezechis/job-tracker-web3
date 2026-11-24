import { Router } from 'express'
import type { InValue } from '@libsql/client'
import { all, get, run, type Db } from './db'
import { asyncHandler } from './async-handler'
import { callerAddress } from './auth'
import {
  createApplicationSchema,
  updateApplicationSchema,
  validateBody,
  parseId,
  type CreateApplicationInput,
  type UpdateApplicationInput,
  type Status,
} from './validation'

export interface ApplicationRow {
  id: number
  user_address: string
  company: string
  role: string
  status: Status
  applied_date: number | null
  follow_up_date: number | null
  reminder_dismissed: number
  notes: string | null
  portfolio_cid: string | null
  portfolio_hash: string | null
  tx_hash: string | null
  created_at: number
  updated_at: number
}

export type Application = Omit<ApplicationRow, 'reminder_dismissed'> & { reminder_dismissed: boolean }

export function toApplication(row: ApplicationRow): Application {
  return { ...row, reminder_dismissed: row.reminder_dismissed === 1 }
}

// Column whitelist for the dynamic UPDATE — column names never come from user input.
const UPDATABLE = [
  'company',
  'role',
  'status',
  'applied_date',
  'follow_up_date',
  'notes',
  'portfolio_cid',
  'portfolio_hash',
  'tx_hash',
] as const

interface Deps {
  db: Db
  now: () => number
}

const badId = { error: 'Invalid request', details: [{ path: 'id', message: 'Invalid id' }] }

export function applicationsRouter({ db, now }: Deps): Router {
  const router = Router()

  const findOwned = (id: number, address: string) =>
    get<ApplicationRow>(db, 'SELECT * FROM applications WHERE id = ? AND user_address = ?', [id, address])

  router.get('/', asyncHandler(async (_req, res) => {
    const rows = await all<ApplicationRow>(
      db,
      'SELECT * FROM applications WHERE user_address = ? ORDER BY created_at DESC, id DESC',
      [callerAddress(res)],
    )
    res.json(rows.map(toApplication))
  }))

  router.post('/', validateBody(createApplicationSchema), asyncHandler(async (req, res) => {
    const input = req.body as CreateApplicationInput
    const t = now()
    const info = await run(
      db,
      `INSERT INTO applications
         (user_address, company, role, status, applied_date, follow_up_date, notes,
          portfolio_cid, portfolio_hash, tx_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        callerAddress(res), input.company, input.role, input.status,
        input.applied_date ?? null, input.follow_up_date ?? null, input.notes ?? null,
        input.portfolio_cid ?? null, input.portfolio_hash ?? null, input.tx_hash ?? null, t, t,
      ],
    )
    const row = (await findOwned(info.lastInsertRowid, callerAddress(res)))!
    res.status(201).json(toApplication(row))
  }))

  router.patch('/:id', (req, res, next) => {
    // Validate the id first so a bad id is 400 regardless of body.
    if (parseId(req.params.id) === null) {
      res.status(400).json(badId)
      return
    }
    next()
  }, validateBody(updateApplicationSchema), asyncHandler(async (req, res) => {
    const id = parseId(req.params.id)!
    const input = req.body as UpdateApplicationInput
    const columns = UPDATABLE.filter((c) => input[c] !== undefined)
    const sets = columns.map((c) => `${c} = ?`)
    const values: InValue[] = columns.map((c) => input[c] as InValue)
    if (input.follow_up_date !== undefined) sets.push('reminder_dismissed = 0')
    sets.push('updated_at = ?')
    values.push(now(), id, callerAddress(res))

    const info = await run(db, `UPDATE applications SET ${sets.join(', ')} WHERE id = ? AND user_address = ?`, values)
    if (info.changes === 0) {
      res.status(404).json({ error: 'Application not found' })
      return
    }
    res.json(toApplication((await findOwned(id, callerAddress(res)))!))
  }))

  router.delete('/:id', asyncHandler(async (req, res) => {
    const id = parseId(req.params.id)
    if (id === null) {
      res.status(400).json(badId)
      return
    }
    const info = await run(db, 'DELETE FROM applications WHERE id = ? AND user_address = ?', [id, callerAddress(res)])
    if (info.changes === 0) {
      res.status(404).json({ error: 'Application not found' })
      return
    }
    res.status(204).end()
  }))

  return router
}
