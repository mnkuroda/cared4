import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { doorQrImageUrl, doorUrl, shareUrl } from '../storage'

interface ShareBarProps {
  householdId: string
  householdName: string
  onLeave: () => void
}

export function ShareBar({ householdId, householdName, onLeave }: ShareBarProps) {
  const [copied, setCopied] = useState(false)
  const [showDoorQr, setShowDoorQr] = useState(false)
  const doorLink = useMemo(() => doorUrl(householdId), [householdId])
  const qrSrc = useMemo(() => doorQrImageUrl(householdId, 320), [householdId])

  async function copyLink() {
    const link = shareUrl(householdId)
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this household link:', link)
    }
  }

  return (
    <div className="share-bar">
      <div>
        <p className="share-bar__home">{householdName}</p>
        <p className="share-bar__code">
          Code <code>{householdId}</code>
        </p>
      </div>
      <div className="share-bar__actions">
        <button type="button" className="btn btn--primary" onClick={copyLink}>
          {copied ? 'Link copied' : 'Copy share link'}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => setShowDoorQr(true)}>
          Door QR
        </button>
        <button type="button" className="btn btn--ghost" onClick={onLeave}>
          Leave
        </button>
      </div>

      {showDoorQr &&
        createPortal(
          <div className="claim-sheet" role="dialog" aria-modal="true" aria-labelledby="door-qr-title">
            <button
              type="button"
              className="claim-sheet__backdrop"
              aria-label="Close"
              onClick={() => setShowDoorQr(false)}
            />
            <div className="claim-sheet__panel door-qr">
              <header className="claim-sheet__header">
                <div>
                  <p className="claim-sheet__eyebrow">{householdName}</p>
                  <h3 id="door-qr-title">Front door QR</h3>
                  <p>Tape this by the door. Scanning signs them up for the visit that fits now.</p>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setShowDoorQr(false)}
                >
                  Close
                </button>
              </header>

              <div className="door-qr__frame">
                <img
                  src={qrSrc}
                  alt="QR code for front-door care check-in"
                  width={320}
                  height={320}
                />
              </div>

              <p className="door-qr__hint">
                Morning scans go to feeding. Midday scans go to letting the dogs out.
              </p>
              <p className="door-qr__link">
                <a href={doorLink}>{doorLink}</a>
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => window.print()}
              >
                Print QR
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
