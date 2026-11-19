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
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x' }).isProduction).toBe(true)
  })
})
