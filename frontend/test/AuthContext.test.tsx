// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount, useSignMessage } from 'wagmi'
import { AuthProvider, useAuth } from '../src/hooks/AuthContext'
import { ApiError, api, setUnauthorizedHandler } from '../src/lib/api'

vi.mock('wagmi', () => ({ useAccount: vi.fn(), useSignMessage: vi.fn() }))
vi.mock('../src/lib/siwe', () => ({ buildSiweMessage: () => 'siwe-message' }))
vi.mock('../src/lib/api', async (importActual) => {
  const actual = await importActual<typeof import('../src/lib/api')>()
  return {
    ApiError: actual.ApiError,
    setUnauthorizedHandler: vi.fn(),
    api: { getNonce: vi.fn(), login: vi.fn(), logout: vi.fn(), listApplications: vi.fn() },
  }
})

const A = '0x1111111111111111111111111111111111111111'
const B = '0x2222222222222222222222222222222222222222'
const STORAGE_KEY = 'jt.sessionAddress'
const mockAccount = vi.mocked(useAccount)
const signMessageAsync = vi.fn()

type WalletStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected'
function setWallet(status: WalletStatus, address: string | undefined = status === 'connected' ? A : undefined) {
  mockAccount.mockReturnValue({ address, chainId: address ? 11155111 : undefined, status } as unknown as ReturnType<
    typeof useAccount
  >)
}

function Probe() {
  const auth = useAuth()
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      <p data-testid="notice">{auth.notice ?? ''}</p>
      <p data-testid="error">{auth.error ?? ''}</p>
      <button onClick={() => void auth.signIn()}>sign in</button>
    </div>
  )
}

function renderAuth() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const tree = () => (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>
  )
  const utils = render(tree())
  return { client, rerender: () => utils.rerender(tree()) }
}

const status = () => screen.getByTestId('status').textContent

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  vi.mocked(useSignMessage).mockReturnValue({ signMessageAsync } as unknown as ReturnType<typeof useSignMessage>)
  vi.mocked(api.logout).mockResolvedValue(undefined)
  vi.mocked(api.listApplications).mockResolvedValue([])
})

async function renderAuthenticated(wallet: WalletStatus = 'connected') {
  localStorage.setItem(STORAGE_KEY, A)
  setWallet(wallet)
  const r = renderAuth()
  await waitFor(() => expect(status()).toBe('authenticated'))
  return r
}

describe('AuthProvider', () => {
  it('signs in with nonce -> signMessage -> login, in that order', async () => {
    const calls: string[] = []
    vi.mocked(api.getNonce).mockImplementation(async () => {
      calls.push('nonce')
      return 'abcdef123456'
    })
    signMessageAsync.mockImplementation(async () => {
      calls.push('sign')
      return '0xsig'
    })
    vi.mocked(api.login).mockImplementation(async () => {
      calls.push('login')
      return { address: A }
    })
    setWallet('connected')
    renderAuth()
    await waitFor(() => expect(status()).toBe('anonymous'))
    expect(api.listApplications).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'sign in' }))

    await waitFor(() => expect(status()).toBe('authenticated'))
    expect(calls).toEqual(['nonce', 'sign', 'login'])
    expect(signMessageAsync).toHaveBeenCalledWith({ message: 'siwe-message' })
    expect(api.login).toHaveBeenCalledWith('siwe-message', '0xsig')
    expect(localStorage.getItem(STORAGE_KEY)).toBe(A)
  })

  it('page-load probe authenticates with a stored address', async () => {
    await renderAuthenticated()
    expect(api.listApplications).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(A)
  })

  it('page-load probe clears the stored session on a 401', async () => {
    localStorage.setItem(STORAGE_KEY, A)
    vi.mocked(api.listApplications).mockRejectedValue(new ApiError(401, 'Unauthorized'))
    setWallet('connected')
    renderAuth()
    await waitFor(() => expect(status()).toBe('anonymous'))
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('page-load probe keeps the stored address when the server is unreachable', async () => {
    localStorage.setItem(STORAGE_KEY, A)
    vi.mocked(api.listApplications).mockRejectedValue(new ApiError(0, 'Cannot reach the server'))
    setWallet('connected')
    renderAuth()
    await waitFor(() => expect(status()).toBe('anonymous'))
    expect(localStorage.getItem(STORAGE_KEY)).toBe(A)
  })

  it('signs out when the wallet switches to a different address', async () => {
    const { rerender } = await renderAuthenticated()
    setWallet('connected', B)
    rerender()
    await waitFor(() => expect(status()).toBe('anonymous'))
    expect(api.logout).toHaveBeenCalled()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('signs out when the wallet disconnects', async () => {
    const { rerender } = await renderAuthenticated()
    setWallet('disconnected')
    rerender()
    await waitFor(() => expect(status()).toBe('anonymous'))
    expect(api.logout).toHaveBeenCalled()
  })

  it('does not sign out while the wallet is reconnecting', async () => {
    const { rerender } = await renderAuthenticated('reconnecting')
    rerender()
    expect(status()).toBe('authenticated')
    expect(api.logout).not.toHaveBeenCalled()
    expect(localStorage.getItem(STORAGE_KEY)).toBe(A)
  })

  it('unauthorized handler sets anonymous and the expiry notice', async () => {
    await renderAuthenticated()
    const handler = vi.mocked(setUnauthorizedHandler).mock.calls.map((c) => c[0]).find((fn) => fn !== null)
    expect(handler).toBeTypeOf('function')
    act(() => handler!())
    expect(status()).toBe('anonymous')
    expect(screen.getByTestId('notice').textContent).toBe('Your session expired — please sign in again.')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('clears the react-query cache when the session ends', async () => {
    const { client, rerender } = await renderAuthenticated()
    client.setQueryData(['applications'], [{ id: 1 }])
    client.setQueryData(['reminders'], { due: [], overdue: [] })
    setWallet('connected', B)
    rerender()
    await waitFor(() => expect(status()).toBe('anonymous'))
    expect(client.getQueryData(['applications'])).toBeUndefined()
    expect(client.getQueryData(['reminders'])).toBeUndefined()
  })
})
