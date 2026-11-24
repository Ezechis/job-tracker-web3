import express, { type ErrorRequestHandler, type Express } from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import type { Config } from './config'
import type { Db } from './db'
import { NonceStore } from './nonces'
import { authRouter, requireAuth } from './auth'
import { applicationsRouter } from './applications'
import { remindersRouter } from './reminders'

export interface AppDeps {
  db: Db
  config: Config
  now?: () => number
}

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500
  if (status === 500) console.error(err)
  res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Bad request' })
}

export function createApp({ db, config, now = Date.now }: AppDeps): Express {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(cors({ origin: config.allowedOrigins, credentials: true }))
  app.use(express.json({ limit: '100kb' }))
  app.use(cookieParser())

  const nonces = new NonceStore(config.nonceTtlMs, now)
  app.use(authRouter({ db, config, nonces, now }))

  app.use('/api', requireAuth(db, config))
  app.use('/api/applications', applicationsRouter({ db, now }))
  app.use('/api', remindersRouter({ db, now }))

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })
  app.use(errorHandler)
  return app
}
