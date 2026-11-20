import { describe, it, expect } from 'vitest'
import { buildSiweMessage } from '../src/lib/siwe'

describe('buildSiweMessage', () => {
  it('builds an EIP-4361 message bound to the host, address, chain and nonce', () => {
    const msg = buildSiweMessage({
      address: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
      chainId: 11155111,
      nonce: 'abcDEF1234567',
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
    })
    expect(msg.startsWith('localhost:5173 wants you to sign in with your Ethereum account:')).toBe(true)
    expect(msg).toContain('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045')
    expect(msg).toContain('Nonce: abcDEF1234567')
    expect(msg).toContain('Chain ID: 11155111')
    expect(msg).toContain('URI: http://localhost:5173')
    expect(msg).toContain('Version: 1')
  })
})
