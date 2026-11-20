// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount, useSwitchChain } from 'wagmi'
import { NetworkBanner, useIsOnSepolia } from '../src/components/NetworkBanner'

// Only useAccount is provided: if the code read the configured chain (useChainId) instead of
// the wallet's chain (useAccount().chainId), these tests would fail.
vi.mock('wagmi', () => ({ useAccount: vi.fn(), useSwitchChain: vi.fn() }))

const SEPOLIA = 11155111
const switchChain = vi.fn()

function setAccount(isConnected: boolean, chainId?: number) {
  vi.mocked(useAccount).mockReturnValue({ isConnected, chainId } as unknown as ReturnType<typeof useAccount>)
}

function OnSepolia() {
  return <p data-testid="on-sepolia">{String(useIsOnSepolia())}</p>
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(useSwitchChain).mockReturnValue({ switchChain, isPending: false, error: null } as unknown as ReturnType<
    typeof useSwitchChain
  >)
})

describe('NetworkBanner', () => {
  it('shows a switch button when the wallet is on another chain', async () => {
    setAccount(true, 1)
    render(<NetworkBanner />)
    expect(screen.getByRole('status')).toHaveTextContent('Wrong network')
    await userEvent.click(screen.getByRole('button', { name: 'Switch to Sepolia' }))
    expect(switchChain).toHaveBeenCalledWith({ chainId: SEPOLIA })
  })

  it('renders nothing when the wallet is on Sepolia', () => {
    setAccount(true, SEPOLIA)
    const { container } = render(<NetworkBanner />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when no wallet is connected', () => {
    setAccount(false)
    const { container } = render(<NetworkBanner />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('useIsOnSepolia', () => {
  it('is true only when the wallet chainId is Sepolia', () => {
    setAccount(true, SEPOLIA)
    const { rerender } = render(<OnSepolia />)
    expect(screen.getByTestId('on-sepolia').textContent).toBe('true')
    setAccount(true, 1)
    rerender(<OnSepolia />)
    expect(screen.getByTestId('on-sepolia').textContent).toBe('false')
  })
})
