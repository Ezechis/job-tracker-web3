import { keccak256, type Hex } from 'viem'

export async function hashFile(file: Blob): Promise<Hex> {
  return keccak256(new Uint8Array(await file.arrayBuffer()))
}
