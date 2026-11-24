import { Router, type RequestHandler, type Response, type CookieOptions } from 'express'
import { SiweMessage } from 'siwe'
import type { Config } from './config'
import { get, run, type Db } from './db'
import { asyncHandler } from './async-handler'
import type { NonceStore } from './nonces'
import { SESSION_COOKIE, signSession, verifySession } from './session'
import { loginSchema, validateBody } from './validation'

export function cookieOptions(config: Config): CookieOptions {
  // Frontend (Vercel) and backend (Render) are different sites in production, so the session
  // cookie must be SameSite=None (which browsers only accept with Secure). Locally both run
  // over http on localhost, so Lax/non-Secure keeps dev working.
  return config.isProduction
    ? { httpOnly: true, secure: true, sameSite: 'none', path: '/' }
    : { httpOnly: true, secure: false, sameSite: 'lax', path: '/' }
}

export function callerAddress(res: Response): string {
  return res.locals.address as string
}

export function requireAuth(db: Db, config: Config): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE]
    const address = typeof token === 'string' ? verifySession(token, config) : null
    const exists = address ? await get(db, 'SELECT 1 AS ok FROM users WHERE address = ?', [address]) : undefined
    if (!address || !exists) {
      res.status(401).json({ error: 'Not authenticated' })
      return
    }
    res.locals.address = address
    next()
  })
}

interface AuthDeps {
  db: Db
  config: Config
  nonces: NonceStore
  now: () => number
}

export function authRouter({ db, config, nonces, now }: AuthDeps): Router {
  const router = Router()

  router.get('/nonce', (_req, res) => {
    res.json({ nonce: nonces.issue() })
  })

  router.post('/login', validateBody(loginSchema), async (req, res, next) => {
    try {
      const { message, signature } = req.body as { message: string; signature: string }

      let siwe: SiweMessage
      try {
        siwe = new SiweMessage(message)
      } catch {
        res.status(401).json({ error: 'Invalid SIWE message' })
        return
      }

      if (!nonces.consume(siwe.nonce)) {
        res.status(401).json({ error: 'Invalid or expired nonce' })
        return
      }

      try {
        const result = await siwe.verify(
          { signature, domain: config.siweDomain, nonce: siwe.nonce },
          { suppressExceptions: true },
        )
        if (!result.success) {
          res.status(401).json({ error: 'Signature verification failed' })
          return
        }
      } catch {
        res.status(401).json({ error: 'Signature verification failed' })
        return
      }

      const address = siwe.address.toLowerCase()
      await run(db, 'INSERT OR IGNORE INTO users (address, created_at) VALUES (?, ?)', [address, now()])
      res
        .cookie(SESSION_COOKIE, signSession(address, config), {
          ...cookieOptions(config),
          maxAge: config.sessionTtlSeconds * 1000,
        })
        .json({ address })
    } catch (err) {
      next(err)
    }
  })

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions(config)).status(204).end()
  })

  return router
}
