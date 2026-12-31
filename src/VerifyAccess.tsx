import { useState } from 'react'
import { LoaderCircle, ShieldCheck, ShieldX } from 'lucide-react'
import type { Address, PublicClient } from 'viem'
import { shortAddress } from './lib/chain'
import { formatTokenAmount } from './lib/display'
import { revealPaymentOnChain } from './lib/privatePayroll'
import { connectBrowserWallet, reconnectBrowserWallet, switchToPayflowChain, type WalletConnection } from './lib/wallet'
import {
  ACL_ADDRESS,
  classifyAddress,
  mapAccessResults,
  mapDecryptError,
  randomAddress,
  readAccess,
  shortHandle,
  summarizeAccess,
  type AccessRow,
  type DecryptFailure,
  type RunSnapshot,
} from './lib/verify'
import { isAddress } from 'viem'

type Props = { snapshot: RunSnapshot; contractAddress: Address; publicClient: PublicClient }

function AccessRows({ rows }: { rows: AccessRow[] }) {
  return (
    <div className="vp-table-scroll">
      <table className="vp-table">
        <thead><tr><th>Encrypted value</th><th>Handle</th><th>Result</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.label}</td>
              <td className="mono">{shortHandle(row.handle)}</td>
              <td>
                {row.state === 'unset' && <span className="vp-chip">Not set yet</span>}
                {row.state === 'can' && <span className="vp-chip vp-chip-yes"><ShieldCheck size={13} /> Can decrypt</span>}
                {row.state === 'cannot' && <span className="vp-chip vp-chip-no"><ShieldX size={13} /> Cannot decrypt</span>}
                {row.matchesDesign === false && <span className="vp-chip vp-chip-warn">Differs from design</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

async function checkAccount(props: Props, account: Address): Promise<AccessRow[]> {
  const answers = await readAccess(props.publicClient, account, props.snapshot.handles)
  const role = classifyAddress(account, props.snapshot, props.contractAddress)
  return mapAccessResults(props.snapshot.handles, answers, role, account)
}

export function AccessChecker(props: Props) {
  const { snapshot, contractAddress } = props
  const [address, setAddress] = useState('')
  const [rows, setRows] = useState<AccessRow[] | null>(null)
  const [checked, setChecked] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(value: string) {
    setAddress(value)
    setError(null)
    if (!isAddress(value)) {
      setError('Enter a valid 0x address.')
      return
    }
    setBusy(true)
    try {
      setRows(await checkAccount(props, value))
      setChecked(value)
    } catch {
      setError('The ACL contract could not be read. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="vp-card" aria-labelledby="vp-access-title">
      <h2 id="vp-access-title">Access checker</h2>
      <p className="vp-muted">Asks Zama&rsquo;s ACL contract (<span className="mono">{shortAddress(ACL_ADDRESS)}</span>) whether an address may decrypt each encrypted value of this run. Expected: the payroll contract and the administrator can decrypt everything, a recipient can decrypt only their own payment, anyone else nothing. In a run with one recipient the run total is the same value as that payment, so it shows as decryptable too.</p>
      <div className="vp-presets">
        <button type="button" className="vp-btn vp-btn-ghost" onClick={() => { void run(snapshot.administrator) }}>Administrator</button>
        {snapshot.recipients.map((recipient, index) => (
          <button type="button" className="vp-btn vp-btn-ghost" key={recipient.address} onClick={() => { void run(recipient.address) }}>Recipient {index + 1}</button>
        ))}
        <button type="button" className="vp-btn vp-btn-ghost" onClick={() => { void run(contractAddress) }}>Payroll contract</button>
        <button type="button" className="vp-btn vp-btn-ghost" onClick={() => { void run(randomAddress()) }}>Random address</button>
      </div>
      <form className="vp-inline-form" onSubmit={(event) => { event.preventDefault(); void run(address.trim()) }}>
        <label className="sr-only" htmlFor="vp-access-address">Address to check</label>
        <input id="vp-access-address" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="0x address to check" spellCheck={false} autoComplete="off" />
        <button type="submit" className="vp-btn" disabled={busy}>{busy ? <LoaderCircle size={15} className="spin" /> : 'Check access'}</button>
      </form>
      {error && <p className="vp-error" role="alert">{error}</p>}
      {rows && checked && (
        <div className="vp-result">
          <p><b className="mono">{shortAddress(checked)}</b> is a {classifyAddress(checked, snapshot, contractAddress)}. {summarizeAccess(rows)}</p>
          <AccessRows rows={rows} />
        </div>
      )}
    </section>
  )
}

export function RevealDemo(props: Props) {
  const { snapshot, contractAddress, publicClient } = props
  const [wallet, setWallet] = useState<WalletConnection | null>(null)
  const [target, setTarget] = useState<Address | ''>(snapshot.recipients[0]?.address ?? '')
  const [busy, setBusy] = useState(false)
  const [amount, setAmount] = useState<string | null>(null)
  const [failure, setFailure] = useState<DecryptFailure | null>(null)
  const [rows, setRows] = useState<AccessRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function connect() {
    setError(null)
    try {
      let connection = await connectBrowserWallet()
      if (connection.mode !== 'wallet') {
        setError('No browser wallet was detected. Install a wallet extension and refresh.')
        return
      }
      if (!connection.onCorrectChain) {
        await switchToPayflowChain()
        connection = (await reconnectBrowserWallet()) ?? connection
      }
      setWallet(connection)
    } catch {
      setError('The wallet connection was cancelled or failed.')
    }
  }

  async function tryReveal() {
    if (!wallet?.walletClient || !wallet.address || !target) return
    setBusy(true)
    setAmount(null)
    setFailure(null)
    setRows(null)
    const account = wallet.address
    try {
      setRows(await checkAccount(props, account))
    } catch {
      setRows(null)
    }
    try {
      const value = await revealPaymentOnChain({ walletClient: wallet.walletClient, publicClient, contractAddress, runId: snapshot.runId, recipient: target, account })
      setAmount(formatTokenAmount(value))
    } catch (revealError) {
      setFailure(mapDecryptError(revealError))
    } finally {
      setBusy(false)
    }
  }

  if (snapshot.recipients.length === 0) return null

  return (
    <section className="vp-card" aria-labelledby="vp-reveal-title">
      <h2 id="vp-reveal-title">Unauthorized reveal demo</h2>
      <p className="vp-muted">Connect any wallet and try to decrypt a payment. An authorized wallet sees the amount. Any other wallet is refused. Nothing is sent on-chain, you only sign a decryption permit.</p>
      <div className="vp-inline-form">
        <label className="sr-only" htmlFor="vp-reveal-target">Payment to reveal</label>
        <select id="vp-reveal-target" value={target} onChange={(event) => setTarget(event.target.value as Address)}>
          {snapshot.recipients.map((recipient, index) => <option key={recipient.address} value={recipient.address}>Payment {index + 1} ({shortAddress(recipient.address)})</option>)}
        </select>
        {wallet?.address
          ? <button type="button" className="vp-btn" disabled={busy || !target} onClick={() => { void tryReveal() }}>{busy ? <LoaderCircle size={15} className="spin" /> : 'Try to reveal this payment with my connected wallet'}</button>
          : <button type="button" className="vp-btn" onClick={() => { void connect() }}>Connect wallet</button>}
      </div>
      {wallet?.address && <p className="vp-muted">Connected: <span className="mono">{shortAddress(wallet.address)}</span></p>}
      {error && <p className="vp-error" role="alert">{error}</p>}
      {amount && <p className="vp-success" role="status">Authorized. This wallet decrypted the payment: <b>{amount}</b></p>}
      {failure && <p className={failure.kind === 'unauthorized' ? 'vp-denied' : 'vp-error'} role="alert">{failure.message}</p>}
      {rows && wallet?.address && (
        <div className="vp-result">
          <p>Access check for the connected wallet. {summarizeAccess(rows)}</p>
          <AccessRows rows={rows} />
        </div>
      )}
    </section>
  )
}
