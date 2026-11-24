import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { Wallet } from 'ethers'
import { makeTestApp, signSiwe } from './helpers'

const ORIGIN = 'https://tracker.vercel.app'
const PROD_ENV = {
  NODE_ENV: 'production',
  JWT_SECRET: 'x'.repeat(32),
  TURSO_DATABASE_URL: 'libsql://unused-in-tests.turso.io',
  ALLOWED_ORIGIN: ORIGIN,
  SIWE_DOMAIN: 'tracker.vercel.app',
}

async function login(env: Record<string, string>, domain: string) {
  const { app } = await makeTestApp(env)
  const wallet = Wallet.createRandom()
  const agent = request.agent(app)
  const { body } = await agent.get('/nonce')
  const { message, signature } = await signSiwe(wallet, body.nonce, { domain })
  const res = await agent.post('/login').send({ message, signature })
  return { app, res }
}

describe('production cookie', () => {
  it('is HttpOnly; Secure; SameSite=None in production', async () => {
    const { res } = await login(PROD_ENV, 'tracker.vercel.app')
    expect(res.status).toBe(200)
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/session=/)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/Secure/i)
    expect(cookie).toMatch(/SameSite=None/i)
  })

  it('stays Lax and non-Secure locally', async () => {
    const { res } = await login({}, 'localhost:5173')
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).not.toMatch(/Secure/i)
  })
})

describe('logout', () => {
  it('clears the cookie with SameSite=None; Secure in production', async () => {
    const { app } = await makeTestApp(PROD_ENV)
    const res = await request(app).post('/logout')
    expect(res.status).toBe(204)
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toContain('session=;')
    expect(cookie).toMatch(/SameSite=None/i)
    expect(cookie).toMatch(/Secure/i)
  })
})

describe('CORS', () => {
  it('echoes the allowed origin with credentials, never *', async () => {
    const { app } = await makeTestApp(PROD_ENV)
    const res = await request(app).get('/nonce').set('Origin', ORIGIN)
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
  })

  it('does not allow other origins', async () => {
    const { app } = await makeTestApp(PROD_ENV)
    const res = await request(app).get('/nonce').set('Origin', 'https://evil.example')
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('supports a comma-separated allow-list', async () => {
    const { app } = await makeTestApp({ ...PROD_ENV, ALLOWED_ORIGIN: `${ORIGIN},https://second.vercel.app` })
    const res = await request(app).get('/nonce').set('Origin', 'https://second.vercel.app')
    expect(res.headers['access-control-allow-origin']).toBe('https://second.vercel.app')
  })
})

describe('proxy', () => {
  it('trusts the first proxy hop (Render terminates TLS)', async () => {
    const { app } = await makeTestApp()
    expect(app.get('trust proxy')).toBe(1)
  })
})
