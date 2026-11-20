// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ProofPanel } from '../src/components/ProofPanel'
import type { ProofServices } from '../src/lib/proof'
import type { Application } from '../src/lib/types'

const HASH = ('0x' + 'ab'.repeat(32)) as `0x${string}`
const TX = ('0x' + 'cd'.repeat(32)) as `0x${string}`

function makeApp(over: Partial<Application> = {}): Application {
  return {
    id: 5,
    user_address: '0xabc',
    company: 'Acme',
    role: 'Engineer',
    status: 'Applied',
    applied_date: null,
    follow_up_date: null,
    reminder_dismissed: false,
    notes: null,
    portfolio_cid: null,
    portfolio_hash: null,
    tx_hash: null,
    created_at: 0,
    updated_at: 0,
    ...over,
  }
}

const saved = makeApp({ portfolio_cid: 'QmCid', portfolio_hash: HASH, tx_hash: TX })

function services(over: Partial<ProofServices> = {}): ProofServices {
  return {
    hashFile: vi.fn().mockResolvedValue(HASH),
    uploadToIpfs: vi.fn().mockResolvedValue('QmCid'),
    storeProof: vi.fn().mockResolvedValue(TX),
    waitForReceipt: vi.fn().mockResolvedValue('success'),
    saveProof: vi.fn().mockResolvedValue(saved),
    readVerify: vi.fn().mockResolvedValue({ exists: true, timestamp: 1_700_000_000n }),
    ...over,
  }
}

function renderPanel(opts: { application?: Application; svc?: ProofServices; canTransact?: boolean } = {}) {
  const svc = opts.svc ?? services()
  const handlers = { onAnchored: vi.fn(), onBack: vi.fn() }
  render(
    <ProofPanel
      application={opts.application ?? makeApp()}
      services={svc}
      canTransact={opts.canTransact ?? true}
      {...handlers}
    />,
  )
  return { svc, ...handlers }
}

const file = () => new File(['portfolio'], 'cv.pdf', { type: 'application/pdf' })
const anchorButton = () => screen.getByRole('button', { name: 'Hash & anchor on-chain' })

describe('ProofPanel', () => {
  it('shows the existing proof when the application already has one', () => {
    renderPanel({ application: saved })
    expect(screen.getByText('Current proof')).toBeTruthy()
    expect(screen.getAllByText(HASH).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'QmCid' }).getAttribute('href')).toBe(
      'https://gateway.pinata.cloud/ipfs/QmCid',
    )
    expect(screen.getByRole('link', { name: TX }).getAttribute('href')).toBe(`https://sepolia.etherscan.io/tx/${TX}`)
  })

  it('disables anchoring and hints to switch network when it cannot transact', async () => {
    renderPanel({ canTransact: false })
    await userEvent.upload(screen.getByLabelText('Portfolio file'), file())
    expect(anchorButton()).toBeDisabled()
    expect(screen.getByText(/Switch to Sepolia/)).toBeTruthy()
  })

  it('runs the full anchor flow', async () => {
    const { svc, onAnchored } = renderPanel()
    await userEvent.upload(screen.getByLabelText('Portfolio file'), file())
    await userEvent.click(anchorButton())
    expect(await screen.findByText('Proof anchored')).toBeTruthy()
    expect(svc.storeProof).toHaveBeenCalledWith(HASH, 'QmCid')
    expect(svc.saveProof).toHaveBeenCalledWith(5, { portfolio_cid: 'QmCid', portfolio_hash: HASH, tx_hash: TX })
    const txLinks = screen.getAllByRole('link', { name: TX })
    expect(txLinks.some((l) => l.getAttribute('href') === `https://sepolia.etherscan.io/tx/${TX}`)).toBe(true)
    const cidLinks = screen.getAllByRole('link', { name: 'QmCid' })
    expect(cidLinks.some((l) => l.getAttribute('href') === 'https://gateway.pinata.cloud/ipfs/QmCid')).toBe(true)
    expect(onAnchored).toHaveBeenCalledWith(saved)
  })

  it('after success clears the chosen file and shows the proof details once', async () => {
    const { svc } = renderPanel({ application: saved })
    const input = screen.getByLabelText('Portfolio file') as HTMLInputElement
    await userEvent.upload(input, file())
    await userEvent.click(anchorButton())
    expect(await screen.findByText('Proof anchored')).toBeTruthy()
    expect(screen.queryByText('Current proof')).toBeNull()
    expect(screen.getAllByRole('link', { name: TX })).toHaveLength(1)
    expect(input.value).toBe('')
    expect(anchorButton()).toBeDisabled()
    expect(svc.storeProof).toHaveBeenCalledTimes(1)
  })

  it('shows the IPFS error and never calls the chain', async () => {
    const svc = services({ uploadToIpfs: vi.fn().mockRejectedValue(new Error('Pinata upload failed')) })
    renderPanel({ svc })
    await userEvent.upload(screen.getByLabelText('Portfolio file'), file())
    await userEvent.click(anchorButton())
    expect((await screen.findByRole('alert')).textContent).toMatch(/Pinata upload failed/)
    expect(svc.storeProof).not.toHaveBeenCalled()
    await waitFor(() => expect(anchorButton()).not.toBeDisabled())
  })

  it('shows "Transaction not sent" when the user rejects the tx', async () => {
    const svc = services({ storeProof: vi.fn().mockRejectedValue(new Error('User rejected the request')) })
    renderPanel({ svc })
    await userEvent.upload(screen.getByLabelText('Portfolio file'), file())
    await userEvent.click(anchorButton())
    expect((await screen.findByRole('alert')).textContent).toMatch(/Transaction not sent/)
    expect(svc.saveProof).not.toHaveBeenCalled()
  })

  it('keeps the button disabled until a file is chosen', async () => {
    renderPanel()
    expect(anchorButton()).toBeDisabled()
    await userEvent.upload(screen.getByLabelText('Portfolio file'), file())
    expect(anchorButton()).not.toBeDisabled()
  })

  it('calls onBack', async () => {
    const { onBack } = renderPanel()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(onBack).toHaveBeenCalled()
  })
})
