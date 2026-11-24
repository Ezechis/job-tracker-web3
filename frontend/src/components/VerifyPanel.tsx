import { useState, type FormEvent } from 'react'
import { isAddress } from 'viem'
import { formatTimestamp } from '../lib/dates'
import { verifyPortfolio, type ProofServices, type VerifyResult } from '../lib/proof'
import type { Application } from '../lib/types'

interface Props {
  services: Pick<ProofServices, 'hashFile' | 'readVerify'>
  defaultAddress: string
  applications: Application[]
}

function ResultCard({ result }: { result: VerifyResult }) {
  switch (result.status) {
    case 'verified':
      return (
        <div className="alert alert-ok verify-result" role="status">
          <p className="verify-headline">✅ Verified — this exact file was anchored on {formatTimestamp(result.timestamp)}</p>
          <p className="mono">{result.hash}</p>
        </div>
      )
    case 'tampered':
      return (
        <div className="alert alert-error verify-result" role="status">
          <p className="verify-headline">❌ Tampered — this file's hash does not match the anchored proof</p>
          <dl>
            <dt>Expected</dt>
            <dd className="mono">{result.expected}</dd>
            <dt>Actual</dt>
            <dd className="mono">{result.hash}</dd>
          </dl>
        </div>
      )
    case 'not-found':
      return (
        <div className="alert alert-warn verify-result" role="status">
          <p className="verify-headline">❌ Not found — no proof for this file hash exists for that wallet</p>
          <p className="mono">{result.hash}</p>
        </div>
      )
  }
}

export function VerifyPanel({ services, defaultAddress, applications }: Props) {
  const [address, setAddress] = useState(defaultAddress)
  const [appId, setAppId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [addressError, setAddressError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const [running, setRunning] = useState(false)

  const anchored = applications.filter((a) => a.portfolio_hash)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    const user = address.trim()
    setResult(null)
    setError(null)
    if (!isAddress(user)) {
      setAddressError('Enter a valid wallet address')
      return
    }
    setAddressError(null)
    const expected = anchored.find((a) => String(a.id) === appId)?.portfolio_hash ?? null
    setRunning(true)
    try {
      setResult(await verifyPortfolio(services, user, file, expected))
    } catch (err) {
      setError(`Could not verify: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setRunning(false)
    }
  }

  return (
    <section className="card">
      <h2>Verify a portfolio file</h2>
      <p className="muted">Check whether a file was anchored on Sepolia by a wallet. Nothing is uploaded.</p>
      <form onSubmit={(e) => void handleSubmit(e)} noValidate>
        <div className="field">
          <span>Wallet address</span>
          <input
            aria-label="Wallet address"
            className="mono"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            aria-invalid={addressError ? true : undefined}
          />
          {addressError && <span className="field-error">{addressError}</span>}
        </div>
        {anchored.length > 0 && (
          <div className="field">
            <span>Compare against application (optional)</span>
            <select aria-label="Compare against application" value={appId} onChange={(e) => setAppId(e.target.value)}>
              <option value="">— Any proof for this wallet —</option>
              {anchored.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.company} — {a.role}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <span>File to verify</span>
          <input type="file" className="file-input" aria-label="File to verify" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!file || running}>
            {running ? 'Verifying…' : 'Verify'}
          </button>
        </div>
      </form>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {result && <ResultCard result={result} />}
    </section>
  )
}
