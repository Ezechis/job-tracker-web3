import { describe, it, expect } from 'vitest'
import { API_BASE_URL, PINATA_JWT } from '../src/config'
import { registryAddress, registryAbi } from '../src/contract'

describe('config', () => {
  it('defaults the API base URL to the local backend without a trailing slash', () => {
    expect(API_BASE_URL).toBe('http://localhost:3001')
  })
  it('has an empty Pinata JWT by default', () => {
    expect(PINATA_JWT).toBe('')
  })
  it('loads the deployed registry address and ABI', () => {
    expect(registryAddress).toBe('0x9AC8E1fbdEF0Ae11b8d377B79ec450770BC365e3')
    const names = registryAbi.filter((x) => x.type === 'function').map((x) => (x as { name: string }).name)
    expect(names).toEqual(expect.arrayContaining(['storeProof', 'verify']))
  })
})
