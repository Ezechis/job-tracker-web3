import { useMemo } from 'react'
import { useConfig } from 'wagmi'
import { readContract, waitForTransactionReceipt, writeContract } from 'wagmi/actions'
import { sepolia } from 'wagmi/chains'
import type { Address, Hex } from 'viem'
import { PINATA_JWT } from '../config'
import { registryAbi, registryAddress } from '../contract'
import { api } from '../lib/api'
import { hashFile } from '../lib/hash'
import { uploadToIpfs } from '../lib/ipfs'
import type { ProofServices } from '../lib/proof'

export function useProofServices(): ProofServices {
  const config = useConfig()
  return useMemo<ProofServices>(
    () => ({
      hashFile,
      uploadToIpfs: (file) => uploadToIpfs(file, { jwt: PINATA_JWT }),
      storeProof: (hash: Hex, cid: string) =>
        writeContract(config, {
          abi: registryAbi,
          address: registryAddress,
          functionName: 'storeProof',
          args: [hash, cid],
          chainId: sepolia.id,
        }),
      waitForReceipt: async (hash) => (await waitForTransactionReceipt(config, { hash, chainId: sepolia.id })).status,
      saveProof: (id, p) => api.updateApplication(id, p),
      readVerify: async (user: Address, hash: Hex) => {
        const [exists, timestamp] = (await readContract(config, {
          abi: registryAbi,
          address: registryAddress,
          functionName: 'verify',
          args: [user, hash],
          chainId: sepolia.id,
        })) as readonly [boolean, bigint]
        return { exists, timestamp }
      },
    }),
    [config],
  )
}
