import { useRef, useState } from 'react'
import { anchorPortfolio, type AnchorResult, type AnchorStep, type ProofServices } from '../lib/proof'
import type { Application } from '../lib/types'

const ETHERSCAN_TX = 'https://sepolia.etherscan.io/tx/'
const IPFS_GATEWAY = 'https://gateway.pinata.cloud/ipfs/'

const STEP_LABELS: Record<Exclude<AnchorStep, 'done'>, string> = {
  hashing: 'Hashing file (keccak256)…',
  uploading: 'Uploading to IPFS…',
  signing: 'Confirm the transaction in your wallet…',
  confirming: 'Waiting for Sepolia confirmation…',
  saving: 'Saving proof to your application…',
}

const STEP_ORDER = ['hashing', 'uploading', 'signing', 'confirming', 'saving'] as const
const STEP_SHORT = { hashing: 'Hash', uploading: 'Upload', signing: 'Sign', confirming: 'Confirm', saving: 'Save' } as const

interface Props {
  application: Application
  services: ProofServices
  canTransact: boolean
  onAnchored: (app: Application) => void
  onBack: () => void
}

function ProofDetails({ hash, cid, txHash }: { hash: string; cid: string | null; txHash: string }) {
  return (
    <dl>
      <dt>File hash</dt>
      <dd className="mono">{hash}</dd>
      {cid && (
        <>
          <dt>IPFS</dt>
          <dd className="mono">
            <a href={`${IPFS_GATEWAY}${cid}`} target="_blank" rel="noreferrer">
              {cid}
            </a>
          </dd>
        </>
      )}
      <dt>Transaction</dt>
      <dd className="mono">
        <a href={`${ETHERSCAN_TX}${txHash}`} target="_blank" rel="noreferrer">
          {txHash}
        </a>
      </dd>
    </dl>
  )
}

export function ProofPanel({ application, services, canTransact, onAnchored, onBack }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [step, setStep] = useState<AnchorStep | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AnchorResult | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const running = step !== null && step !== 'done'
  const { portfolio_hash: existingHash, portfolio_cid: existingCid, tx_hash: existingTx } = application

  async function handleAnchor() {
    if (!file) return
    setError(null)
    setResult(null)
    try {
      const r = await anchorPortfolio(services, application.id, file, setStep)
      setResult(r)
      // Clear the chosen file so one more click cannot anchor (and pay for) it again.
      setFile(null)
      if (fileInput.current) fileInput.current.value = ''
      onAnchored(r.application)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setStep(null)
    }
  }

  return (
    <section className="card">
      <div className="section-head">
        <h2>
          Portfolio proof — {application.company} · {application.role}
        </h2>
        <button className="btn" onClick={onBack}>
          Back
        </button>
      </div>

      {/* After a fresh anchor the "Proof anchored" card shows the same details; don't repeat them. */}
      {!result && existingHash && existingTx && (
        <div>
          <h3>Current proof</h3>
          <ProofDetails hash={existingHash} cid={existingCid} txHash={existingTx} />
          <p className="muted">Anchoring again adds a new timestamped proof; earlier proofs stay on-chain.</p>
        </div>
      )}

      <div className="field">
        <span>Portfolio file</span>
        <input
          type="file"
          className="file-input"
          aria-label="Portfolio file"
          ref={fileInput}
          disabled={running}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>

      <div className="form-actions">
        <button
          className="btn btn-primary"
          disabled={!file || !canTransact || running}
          onClick={() => void handleAnchor()}
        >
          Hash &amp; anchor on-chain
        </button>
      </div>
      {!canTransact && <p className="muted">Switch to Sepolia to anchor a proof.</p>}

      {running && step && (
        <>
          <ol className="stepper" aria-hidden="true">
            {STEP_ORDER.map((s, i) => {
              const cur = STEP_ORDER.indexOf(step as (typeof STEP_ORDER)[number])
              return (
                <li key={s} className={i < cur ? 'is-done' : i === cur ? 'is-active' : ''}>
                  <span className="stepper-dot">{i < cur ? '✓' : i + 1}</span>
                  <span className="stepper-label">{STEP_SHORT[s]}</span>
                </li>
              )
            })}
          </ol>
          <p className="alert" role="status">
            {STEP_LABELS[step as Exclude<AnchorStep, 'done'>]}
          </p>
        </>
      )}
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="alert alert-ok proof-success">
          <strong>Proof anchored</strong>
          <ProofDetails hash={result.hash} cid={result.cid} txHash={result.txHash} />
        </div>
      )}
    </section>
  )
}
