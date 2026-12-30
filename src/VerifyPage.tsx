import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowUpRight, Check, Copy, Download, LoaderCircle, Search } from 'lucide-react'
import { PublicHeader } from './PublicHeader'
import { SiteFooter } from './SiteFooter'
import { AccessChecker, RevealDemo } from './VerifyAccess'
import { explorerAddressUrl, explorerTransactionUrl, shortAddress } from './lib/chain'
import { eventLabel } from './lib/eventLabels'
import { formatClaimDeadline } from './lib/display'
import { payrollContractAddress } from './lib/privatePayroll'
import { createPayflowPublicClient } from './lib/wallet'
import { exportRunCsv } from './lib/exportRun'
import { parseRunParam, readRunEvents, readRunSnapshot, shortHandle, type EventScan, type RunSnapshot } from './lib/verify'

const TOKEN_ADDRESS = import.meta.env.VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS || '0xbD875FBC6048461f703691793049Da082CeF9e78'

function formatTime(timestamp: number | undefined): string {
  return timestamp ? new Date(timestamp * 1000).toLocaleString() : 'Unknown'
}

function CopyHandle({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="vp-copy"
      aria-label={`Copy handle ${shortHandle(value)}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        })
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="vp-stat"><span>{label}</span><b>{value}</b></div>
}

export default function VerifyPage() {
  const contractAddress = payrollContractAddress()
  const publicClient = useMemo(() => createPayflowPublicClient(), [])
  const initial = parseRunParam(window.location.search)
  const [input, setInput] = useState(initial === null ? '0' : String(initial))
  const [runId, setRunId] = useState<number | null>(initial)
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null)
  const [scan, setScan] = useState<EventScan | null>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [scanError, setScanError] = useState(false)

  const load = useCallback(async (id: number) => {
    if (!contractAddress) return
    setLoading(true)
    setError(null)
    setSnapshot(null)
    setScan(null)
    setScanError(false)
    let next: RunSnapshot
    try {
      next = await readRunSnapshot(publicClient, contractAddress, id)
    } catch {
      setError(`Run ${id} could not be read. It may not exist yet, or the network is busy.`)
      setLoading(false)
      return
    }
    setSnapshot(next)
    setLoading(false)
    setProgress('Scanning events…')
    try {
      setScan(await readRunEvents(publicClient, contractAddress, id, next.createdAt, (done, total) => setProgress(`Scanning events… ${done} of ${total} block ranges`)))
    } catch {
      setScanError(true)
    } finally {
      setProgress(null)
    }
  }, [contractAddress, publicClient])

  useEffect(() => {
    if (runId !== null) void load(runId)
  }, [runId, load])

  async function exportCsv() {
    if (!contractAddress || !snapshot) return
    setExporting(true)
    try {
      await exportRunCsv({ publicClient, contractAddress, runId: snapshot.runId })
    } catch {
      setError('The CSV could not be created. Try again in a moment.')
    } finally {
      setExporting(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const id = parseRunParam(`?run=${input.trim()}`)
    if (id === null) {
      setError('Enter a run number such as 0.')
      return
    }
    window.history.replaceState(null, '', `/verify?run=${id}`)
    if (id === runId) void load(id)
    else setRunId(id)
  }

  return (
    <div className="lp-page vp-page">
      <PublicHeader />
      <main className="vp-main">
        <div className="vp-wrap">
          <p className="legal-kicker">Public verification</p>
          <h1>Verify a payroll run</h1>
          <p className="vp-lede">Everything on this page is read straight from BNB testnet. No wallet is needed to look. No amounts are shown because none are public.</p>

          {!contractAddress ? (
            <p className="vp-error" role="alert">No payroll contract is configured for this deployment (<code>VITE_PAYFLOW_PAYROLL_ADDRESS</code> is empty).</p>
          ) : (
            <>
              <form className="vp-inline-form" onSubmit={submit}>
                <label className="sr-only" htmlFor="vp-run">Run number</label>
                <input id="vp-run" inputMode="numeric" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Run number, e.g. 0" />
                <button type="submit" className="vp-btn" disabled={loading}>{loading ? <LoaderCircle size={15} className="spin" /> : <Search size={15} />} Look up run</button>
              </form>
              <p className="vp-muted">
                Contract <a href={explorerAddressUrl(contractAddress)} target="_blank" rel="noreferrer" className="mono">{shortAddress(contractAddress)} <ArrowUpRight size={12} /></a>
                {' · '}Token <a href={explorerAddressUrl(TOKEN_ADDRESS)} target="_blank" rel="noreferrer" className="mono">{shortAddress(TOKEN_ADDRESS)} <ArrowUpRight size={12} /></a>
              </p>
              {error && <p className="vp-error" role="alert">{error}</p>}
              {loading && <p className="vp-muted" role="status">Reading run {runId}…</p>}
            </>
          )}

          {snapshot && contractAddress && (
            <>
              <section className="vp-card" aria-labelledby="vp-summary-title">
                <h2 id="vp-summary-title">Run {snapshot.runId}</h2>
                <div className="vp-stats">
                  <Stat label="Status" value={snapshot.status} />
                  <Stat label="Recipients" value={String(snapshot.recipientCount)} />
                  <Stat label="Claimed" value={`${snapshot.claimedCount} of ${snapshot.recipientCount}`} />
                  <Stat label="Created" value={formatTime(snapshot.createdAt)} />
                  <Stat label="Claim deadline" value={snapshot.claimDeadline > 0 ? formatClaimDeadline(snapshot.claimDeadline) : 'Claims not open'} />
                  <Stat label="Funding submitted" value={snapshot.fundingSubmitted ? 'Yes' : 'No'} />
                </div>
                <div><button type="button" className="vp-btn vp-btn-ghost" disabled={exporting} onClick={() => { void exportCsv() }}>{exporting ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />} Export CSV (public data)</button></div>
                <p className="vp-muted">Administrator <a className="mono" href={explorerAddressUrl(snapshot.administrator)} target="_blank" rel="noreferrer">{shortAddress(snapshot.administrator)}</a></p>
              </section>

              <section className="vp-card" aria-labelledby="vp-events-title">
                <h2 id="vp-events-title">Event timeline</h2>
                <p className="vp-banner">No amounts are shown because none are public.</p>
                {progress && <p className="vp-muted" role="status">{progress}</p>}
                {(scanError || (scan && scan.failedRanges > 0)) && <p className="vp-error" role="alert">Some event history could not be loaded. Public RPC nodes prune old blocks, so older events may be missing here. The run data above is read directly from the contract and is not affected. To see the full history, set <code>VITE_BNB_TESTNET_RPC_URL</code> to an archive-capable endpoint.</p>}
                {scan && !scan.complete && scan.failedRanges === 0 && <p className="vp-muted">Showing events up to block {scan.toBlock.toString()}. Newer events may exist beyond the scanned range.</p>}
                {scan && scan.events.length === 0 && <p className="vp-muted">No events found in the scanned range (blocks {scan.fromBlock.toString()} to {scan.toBlock.toString()}).</p>}
                {scan && scan.events.length > 0 && (
                  <div className="vp-table-scroll">
                    <table className="vp-table">
                      <thead><tr><th>Event</th><th>Block</th><th>Time</th><th>Transaction</th></tr></thead>
                      <tbody>
                        {scan.events.map((item) => (
                          <tr key={item.id}>
                            <td>{eventLabel(item.eventName).title}{item.recipient ? <span className="vp-muted"> · {shortAddress(item.recipient)}</span> : null}</td>
                            <td className="mono">{item.blockNumber.toString()}</td>
                            <td>{formatTime(item.timestamp)}</td>
                            <td><a className="mono" href={explorerTransactionUrl(item.txHash)} target="_blank" rel="noreferrer">{item.txHash.slice(0, 10)}…{item.txHash.slice(-4)} <ArrowUpRight size={12} /></a></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="vp-card" aria-labelledby="vp-handles-title">
                <h2 id="vp-handles-title">Encrypted handles</h2>
                <p className="vp-muted">A handle is a reference to an encrypted value. It is public and reveals nothing by itself.</p>
                {snapshot.recipients.length === 0 ? <p className="vp-muted">This run has no recipients yet.</p> : (
                  <div className="vp-table-scroll">
                    <table className="vp-table">
                      <thead><tr><th>Recipient</th><th>Claimed</th><th>Payment handle</th></tr></thead>
                      <tbody>
                        {snapshot.recipients.map((recipient) => (
                          <tr key={recipient.address}>
                            <td><a className="mono" href={explorerAddressUrl(recipient.address)} target="_blank" rel="noreferrer">{shortAddress(recipient.address)}</a></td>
                            <td>{recipient.claimed ? 'true' : 'false'}</td>
                            <td><span className="mono">{shortHandle(recipient.handle)}</span> <CopyHandle value={recipient.handle} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <AccessChecker snapshot={snapshot} contractAddress={contractAddress} publicClient={publicClient} />
              <RevealDemo snapshot={snapshot} contractAddress={contractAddress} publicClient={publicClient} />
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
