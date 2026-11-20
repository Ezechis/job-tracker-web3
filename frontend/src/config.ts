const env = import.meta.env

export const API_BASE_URL: string = (env.VITE_API_BASE_URL || 'http://localhost:3001').replace(/\/+$/, '')
export const PINATA_JWT: string = env.VITE_PINATA_JWT || ''
export const SEPOLIA_RPC_URL: string | undefined = env.VITE_SEPOLIA_RPC_URL || undefined
export const WALLETCONNECT_PROJECT_ID: string = env.VITE_WALLETCONNECT_PROJECT_ID || 'job-tracker-dev'
