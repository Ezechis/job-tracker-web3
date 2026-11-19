import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type Db = Database.Database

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

export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(SCHEMA)
  return db
}
