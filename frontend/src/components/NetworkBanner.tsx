import { useAccount, useSwitchChain } from 'wagmi'
import { sepolia } from 'wagmi/chains'

export function useIsOnSepolia(): boolean {
  return useAccount().chainId === sepolia.id
}

export function NetworkBanner() {
  const { chainId, isConnected } = useAccount()
  const { switchChain, isPending, error } = useSwitchChain()
  // Without a connected wallet there is no network to switch; the ConnectGate handles that case.
  if (!isConnected || chainId === sepolia.id) return null
  return (
    <div className="alert alert-warn" role="status">
      <span>Wrong network — switch to Sepolia to anchor proofs</span>{' '}
      <button className="btn" disabled={isPending} onClick={() => switchChain({ chainId: sepolia.id })}>
        {isPending ? 'Switching…' : 'Switch to Sepolia'}
      </button>
      {error && <div className="alert-error">Could not switch network: {error.message}</div>}
    </div>
  )
}
