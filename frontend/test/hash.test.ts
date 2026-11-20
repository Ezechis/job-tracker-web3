import { describe, it, expect } from 'vitest'
import { keccak256 } from 'viem'
import { hashFile } from '../src/lib/hash'

describe('hashFile', () => {
  it('matches keccak256 of the raw bytes', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    expect(await hashFile(new Blob([bytes]))).toBe(keccak256(bytes))
  })
  it('hashes the empty file to the known keccak256 of empty input', async () => {
    expect(await hashFile(new Blob([]))).toBe(
      '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470',
    )
  })
  it('changes when a single byte changes', async () => {
    const a = await hashFile(new Blob([new Uint8Array([1, 2, 3])]))
    const b = await hashFile(new Blob([new Uint8Array([1, 2, 4])]))
    expect(a).not.toBe(b)
  })
})
