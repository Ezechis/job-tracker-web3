const PINATA_URL = 'https://uploads.pinata.cloud/v3/files'

export interface UploadOptions {
  jwt: string
  fetchFn?: typeof fetch
  attempts?: number
}

export async function uploadToIpfs(file: File, { jwt, fetchFn = fetch, attempts = 3 }: UploadOptions): Promise<string> {
  if (!jwt) throw new Error('IPFS upload is not configured: set VITE_PINATA_JWT in frontend/.env')
  let lastError: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      const body = new FormData()
      body.append('file', file, file.name)
      body.append('network', 'public')
      const res = await fetchFn(PINATA_URL, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body })
      if (!res.ok) throw new Error(`Pinata responded ${res.status}`)
      const data = (await res.json()) as { data?: { cid?: string } }
      const cid = data.data?.cid
      if (!cid) throw new Error('Pinata response missing cid')
      return cid
    } catch (err) {
      lastError = err
    }
  }
  throw new Error(`IPFS upload failed after ${attempts} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}
