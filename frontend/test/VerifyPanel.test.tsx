// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { VerifyPanel } from '../src/components/VerifyPanel'
import { formatTimestamp } from '../src/lib/dates'
import type { ProofServices } from '../src/lib/proof'
import type { Application } from '../src/lib/types'

const HASH = ('0x' + 'ab'.repeat(32)) as `0x${string}`
const OTHER = '0x' + 'ef'.repeat(32)
const USER = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'
const TS = 1_700_000_000n

function makeApp(over: Partial<Application>): Application {
  return {
    id: 1,
    user_address: USER,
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

type VerifyServices = Pick<ProofServices, 'hashFile' | 'readVerify'>

function services(over: Partial<VerifyServices> = {}): VerifyServices {
  return {
    hashFile: vi.fn().mockResolvedValue(HASH),
    readVerify: vi.fn().mockResolvedValue({ exists: true, timestamp: TS }),
    ...over,
  }
}

const apps = [
  makeApp({ id: 1, company: 'Acme', role: 'Engineer', portfolio_hash: OTHER }),
  makeApp({ id: 2, company: 'Globex', role: 'Designer' }),
]

function renderPanel(svc: VerifyServices = services(), defaultAddress = USER) {
  render(<VerifyPanel services={svc} defaultAddress={defaultAddress} applications={apps} />)
  return svc
}

const file = () => new File(['portfolio'], 'cv.pdf', { type: 'application/pdf' })

async function chooseFileAndVerify() {
  await userEvent.upload(screen.getByLabelText('File to verify'), file())
  await userEvent.click(screen.getByRole('button', { name: 'Verify' }))
}

describe('VerifyPanel', () => {
  it('shows Verified with the anchored timestamp on a match', async () => {
    renderPanel()
    await chooseFileAndVerify()
    expect(await screen.findByText(/Verified/)).toBeTruthy()
    expect(screen.getByText(new RegExp(formatTimestamp(TS).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeTruthy()
  })

  it('shows not found when the hash is not on chain', async () => {
    renderPanel(services({ readVerify: vi.fn().mockResolvedValue({ exists: false, timestamp: 0n }) }))
    await chooseFileAndVerify()
    expect(await screen.findByText(/not found/i)).toBeTruthy()
  })

  it('reports Tampered against a selected application without reading the chain', async () => {
    const svc = renderPanel()
    const select = screen.getByLabelText('Compare against application')
    expect(screen.queryByRole('option', { name: 'Globex — Designer' })).toBeNull()
    await userEvent.selectOptions(select, 'Acme — Engineer')
    await chooseFileAndVerify()
    expect(await screen.findByText(/Tampered/)).toBeTruthy()
    expect(screen.getByText(OTHER)).toBeTruthy()
    expect(svc.readVerify).not.toHaveBeenCalled()
  })

  it('rejects an invalid wallet address', async () => {
    const svc = renderPanel()
    const input = screen.getByLabelText('Wallet address')
    await userEvent.clear(input)
    await userEvent.type(input, 'not-an-address')
    await chooseFileAndVerify()
    expect(await screen.findByText('Enter a valid wallet address')).toBeTruthy()
    expect(svc.hashFile).not.toHaveBeenCalled()
    expect(svc.readVerify).not.toHaveBeenCalled()
  })

  it('defaults the address field and verifies against it', async () => {
    const svc = renderPanel()
    expect((screen.getByLabelText('Wallet address') as HTMLInputElement).value).toBe(USER)
    await chooseFileAndVerify()
    await waitFor(() => expect(svc.readVerify).toHaveBeenCalledWith(USER, HASH))
  })

  it('shows chain read errors in an alert', async () => {
    renderPanel(services({ readVerify: vi.fn().mockRejectedValue(new Error('RPC unreachable')) }))
    await chooseFileAndVerify()
    expect((await screen.findByRole('alert')).textContent).toMatch(/RPC unreachable/)
  })
})
