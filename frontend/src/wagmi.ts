import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { http } from 'wagmi'
import { sepolia } from 'wagmi/chains'
import { SEPOLIA_RPC_URL, WALLETCONNECT_PROJECT_ID } from './config'

export const wagmiConfig = getDefaultConfig({
  appName: 'Job Tracker Web3',
  projectId: WALLETCONNECT_PROJECT_ID,
  chains: [sepolia],
  transports: { [sepolia.id]: http(SEPOLIA_RPC_URL) },
  ssr: false,
})
