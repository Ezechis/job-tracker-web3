import { describe, it, expect, vi } from 'vitest'
import { uploadToIpfs } from '../src/lib/ipfs'

const file = new File(['hello'], 'cv.pdf', { type: 'application/pdf' })
const ok = (cid: string) => new Response(JSON.stringify({ data: { cid } }), { status: 200 })

describe('uploadToIpfs', () => {
  it('POSTs multipart to Pinata with the bearer JWT and returns the CID', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok('QmCid'))
    await expect(uploadToIpfs(file, { jwt: 'JWT', fetchFn })).resolves.toBe('QmCid')
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://uploads.pinata.cloud/v3/files')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer JWT')
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get('file')).toBeTruthy()
    expect((init.body as FormData).get('network')).toBe('public')
  })
  it('retries a failed upload then succeeds', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response('boom', { status: 500 }))
      .mockResolvedValueOnce(ok('QmRetry'))
    await expect(uploadToIpfs(file, { jwt: 'J', fetchFn, attempts: 3 })).resolves.toBe('QmRetry')
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })
  it('throws after exhausting attempts', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('boom', { status: 500 }))
    await expect(uploadToIpfs(file, { jwt: 'J', fetchFn, attempts: 2 })).rejects.toThrow(/IPFS upload failed/)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })
  it('fails fast with a clear message when no JWT is configured', async () => {
    const fetchFn = vi.fn()
    await expect(uploadToIpfs(file, { jwt: '', fetchFn })).rejects.toThrow(/VITE_PINATA_JWT/)
    expect(fetchFn).not.toHaveBeenCalled()
  })
})
