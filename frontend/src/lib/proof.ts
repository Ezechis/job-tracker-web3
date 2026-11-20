import type { Address, Hex } from 'viem'
import type { Application } from './types'

export interface ProofServices {
  hashFile(file: Blob): Promise<Hex>
  uploadToIpfs(file: File): Promise<string>
  storeProof(hash: Hex, cid: string): Promise<Hex>
  waitForReceipt(txHash: Hex): Promise<'success' | 'reverted'>
  saveProof(
    appId: number,
    p: { portfolio_cid: string; portfolio_hash: string; tx_hash: string },
  ): Promise<Application>
  readVerify(user: Address, hash: Hex): Promise<{ exists: boolean; timestamp: bigint }>
}

export type AnchorStep = 'hashing' | 'uploading' | 'signing' | 'confirming' | 'saving' | 'done'

export class ProofError extends Error {
  constructor(
    public step: AnchorStep,
    message: string,
    public cause?: unknown,
  ) {
    super(message)
    this.name = 'ProofError'
  }
}

export interface AnchorResult {
  hash: Hex
  cid: string
  txHash: Hex
  application: Application
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function anchorPortfolio(
  svc: ProofServices,
  appId: number,
  file: File,
  onStep: (s: AnchorStep) => void = () => {},
): Promise<AnchorResult> {
  onStep('hashing')
  let hash: Hex
  try {
    hash = await svc.hashFile(file)
  } catch (e) {
    throw new ProofError('hashing', `Could not read the file: ${msg(e)}`, e)
  }

  onStep('uploading')
  let cid: string
  try {
    cid = await svc.uploadToIpfs(file)
  } catch (e) {
    throw new ProofError('uploading', msg(e), e)
  }

  onStep('signing')
  let txHash: Hex
  try {
    txHash = await svc.storeProof(hash, cid)
  } catch (e) {
    throw new ProofError('signing', `Transaction not sent: ${msg(e)}`, e)
  }

  onStep('confirming')
  let status: 'success' | 'reverted'
  try {
    status = await svc.waitForReceipt(txHash)
  } catch (e) {
    throw new ProofError('confirming', `Could not confirm transaction ${txHash}: ${msg(e)}`, e)
  }
  if (status !== 'success') throw new ProofError('confirming', `Transaction ${txHash} reverted on-chain`)

  onStep('saving')
  let application: Application
  try {
    application = await svc.saveProof(appId, { portfolio_cid: cid, portfolio_hash: hash, tx_hash: txHash })
  } catch (e) {
    throw new ProofError(
      'saving',
      `Proof is anchored on-chain (tx ${txHash}) but saving it to your application failed: ${msg(e)}`,
      e,
    )
  }
  onStep('done')
  return { hash, cid, txHash, application }
}

export type VerifyResult =
  | { status: 'verified'; hash: Hex; timestamp: bigint }
  | { status: 'not-found'; hash: Hex }
  | { status: 'tampered'; hash: Hex; expected: string }

export async function verifyPortfolio(
  svc: Pick<ProofServices, 'hashFile' | 'readVerify'>,
  user: Address,
  file: Blob,
  expectedHash?: string | null,
): Promise<VerifyResult> {
  const hash = await svc.hashFile(file)
  if (expectedHash && expectedHash.toLowerCase() !== hash.toLowerCase()) {
    return { status: 'tampered', hash, expected: expectedHash }
  }
  const { exists, timestamp } = await svc.readVerify(user, hash)
  return exists ? { status: 'verified', hash, timestamp } : { status: 'not-found', hash }
}
