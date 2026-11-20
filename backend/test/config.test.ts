import { describe, it, expect } from 'vitest'
import { loadConfig } from '../src/config'

describe('loadConfig', () => {
  it('uses safe dev defaults', () => {
    const c = loadConfig({})
    expect(c.port).toBe(3001)
    expect(c.jwtSecret.length).toBeGreaterThan(10)
    expect(c.dbPath).toBe('./data/tracker.db')
    expect(c.siweDomain).toBe('localhost:5173')
    expect(c.corsOrigin).toBe('http://localhost:5173')
    expect(c.isProduction).toBe(false)
    expect(c.sessionTtlSeconds).toBe(86400)
    expect(c.nonceTtlMs).toBe(300000)
  })

  it('reads overrides from env', () => {
    const c = loadConfig({
      PORT: '4000',
      JWT_SECRET: 's3cret',
      DB_PATH: ':memory:',
      SIWE_DOMAIN: 'app.example.com',
      CORS_ORIGIN: 'https://app.example.com',
    })
    expect(c).toMatchObject({
      port: 4000,
      jwtSecret: 's3cret',
      dbPath: ':memory:',
      siweDomain: 'app.example.com',
      corsOrigin: 'https://app.example.com',
    })
  })

  it('requires JWT_SECRET in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/)
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: '' })).toThrow(/JWT_SECRET is required in production/)
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) }).isProduction).toBe(true)
  })

  it('rejects a short JWT_SECRET in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(31) })).toThrow(/at least 32/)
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
