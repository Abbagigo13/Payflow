import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ChevronRight, LoaderCircle, WalletCards, X } from 'lucide-react'
import {
  discoverWalletProviders,
  knownWalletOrder,
  walletLabels,
  type DiscoveredWallet,
  type KnownWalletId,
  type WalletId,
} from './lib/wallet'

/** Brand colours for the letter badge shown when a wallet is not installed and so has no icon of its own. */
const brandColors: Record<KnownWalletId, string> = {
  okx: 'linear-gradient(135deg, #1b1b1b, #000)',
  metamask: 'linear-gradient(135deg, #f6851b, #e2761b)',
  rabby: 'linear-gradient(135deg, #8697ff, #5d6dff)',
  subwallet: 'linear-gradient(135deg, #004bff, #4cd9ac)',
  phantom: 'linear-gradient(135deg, #ab9ff2, #6d5bd0)',
  walletconnect: 'linear-gradient(135deg, #3b99fc, #2a7de1)',
}

export function WalletIcon({ name, icon, brand }: { name: string; icon?: string; brand?: string }) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [icon])

  if (icon && !failed) {
    return <span className="wc-logo wc-logo-image" aria-hidden="true"><img src={icon} alt="" width={36} height={36} decoding="async" onError={() => setFailed(true)} /></span>
  }
  return <span className="wc-logo wc-logo-fallback" style={brand ? { background: brand } : undefined} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
}

type Row = {
  id: WalletId
  name: string
  icon?: string
  rdns?: string
  detected: boolean
  brand?: string
}

/** Detected wallets first (curated ones in a fixed order, then any other EIP-6963 wallet), then the rest. */
export function buildWalletRows(discovered: Map<WalletId, DiscoveredWallet>): { detected: Row[]; other: Row[] } {
  const detected: Row[] = []
  for (const id of knownWalletOrder) {
    const wallet = discovered.get(id)
    if (wallet) detected.push({ id, name: wallet.info?.name || walletLabels[id], icon: wallet.info?.icon, rdns: wallet.info?.rdns, detected: true, brand: brandColors[id] })
  }
  const extras = [...discovered.values()]
    .filter((wallet) => !(knownWalletOrder as string[]).includes(wallet.id))
    .sort((a, b) => (a.info?.name ?? '').localeCompare(b.info?.name ?? ''))
  for (const wallet of extras) {
    detected.push({ id: wallet.id, name: wallet.info?.name || 'Browser wallet', icon: wallet.info?.icon, rdns: wallet.info?.rdns, detected: true })
  }
  const other: Row[] = knownWalletOrder
    .filter((id) => !discovered.has(id))
    .map((id) => ({ id, name: walletLabels[id], detected: false, brand: brandColors[id] }))
  return { detected, other }
}

export default function WalletConnectModal({ connectingId, error, onClose, onSelect, onDemo, allowDemo = true }: {
  connectingId: WalletId | null
  error: string | null
  onClose: () => void
  onSelect: (walletId: WalletId) => void
  onDemo: () => void
  allowDemo?: boolean
}) {
  const [discovered, setDiscovered] = useState<Map<WalletId, DiscoveredWallet>>(new Map())
  const [scanning, setScanning] = useState(true)

  useEffect(() => {
    let cancelled = false
    // Some extensions announce a moment after page load, so wait a little longer than the default.
    discoverWalletProviders(450).then((providers) => {
      if (!cancelled) setDiscovered(providers)
    }).catch(() => undefined).finally(() => {
      if (!cancelled) setScanning(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !connectingId) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [connectingId, onClose])

  const { detected, other } = useMemo(() => buildWalletRows(discovered), [discovered])

  const renderRow = (row: Row) => {
    const isConnecting = connectingId === row.id
    return (
      <button
        className={`wc-option ${row.detected ? 'wc-option-detected' : 'wc-option-missing'}`}
        key={row.id}
        onClick={() => onSelect(row.id)}
        disabled={Boolean(connectingId)}
        data-rdns={row.rdns}
        title={row.rdns ? `${row.name} (${row.rdns})` : row.name}
      >
        <WalletIcon name={row.name} icon={row.icon} brand={row.brand} />
        <span className="wc-option-copy">
          <b>{row.name}</b>
          <small>{row.detected ? 'Detected in this browser' : 'Not detected. Install to use it'}</small>
        </span>
        {isConnecting ? <LoaderCircle className="spin" size={18} /> : <ChevronRight size={18} />}
      </button>
    )
  }

  return (
    <div className="wc-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !connectingId) onClose() }}>
      <section className="wc-modal" role="dialog" aria-modal="true" aria-labelledby="wc-title">
        <div className="wc-head">
          <span className="wc-eyebrow"><WalletCards size={14} /> Connect wallet</span>
          <button className="wc-close" onClick={onClose} disabled={Boolean(connectingId)} aria-label="Close wallet dialog"><X size={18} /></button>
        </div>
        <h2 id="wc-title">Choose your wallet</h2>
        <p className="wc-sub">Use a browser extension you already have. Every wallet installed in this browser is listed first.</p>
        {error && <div className="form-error wc-error">{error}</div>}
        {detected.length > 0 && <div className="wc-section">Installed in this browser</div>}
        {detected.length === 0 && scanning && <div className="wc-section wc-scanning"><LoaderCircle className="spin" size={13} /> Looking for wallets…</div>}
        <div className="wc-list">{detected.map(renderRow)}</div>
        {other.length > 0 && <div className="wc-section">{detected.length > 0 ? 'More wallets' : 'Supported wallets'}</div>}
        <div className="wc-list">{other.map(renderRow)}</div>
        <div className="wc-list wc-list-last">
          <button className="wc-option wc-option-missing" disabled aria-disabled="true" title="WalletConnect is not configured in this build">
            <WalletIcon name={walletLabels.walletconnect} brand={brandColors.walletconnect} />
            <span className="wc-option-copy">
              <b>{walletLabels.walletconnect}</b>
              <small>Not available in this build</small>
            </span>
          </button>
        </div>
        {allowDemo && <button className="wc-demo" onClick={onDemo} disabled={Boolean(connectingId)}>Continue in demo mode <ArrowRight size={15} /></button>}
        <div className="wc-foot"><span className="wc-dot" /> BNB testnet only · BNB testnet is added and selected for you</div>
      </section>
    </div>
  )
}
