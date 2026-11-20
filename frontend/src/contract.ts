import type { Abi } from 'viem'
import deployment from '../../shared/deployment.json'

export const registryAddress = deployment.address as `0x${string}`
export const registryAbi = deployment.abi as Abi
