import { describe, it, expect } from 'vitest'
import { openDb, all, get, run } from '../src/db'

describe('openDb', () => {
  it('creates users and applications tables', async () => {
    const db = await openDb(':memory:')
    const rows = await all<{ name: string }>(
      db,
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    expect(rows.map((r) => r.name)).toEqual(['applications', 'users'])
  })

  it('enforces the user_address foreign key on the in-memory connection', async () => {
    const db = await openDb(':memory:')
    await expect(
      run(db, "INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)"),
    ).rejects.toThrow(/FOREIGN KEY/)
  })

  it("defaults status to 'Saved' and reminder_dismissed to 0", async () => {
    const db = await openDb(':memory:')
    await run(db, "INSERT INTO users (address, created_at) VALUES ('0xabc', 1)")
    await run(db, "INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)")
    expect(await get(db, 'SELECT status, reminder_dismissed FROM applications')).toEqual({
      status: 'Saved',
      reminder_dismissed: 0,
    })
  })

  it('run() reports changes and lastInsertRowid as numbers; get() is undefined when no row', async () => {
    const db = await openDb(':memory:')
    await run(db, "INSERT INTO users (address, created_at) VALUES ('0xabc', 1)")
    const ins = await run(
      db,
      "INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES (?, 'A','B',1,1)",
      ['0xabc'],
    )
    expect(ins).toEqual({ changes: 1, lastInsertRowid: 1 })
    expect(await get(db, 'SELECT * FROM applications WHERE id = ?', [999])).toBeUndefined()
  })
})
