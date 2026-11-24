export interface Config {
  port: number
  jwtSecret: string
  dbUrl: string // 'libsql://...' (Turso) | 'file:./data/tracker.db' | ':memory:'
  dbAuthToken?: string
  siweDomain: string
  allowedOrigins: string[] // normalised origins, e.g. ['https://app.vercel.app']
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

const DEFAULT_ORIGIN = 'http://localhost:5173'

function nonEmpty(v: string | undefined): string | undefined {
  return v?.trim() ? v.trim() : undefined
}

function parseOrigins(raw: string): string[] {
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean)
  if (parts.length === 0) throw new Error('ALLOWED_ORIGIN must contain at least one origin')
  return parts.map((o) => {
    const invalid = () => new Error(`ALLOWED_ORIGIN has an invalid origin: "${o}"`)
    let u: URL
    try {
      u = new URL(o)
    } catch {
      throw invalid()
    }
    // Opaque origins (file:, data:) serialise to "null"; only http(s) origins are valid.
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw invalid()
    return u.origin
  })
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const isProduction = env.NODE_ENV === 'production'
  const jwtSecret = (env.JWT_SECRET?.trim() ? env.JWT_SECRET : undefined) ?? (isProduction ? undefined : DEV_JWT_SECRET)
  if (!jwtSecret) throw new Error('JWT_SECRET is required in production')
  if (isProduction && jwtSecret.length < MIN_PROD_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_PROD_SECRET_LENGTH} characters in production`)
  }

  const tursoUrl = nonEmpty(env.TURSO_DATABASE_URL)
  if (isProduction && !tursoUrl) throw new Error('TURSO_DATABASE_URL is required in production')
  const dbPath = nonEmpty(env.DB_PATH) ?? './data/tracker.db'
  const dbUrl = tursoUrl ?? (dbPath === ':memory:' ? ':memory:' : `file:${dbPath}`)

  const originRaw = nonEmpty(env.ALLOWED_ORIGIN)
  if (isProduction && !originRaw) throw new Error('ALLOWED_ORIGIN is required in production')
  const allowedOrigins = parseOrigins(originRaw ?? DEFAULT_ORIGIN)

  return {
    port: parsePort(env.PORT),
    jwtSecret,
    dbUrl,
    dbAuthToken: nonEmpty(env.TURSO_AUTH_TOKEN),
    siweDomain: nonEmpty(env.SIWE_DOMAIN) ?? new URL(allowedOrigins[0]).host,
    allowedOrigins,
    isProduction,
    sessionTtlSeconds: 60 * 60 * 24,
    nonceTtlMs: 5 * 60 * 1000,
  }
}
