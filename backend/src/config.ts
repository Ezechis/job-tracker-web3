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

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const isProduction = env.NODE_ENV === 'production'
  const jwtSecret = env.JWT_SECRET ?? (isProduction ? undefined : DEV_JWT_SECRET)
  if (!jwtSecret) throw new Error('JWT_SECRET is required in production')
  return {
    port: Number(env.PORT ?? 3001),
    jwtSecret,
    dbPath: env.DB_PATH ?? './data/tracker.db',
    siweDomain: env.SIWE_DOMAIN ?? 'localhost:5173',
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    isProduction,
    sessionTtlSeconds: 60 * 60 * 24,
    nonceTtlMs: 5 * 60 * 1000,
  }
}
