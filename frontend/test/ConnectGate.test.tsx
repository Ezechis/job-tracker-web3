// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount } from 'wagmi'
import { useAuth } from '../src/hooks/AuthContext'
import { ConnectGate } from '../src/components/ConnectGate'

vi.mock('wagmi', () => ({ useAccount: vi.fn() }))
vi.mock('@rainbow-me/rainbowkit', () => ({ ConnectButton: () => <button>Connect Wallet</button> }))
vi.mock('../src/hooks/AuthContext', () => ({ useAuth: vi.fn() }))

const mockAccount = vi.mocked(useAccount)
const mockAuth = vi.mocked(useAuth)

function setWallet(connected: boolean) {
  mockAccount.mockReturnValue({
    isConnected: connected,
    status: connected ? 'connected' : 'disconnected',
    address: connected ? '0x1111111111111111111111111111111111111111' : undefined,
  } as unknown as ReturnType<typeof useAccount>)
}

function setAuth(overrides: Partial<ReturnType<typeof useAuth>> = {}) {
  const value = {
    status: 'anonymous' as const,
    sessionAddress: null,
    busy: false,
    error: null,
    notice: null,
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
  mockAuth.mockReturnValue(value)
  return value
}

const gate = () =>
  render(
    <ConnectGate>
      <p>secret content</p>
    </ConnectGate>,
  )

describe('ConnectGate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the connect button and hides children when the wallet is disconnected', () => {
    setWallet(false)
    setAuth()
    gate()
    expect(screen.getByRole('button', { name: 'Connect Wallet' })).toBeInTheDocument()
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
  })

  it('offers Sign in with Ethereum when connected but anonymous and calls signIn on click', async () => {
    setWallet(true)
    const auth = setAuth()
    gate()
    const btn = screen.getByRole('button', { name: 'Sign in with Ethereum' })
    await userEvent.click(btn)
    expect(auth.signIn).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
  })

  it('renders children when connected and authenticated', () => {
    setWallet(true)
    setAuth({ status: 'authenticated', sessionAddress: '0x1111111111111111111111111111111111111111' })
    gate()
    expect(screen.getByText('secret content')).toBeInTheDocument()
  })

  it('displays the notice when anonymous', () => {
    setWallet(true)
    setAuth({ notice: 'Your session expired — please sign in again.' })
    gate()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session expired — please sign in again.')
  })
})
