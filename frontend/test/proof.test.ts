import { describe, it, expect, vi } from 'vitest'
import { anchorPortfolio, verifyPortfolio, ProofError, type ProofServices } from '../src/lib/proof'
import type { Application } from '../src/lib/types'

const HASH = ('0x' + 'ab'.repeat(32)) as `0x${string}`
const TX = ('0x' + 'cd'.repeat(32)) as `0x${string}`
const USER = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045' as const
const file = new File(['x'], 'cv.pdf')
const app = { id: 5, portfolio_cid: 'QmCid', portfolio_hash: HASH, tx_hash: TX } as Application

function services(over: Partial<ProofServices> = {}): ProofServices {
  return {
    hashFile: vi.fn().mockResolvedValue(HASH),
    uploadToIpfs: vi.fn().mockResolvedValue('QmCid'),
    storeProof: vi.fn().mockResolvedValue(TX),
    waitForReceipt: vi.fn().mockResolvedValue('success'),
    saveProof: vi.fn().mockResolvedValue(app),
    readVerify: vi.fn().mockResolvedValue({ exists: true, timestamp: 1_700_000_000n }),
    ...over,
  }
}

describe('anchorPortfolio', () => {
  it('hashes, uploads, stores on-chain, waits, then saves — in order', async () => {
    const svc = services()
    const steps: string[] = []
    const result = await anchorPortfolio(svc, 5, file, (s) => steps.push(s))
    expect(steps).toEqual(['hashing', 'uploading', 'signing', 'confirming', 'saving', 'done'])
    expect(svc.storeProof).toHaveBeenCalledWith(HASH, 'QmCid')
    expect(svc.saveProof).toHaveBeenCalledWith(5, { portfolio_cid: 'QmCid', portfolio_hash: HASH, tx_hash: TX })
    expect(result).toMatchObject({ hash: HASH, cid: 'QmCid', txHash: TX, application: app })
  })

  it('does not touch the chain or backend when the IPFS upload fails', async () => {
    const svc = services({ uploadToIpfs: vi.fn().mockRejectedValue(new Error('pinata down')) })
    await expect(anchorPortfolio(svc, 5, file)).rejects.toMatchObject({ name: 'ProofError', step: 'uploading' })
    expect(svc.storeProof).not.toHaveBeenCalled()
    expect(svc.saveProof).not.toHaveBeenCalled()
  })

  it('does not save when the user rejects the transaction', async () => {
    const svc = services({ storeProof: vi.fn().mockRejectedValue(new Error('User rejected the request.')) })
    await expect(anchorPortfolio(svc, 5, file)).rejects.toMatchObject({ step: 'signing' })
    expect(svc.saveProof).not.toHaveBeenCalled()
  })

  it('does not save when the transaction reverts', async () => {
    const svc = services({ waitForReceipt: vi.fn().mockResolvedValue('reverted') })
    await expect(anchorPortfolio(svc, 5, file)).rejects.toMatchObject({ step: 'confirming' })
    expect(svc.saveProof).not.toHaveBeenCalled()
  })

  it('reports a save failure after a mined tx, preserving the tx hash in the message', async () => {
    const svc = services({ saveProof: vi.fn().mockRejectedValue(new Error('Cannot reach the server')) })
    const err = (await anchorPortfolio(svc, 5, file).catch((e) => e)) as ProofError
    expect(err).toBeInstanceOf(ProofError)
    expect(err.step).toBe('saving')
    expect(err.message).toContain(TX)
  })
})

describe('verifyPortfolio', () => {
  it('returns verified with the anchored timestamp', async () => {
    const svc = services()
    await expect(verifyPortfolio(svc, USER, file)).resolves.toEqual({
      status: 'verified', hash: HASH, timestamp: 1_700_000_000n,
    })
    expect(svc.readVerify).toHaveBeenCalledWith(USER, HASH)
  })
  it('returns not-found when the chain has no such proof', async () => {
    const svc = services({ readVerify: vi.fn().mockResolvedValue({ exists: false, timestamp: 0n }) })
    await expect(verifyPortfolio(svc, USER, file)).resolves.toEqual({ status: 'not-found', hash: HASH })
  })
  it('returns tampered (without a chain read) when the hash differs from the expected one', async () => {
    const svc = services()
    const expected = '0x' + '11'.repeat(32)
    await expect(verifyPortfolio(svc, USER, file, expected)).resolves.toEqual({
      status: 'tampered', hash: HASH, expected,
    })
    expect(svc.readVerify).not.toHaveBeenCalled()
  })
  it('compares the expected hash case-insensitively', async () => {
    const svc = services()
    const res = await verifyPortfolio(svc, USER, file, HASH.toUpperCase().replace('0X', '0x'))
    expect(res.status).toBe('verified')
  })
})
