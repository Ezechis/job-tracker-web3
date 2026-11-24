import { createClient, type Client, type InValue } from '@libsql/client'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type Db = Client

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  address     TEXT PRIMARY KEY,
  email       TEXT,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_address       TEXT NOT NULL REFERENCES users(address),
  company            TEXT NOT NULL,
  role               TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'Saved',
  applied_date       INTEGER,
  follow_up_date     INTEGER,
  reminder_dismissed INTEGER NOT NULL DEFAULT 0,
  notes              TEXT,
  portfolio_cid      TEXT,
  portfolio_hash     TEXT,
  tx_hash            TEXT,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
`

/**
 * url: ':memory:' (tests), 'file:./data/tracker.db' (local dev) or 'libsql://…' (Turso).
 * NOTE: never use db.transaction() with ':memory:' — libSQL reopens the connection and the
 * in-memory data is lost. The app does not use transactions.
 */
export async function openDb(url: string, authToken?: string): Promise<Db> {
  if (url.startsWith('file:')) mkdirSync(dirname(url.slice('file:'.length)), { recursive: true })
  const db = createClient({ url, authToken })
  // PRAGMA foreign_keys is per-connection. It is reliably applied for ':memory:' (a single
  // connection, used by tests) but NOT for Turso over HTTPS or pooled file connections, so
  // production does not rely on FK enforcement: the app guarantees it because requireAuth
  // confirms the user row exists before any write, and users are never deleted.
  await db.execute('PRAGMA foreign_keys = ON')
  await db.executeMultiple(SCHEMA)
  return db
}

export async function all<T>(db: Db, sql: string, args: InValue[] = []): Promise<T[]> {
  const rs = await db.execute({ sql, args })
  return rs.rows.map((row) => Object.fromEntries(rs.columns.map((c, i) => [c, row[i]])) as T)
}

export async function get<T>(db: Db, sql: string, args: InValue[] = []): Promise<T | undefined> {
  return (await all<T>(db, sql, args))[0]
}

export async function run(
  db: Db,
  sql: string,
  args: InValue[] = [],
): Promise<{ changes: number; lastInsertRowid: number }> {
  const rs = await db.execute({ sql, args })
  return { changes: rs.rowsAffected, lastInsertRowid: Number(rs.lastInsertRowid ?? 0) }
}
