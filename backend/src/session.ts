import jwt from 'jsonwebtoken'
import type { Config } from './config'

export const SESSION_COOKIE = 'session'

export function signSession(address: string, config: Config): string {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: address.toLowerCase(),
    expiresIn: config.sessionTtlSeconds,
  })
}

export function verifySession(token: string, config: Config): string | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
    if (typeof payload === 'string' || typeof payload.sub !== 'string') return null
    return payload.sub.toLowerCase()
  } catch {
    return null
  }
}
