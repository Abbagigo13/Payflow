import { useEffect, useState } from 'react'
import { ArrowRight, ChevronRight, LoaderCircle, WalletCards, X } from 'lucide-react'
import { discoverWalletProviders, type WalletId } from './lib/wallet'

export type WalletChoice = {
  id: WalletId
  name: string
  description: string
  logo: string
}

export const walletChoices: WalletChoice[] = [
  { id: 'okx', name: 'OKX Wallet', description: 'Browser extension', logo: 'okx' },
  { id: 'metamask', name: 'MetaMask', description: 'Browser extension', logo: 'metamask' },
  { id: 'subwallet', name: 'SubWallet', description: 'Browser extension', logo: 'subwallet' },
  { id: 'phantom', name: 'Phantom', description: 'Browser extension', logo: 'phantom' },
  { id: 'walletconnect', name: 'WalletConnect', description: 'Scan a QR code with your phone', logo: 'walletconnect' },
]

export function WalletLogo({ logo }: { logo: string }) {
  if (logo === 'okx') return <span className="wc-logo wc-logo-okx" aria-hidden="true"><i /><i /><i /><i /></span>
  if (logo === 'metamask') return <span className="wc-logo wc-logo-metamask" aria-hidden="true">M</span>
  if (logo === 'subwallet') return <span className="wc-logo wc-logo-subwallet" aria-hidden="true">S</span>
  if (logo === 'phantom') return <span className="wc-logo wc-logo-phantom" aria-hidden="true">P</span>
  return <span className="wc-logo wc-logo-walletconnect" aria-hidden="true"><i /><i /><i /><i /></span>
}

export default function WalletConnectModal({ connectingId, error, onClose, onSelect, onDemo, allowDemo = true }: {
  connectingId: WalletId | null
  error: string | null
  onClose: () => void
  onSelect: (walletId: WalletId) => void
  onDemo: () => void
  allowDemo?: boolean
}) {
  const [detected, setDetected] = useState<Partial<Record<WalletId, boolean>>>({})

  useEffect(() => {
    let cancelled = false
    discoverWalletProviders().then((providers) => {
      if (cancelled) return
      setDetected({
        okx: providers.has('okx'),
        metamask: providers.has('metamask'),
        subwallet: providers.has('subwallet'),
        phantom: providers.has('phantom'),
        walletconnect: false,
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
            const isDetected = detected[wallet.id]
            return (
              <button
                className={`wc-option ${isDetected ? 'wc-option-detected' : ''}`}
                key={wallet.id}
                onClick={() => onSelect(wallet.id)}
                disabled={Boolean(connectingId)}
              >
                <WalletLogo logo={wallet.logo} />
                <span className="wc-option-copy">
                  <b>{wallet.name}</b>
                  <small>{isDetected ? 'Detected in this browser' : wallet.description}</small>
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
