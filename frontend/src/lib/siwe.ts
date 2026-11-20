import { createSiweMessage } from 'viem/siwe'

export function buildSiweMessage(p: {
  address: `0x${string}`
  chainId: number
  nonce: string
  host: string
  origin: string
}): string {
  return createSiweMessage({
    address: p.address,
    chainId: p.chainId,
    domain: p.host,
    nonce: p.nonce,
    uri: p.origin,
    version: '1',
    statement: 'Sign in to Job Tracker.',
  })
}
