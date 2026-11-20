export interface Config {
  port: number
  jwtSecret: string
  dbPath: string
  siweDomain: string
  corsOrigin: string
  isProduction: boolean
  sessionTtlSeconds: number
  nonceTtlMs: number
}

const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me'

const MIN_PROD_SECRET_LENGTH = 32
const DEFAULT_PORT = 3001

function parsePort(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_PORT
  const port = /^\d+$/.test(raw) ? Number(raw) : NaN
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535 (got "${raw}")`)
  }
  return port
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const isProduction = env.NODE_ENV === 'production'
  const jwtSecret = (env.JWT_SECRET?.trim() ? env.JWT_SECRET : undefined) ?? (isProduction ? undefined : DEV_JWT_SECRET)
  if (!jwtSecret) throw new Error('JWT_SECRET is required in production')
  if (isProduction && jwtSecret.length < MIN_PROD_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_PROD_SECRET_LENGTH} characters in production`)
  }
  return {
    port: parsePort(env.PORT),
    jwtSecret,
    dbPath: env.DB_PATH ?? './data/tracker.db',
    siweDomain: env.SIWE_DOMAIN ?? 'localhost:5173',
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    isProduction,
    sessionTtlSeconds: 60 * 60 * 24,
    nonceTtlMs: 5 * 60 * 1000,
  }
}
