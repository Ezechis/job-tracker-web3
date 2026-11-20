import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAccount, useSignMessage } from 'wagmi'
import { api, setUnauthorizedHandler } from '../lib/api'
import { buildSiweMessage } from '../lib/siwe'

const STORAGE_KEY = 'jt.sessionAddress'
const read = () => {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}
const write = (v: string | null) => {
  try {
    if (v) localStorage.setItem(STORAGE_KEY, v)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable */
  }
}

type Status = 'checking' | 'anonymous' | 'authenticated'
interface AuthValue {
  status: Status
  sessionAddress: string | null
  busy: boolean
  error: string | null
  notice: string | null
  signIn(): Promise<void>
  signOut(): Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { address, chainId, status: walletStatus } = useAccount()
  const { signMessageAsync } = useSignMessage()
  const [status, setStatus] = useState<Status>('checking')
  const [sessionAddress, setSessionAddress] = useState<string | null>(read)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const clearSession = useCallback(() => {
    write(null)
    setSessionAddress(null)
    setStatus('anonymous')
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!read()) {
      setStatus('anonymous')
      return
    }
    api
      .listApplications()
      .then(() => {
        if (!cancelled) setStatus('authenticated')
      })
      .catch(() => {
        if (!cancelled) clearSession()
      })
    return () => {
      cancelled = true
    }
  }, [clearSession])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession()
      setNotice('Your session expired — please sign in again.')
    })
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  const signOut = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* cookie may already be gone */
    }
    clearSession()
  }, [clearSession])

  const signIn = useCallback(async () => {
    if (!address || !chainId) {
      setError('Connect your wallet first.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const nonce = await api.getNonce()
      const message = buildSiweMessage({
        address,
        chainId,
        nonce,
        host: window.location.host,
        origin: window.location.origin,
      })
      const signature = await signMessageAsync({ message })
      const { address: who } = await api.login(message, signature)
      write(who)
      setSessionAddress(who)
      setStatus('authenticated')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }, [address, chainId, signMessageAsync])

  // Only 'disconnected' triggers sign-out; wagmi's initial 'reconnecting'/'connecting' states are ignored.
  useEffect(() => {
    if (status !== 'authenticated') return
    const switched = address && sessionAddress && address.toLowerCase() !== sessionAddress.toLowerCase()
    if (switched || walletStatus === 'disconnected') void signOut()
  }, [status, address, sessionAddress, walletStatus, signOut])

  const value = useMemo<AuthValue>(
    () => ({ status, sessionAddress, busy, error, notice, signIn, signOut }),
    [status, sessionAddress, busy, error, notice, signIn, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
