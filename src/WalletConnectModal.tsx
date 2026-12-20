import { useEffect, useState } from 'react'
import { ArrowRight, ChevronRight, LoaderCircle, WalletCards, X } from 'lucide-react'
import { discoverWalletProviders, type Eip6963ProviderInfo, type WalletId } from './lib/wallet'

export type WalletChoice = {
  id: WalletId
  name: string
  description: string
}

export const walletChoices: WalletChoice[] = [
  { id: 'okx', name: 'OKX Wallet', description: 'Browser extension' },
  { id: 'metamask', name: 'MetaMask', description: 'Browser extension' },
  { id: 'subwallet', name: 'SubWallet', description: 'Browser extension' },
  { id: 'phantom', name: 'Phantom', description: 'Browser extension' },
  { id: 'walletconnect', name: 'WalletConnect', description: 'Scan a QR code with your phone' },
]

export function WalletIcon({ name, icon }: { name: string; icon?: string }) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [icon])

  if (icon && !failed) {
    return <span className="wc-logo wc-logo-image" aria-hidden="true"><img src={icon} alt="" onError={() => setFailed(true)} /></span>
  }
  return <span className="wc-logo wc-logo-fallback" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
}

export default function WalletConnectModal({ connectingId, error, onClose, onSelect, onDemo, allowDemo = true }: {
  connectingId: WalletId | null
  error: string | null
  onClose: () => void
  onSelect: (walletId: WalletId) => void
  onDemo: () => void
  allowDemo?: boolean
}) {
  const [discovered, setDiscovered] = useState<Partial<Record<WalletId, Eip6963ProviderInfo>>>({})

  useEffect(() => {
    let cancelled = false
    discoverWalletProviders().then((providers) => {
      if (cancelled) return
      setDiscovered({
        okx: providers.get('okx')?.info,
        metamask: providers.get('metamask')?.info,
        subwallet: providers.get('subwallet')?.info,
        phantom: providers.get('phantom')?.info,
      })
    }).catch(() => undefined)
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

  return (
    <div className="wc-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !connectingId) onClose() }}>
      <section className="wc-modal" role="dialog" aria-modal="true" aria-labelledby="wc-title">
        <div className="wc-head">
          <span className="wc-eyebrow"><WalletCards size={14} /> Connect wallet</span>
          <button className="wc-close" onClick={onClose} disabled={Boolean(connectingId)} aria-label="Close wallet dialog"><X size={18} /></button>
        </div>
        <h2 id="wc-title">Choose your wallet</h2>
        <p className="wc-sub">Use a browser extension you already have, or scan with a mobile wallet.</p>
        {error && <div className="form-error wc-error">{error}</div>}
        <div className="wc-list">
          {walletChoices.map((wallet) => {
            const isConnecting = connectingId === wallet.id
            const info = discovered[wallet.id]
            const displayName = info?.name || wallet.name
            return (
              <button
                className={`wc-option ${info ? 'wc-option-detected' : ''}`}
                key={wallet.id}
                onClick={() => onSelect(wallet.id)}
                disabled={Boolean(connectingId)}
                data-rdns={info?.rdns}
                title={info?.rdns ? `${displayName} (${info.rdns})` : displayName}
              >
                <WalletIcon name={displayName} icon={info?.icon} />
                <span className="wc-option-copy">
                  <b>{displayName}</b>
                  <small>{info ? 'Detected in this browser' : wallet.description}</small>
                </span>
                {isConnecting ? <LoaderCircle className="spin" size={18} /> : <ChevronRight size={18} />}
              </button>
            )
          })}
        </div>
        {allowDemo && <button className="wc-demo" onClick={onDemo} disabled={Boolean(connectingId)}>Continue in demo mode <ArrowRight size={15} /></button>}
        <div className="wc-foot"><span className="wc-dot" /> BNB testnet only · BNB testnet is added and selected for you</div>
      </section>
    </div>
  )
}
