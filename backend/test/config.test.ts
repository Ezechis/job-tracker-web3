import { describe, it, expect } from 'vitest'
import { loadConfig } from '../src/config'

const PROD = {
  NODE_ENV: 'production',
  JWT_SECRET: 'x'.repeat(32),
  TURSO_DATABASE_URL: 'libsql://db-user.turso.io',
  TURSO_AUTH_TOKEN: 'tok',
  ALLOWED_ORIGIN: 'https://tracker.vercel.app',
}

describe('loadConfig', () => {
  it('uses safe dev defaults', () => {
    const c = loadConfig({})
    expect(c.port).toBe(3001)
    expect(c.jwtSecret.length).toBeGreaterThan(10)
    expect(c.dbUrl).toBe('file:./data/tracker.db')
    expect(c.dbAuthToken).toBeUndefined()
    expect(c.siweDomain).toBe('localhost:5173')
    expect(c.allowedOrigins).toEqual(['http://localhost:5173'])
    expect(c.isProduction).toBe(false)
    expect(c.sessionTtlSeconds).toBe(86400)
    expect(c.nonceTtlMs).toBe(300000)
  })

  it('reads overrides from env', () => {
    const c = loadConfig({
      PORT: '4000', JWT_SECRET: 's3cret', DB_PATH: ':memory:',
      SIWE_DOMAIN: 'custom.example.com', ALLOWED_ORIGIN: 'https://app.example.com',
    })
    expect(c).toMatchObject({ port: 4000, jwtSecret: 's3cret', dbUrl: ':memory:', siweDomain: 'custom.example.com', allowedOrigins: ['https://app.example.com'] })
  })

  it('prefers Turso when TURSO_DATABASE_URL is set', () => {
    const c = loadConfig({ ...PROD })
    expect(c).toMatchObject({ dbUrl: 'libsql://db-user.turso.io', dbAuthToken: 'tok', isProduction: true })
  })

  it('derives siweDomain from the first allowed origin and accepts a comma list', () => {
    const c = loadConfig({ ...PROD, ALLOWED_ORIGIN: 'https://a.vercel.app/, https://b.vercel.app' })
    expect(c.allowedOrigins).toEqual(['https://a.vercel.app', 'https://b.vercel.app'])
    expect(c.siweDomain).toBe('a.vercel.app')
  })

  it.each(['*', 'not a url', ',', 'file:///x', 'data:text/plain,hi'])('rejects invalid ALLOWED_ORIGIN %j', (ALLOWED_ORIGIN) => {
    expect(() => loadConfig({ ALLOWED_ORIGIN })).toThrow(/ALLOWED_ORIGIN/)
  })

  it('treats an empty DB_PATH as unset', () => {
    expect(loadConfig({ DB_PATH: '' }).dbUrl).toBe('file:./data/tracker.db')
  })

  it('requires JWT_SECRET, TURSO_DATABASE_URL and ALLOWED_ORIGIN in production', () => {
    expect(() => loadConfig({ ...PROD, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/)
    expect(() => loadConfig({ ...PROD, JWT_SECRET: '' })).toThrow(/JWT_SECRET is required in production/)
    expect(() => loadConfig({ ...PROD, TURSO_DATABASE_URL: undefined })).toThrow(/TURSO_DATABASE_URL is required in production/)
    expect(() => loadConfig({ ...PROD, ALLOWED_ORIGIN: undefined })).toThrow(/ALLOWED_ORIGIN is required in production/)
  })

  it('rejects a short JWT_SECRET in production', () => {
    expect(() => loadConfig({ ...PROD, JWT_SECRET: 'x'.repeat(31) })).toThrow(/at least 32/)
  })

  it('treats an empty JWT_SECRET as unset in dev', () => {
    const c = loadConfig({ JWT_SECRET: '' })
    expect(c.jwtSecret).toBe(loadConfig({}).jwtSecret)
    expect(c.jwtSecret.length).toBeGreaterThan(10)
  })

  it.each(['', 'abc', '0', '70000', '-1', '1.5', '65536'])('rejects invalid PORT %j', (PORT) => {
    expect(() => loadConfig({ PORT })).toThrow(/PORT/)
  })

  it('accepts valid PORT values', () => {
    expect(loadConfig({ PORT: '4000' }).port).toBe(4000)
    expect(loadConfig({ PORT: '65535' }).port).toBe(65535)
  })
})
