import { generateNonce } from 'siwe'

const MAX_NONCES = 10_000

export class NonceStore {
  private readonly expiries = new Map<string, number>()

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number,
  ) {}

  issue(): string {
    this.prune()
    if (this.expiries.size >= MAX_NONCES) {
      const oldest = this.expiries.keys().next().value
      if (oldest !== undefined) this.expiries.delete(oldest)
    }
    const nonce = generateNonce()
    this.expiries.set(nonce, this.now() + this.ttlMs)
    return nonce
  }

  /** Single-use: true only if the nonce was issued, unexpired, and not yet consumed. */
  consume(nonce: string): boolean {
    const expiry = this.expiries.get(nonce)
    if (expiry === undefined) return false
    this.expiries.delete(nonce)
    return expiry >= this.now()
  }

  private prune(): void {
    const t = this.now()
    for (const [nonce, expiry] of this.expiries) {
      if (expiry < t) this.expiries.delete(nonce)
    }
  }
}
