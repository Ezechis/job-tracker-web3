import { describe, it, expect } from 'vitest'
import { openDb } from '../src/db'

describe('openDb', () => {
  it('creates users and applications tables', () => {
    const db = openDb(':memory:')
    const names = (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all() as { name: string }[]
    ).map((r) => r.name)
    expect(names).toEqual(['applications', 'users'])
  })

  it('enforces the user_address foreign key', () => {
    const db = openDb(':memory:')
    expect(() =>
      db
        .prepare("INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)")
        .run(),
    ).toThrow(/FOREIGN KEY/)
  })

  it("defaults status to 'Saved' and reminder_dismissed to 0", () => {
    const db = openDb(':memory:')
    db.prepare("INSERT INTO users (address, created_at) VALUES ('0xabc', 1)").run()
    db.prepare("INSERT INTO applications (user_address, company, role, created_at, updated_at) VALUES ('0xabc','A','B',1,1)").run()
    const row = db.prepare('SELECT status, reminder_dismissed FROM applications').get() as {
      status: string
      reminder_dismissed: number
    }
    expect(row).toEqual({ status: 'Saved', reminder_dismissed: 0 })
  })
})
