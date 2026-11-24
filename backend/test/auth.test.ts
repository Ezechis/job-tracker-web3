import { describe, it, expect, vi } from 'vitest'
import request from 'supertest'
import express, { type Express } from 'express'
import cookieParser from 'cookie-parser'
import { Wallet } from 'ethers'
import { makeTestApp, signSiwe } from './helpers'
import { requireAuth, callerAddress } from '../src/auth'
import { get, run } from '../src/db'

async function freshNonce(app: Express) {
  const res = await request(app).get('/nonce')
  return res.body.nonce as string
}

describe('GET /nonce', () => {
  it('returns a fresh alphanumeric nonce each call', async () => {
    const { app } = await makeTestApp()
    const a = await freshNonce(app)
    const b = await freshNonce(app)
    expect(a).toMatch(/^[a-zA-Z0-9]{8,}$/)
    expect(a).not.toBe(b)
  })
})

describe('POST /login', () => {
  it('logs in with a valid SIWE signature, sets an httpOnly cookie, creates the user', async () => {
    const { app, db } = await makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message, signature } = await signSiwe(wallet, nonce)

    const res = await request(app).post('/login').send({ message, signature })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ address: wallet.address.toLowerCase() })
    const cookie = (res.headers['set-cookie'] as unknown as string[]).join(';')
    expect(cookie).toMatch(/session=/)
    expect(cookie).toMatch(/HttpOnly/i)
    const user = await get(db, 'SELECT address FROM users WHERE address = ?', [wallet.address.toLowerCase()])
    expect(user).toBeTruthy()
  })

  it('logging in twice does not duplicate the user', async () => {
    const { app, db } = await makeTestApp()
    const wallet = Wallet.createRandom()
    for (let i = 0; i < 2; i++) {
      const nonce = await freshNonce(app)
      const { message, signature } = await signSiwe(wallet, nonce)
      expect((await request(app).post('/login').send({ message, signature })).status).toBe(200)
    }
    expect(((await get<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM users'))!).n).toBe(1)
  })

  it('rejects a signature made by a different wallet', async () => {
    const { app } = await makeTestApp()
    const claimed = Wallet.createRandom()
    const attacker = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message } = await signSiwe(claimed, nonce)
    const signature = await attacker.signMessage(message)
    const res = await request(app).post('/login').send({ message, signature })
    expect(res.status).toBe(401)
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('rejects a nonce the server never issued', async () => {
    const { app } = await makeTestApp()
    const wallet = Wallet.createRandom()
    const { message, signature } = await signSiwe(wallet, 'neverissued12345')
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('rejects replay of an already-used nonce', async () => {
    const { app } = await makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message, signature } = await signSiwe(wallet, nonce)
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(200)
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('rejects an expired nonce', async () => {
    const { app, setNow } = await makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    setNow(Date.now() + 10 * 60 * 1000)
    const { message, signature } = await signSiwe(wallet, nonce)
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('rejects a message for the wrong domain', async () => {
    const { app } = await makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message, signature } = await signSiwe(wallet, nonce, { domain: 'evil.example.com' })
    expect((await request(app).post('/login').send({ message, signature })).status).toBe(401)
  })

  it('returns a 500 JSON response (not a hang) when the db write throws', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { app, db } = await makeTestApp()
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(app)
    const { message, signature } = await signSiwe(wallet, nonce)
    await db.execute('DROP TABLE users')

    const res = await request(app).post('/login').send({ message, signature })

    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: 'Internal server error' })
    errSpy.mockRestore()
  })

  it('rejects an unparseable SIWE message with 401 and a malformed body with 400', async () => {
    const { app } = await makeTestApp()
    expect((await request(app).post('/login').send({ message: 'garbage', signature: '0xabcdef' })).status).toBe(401)
    expect((await request(app).post('/login').send({ message: 'x' })).status).toBe(400)
    expect((await request(app).post('/login').send({})).status).toBe(400)
  })
})

describe('POST /logout', () => {
  it('clears the session cookie', async () => {
    const { app } = await makeTestApp()
    const res = await request(app).post('/logout')
    expect(res.status).toBe(204)
    expect((res.headers['set-cookie'] as unknown as string[]).join(';')).toMatch(/session=;/)
  })
})

describe('requireAuth', () => {
  async function setup() {
    const t = await makeTestApp()
    const mini = express()
    mini.use(cookieParser())
    mini.get('/whoami', requireAuth(t.db, t.config), (_req, res) => {
      res.json({ address: callerAddress(res) })
    })
    const wallet = Wallet.createRandom()
    const nonce = await freshNonce(t.app)
    const { message, signature } = await signSiwe(wallet, nonce)
    const login = await request(t.app).post('/login').send({ message, signature })
    return { ...t, mini, wallet, cookie: login.headers['set-cookie'] as unknown as string[] }
  }

  it('401 without a cookie', async () => {
    const { mini } = await setup()
    expect((await request(mini).get('/whoami')).status).toBe(401)
  })

  it('exposes the lowercased JWT address with a valid cookie', async () => {
    const { mini, wallet, cookie } = await setup()
    const res = await request(mini).get('/whoami').set('Cookie', cookie)
    expect(res.status).toBe(200)
    expect(res.body.address).toBe(wallet.address.toLowerCase())
  })

  it('401 for a tampered cookie', async () => {
    const { mini } = await setup()
    const res = await request(mini).get('/whoami').set('Cookie', 'session=abc.def.ghi')
    expect(res.status).toBe(401)
  })

  it('401 if the user row no longer exists', async () => {
    const { mini, db, cookie } = await setup()
    await run(db, 'DELETE FROM users')
    expect((await request(mini).get('/whoami').set('Cookie', cookie)).status).toBe(401)
  })
})

describe('/api guard on the real app', () => {
  it('returns 401 for unauthenticated /api requests', async () => {
    const { app } = await makeTestApp()
    expect((await request(app).get('/api/applications')).status).toBe(401)
  })
})
