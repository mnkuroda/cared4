import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { doorQrImageUrl, doorUrl, shareUrl } from '../storage'

interface ShareBarProps {
  householdId: string
  householdName: string
  notifyTopic?: string
  canManageAlerts?: boolean
  onSaveNotifyTopic?: (topic: string) => void | Promise<void>
  onTestNotifyTopic?: (
    topic?: string,
  ) => Promise<{ ok: boolean; topic?: string; error?: string; status?: number }>
  onLeave: () => void
}

export function ShareBar({
  householdId,
  householdName,
  notifyTopic = '',
  canManageAlerts = false,
  onSaveNotifyTopic,
  onTestNotifyTopic,
  onLeave,
}: ShareBarProps) {
  const [copied, setCopied] = useState(false)
  const [showDoorQr, setShowDoorQr] = useState(false)
  const [showAlerts, setShowAlerts] = useState(false)
  const [topicDraft, setTopicDraft] = useState(notifyTopic)
  const [savingAlerts, setSavingAlerts] = useState(false)
  const [alertsSaved, setAlertsSaved] = useState(false)
  const [testingAlert, setTestingAlert] = useState(false)
  const [testMessage, setTestMessage] = useState<string | null>(null)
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

  async function handleSaveAlerts(event: FormEvent) {
    event.preventDefault()
    if (!onSaveNotifyTopic || savingAlerts) return
    setSavingAlerts(true)
    setTestMessage(null)
    try {
      await onSaveNotifyTopic(topicDraft.trim())
      setAlertsSaved(true)
      window.setTimeout(() => setAlertsSaved(false), 2000)
    } finally {
      setSavingAlerts(false)
    }
  }

  async function handleTestAlert() {
    if (!onTestNotifyTopic || testingAlert) return
    setTestingAlert(true)
    setTestMessage(null)
    try {
      const topic = topicDraft.trim()
      if (onSaveNotifyTopic && topic && topic !== notifyTopic.trim()) {
        await onSaveNotifyTopic(topic)
      }
      const result = await onTestNotifyTopic(topic)
      if (result.ok) {
        setTestMessage(
          `Sent to “${result.topic}”. Check the ntfy app (and that notifications are allowed).`,
        )
      } else {
        setTestMessage(result.error || 'Test alert failed.')
      }
    } finally {
      setTestingAlert(false)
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
        {canManageAlerts && (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setTopicDraft(notifyTopic)
              setShowAlerts(true)
            }}
          >
            Phone alerts
          </button>
        )}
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
                Scanning signs them up for whichever care time is closest right now.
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

      {showAlerts &&
        createPortal(
          <div
            className="claim-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-alerts-title"
          >
            <button
              type="button"
              className="claim-sheet__backdrop"
              aria-label="Close"
              onClick={() => setShowAlerts(false)}
            />
            <div className="claim-sheet__panel">
              <header className="claim-sheet__header">
                <div>
                  <p className="claim-sheet__eyebrow">{householdName}</p>
                  <h3 id="phone-alerts-title">Phone alerts</h3>
                  <p>
                    Get a push on your phone whenever someone logs a check-in. Free via{' '}
                    <a href="https://ntfy.sh" target="_blank" rel="noreferrer">
                      ntfy.sh
                    </a>
                    .
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setShowAlerts(false)}
                >
                  Close
                </button>
              </header>

              <ol className="alert-steps">
                <li>Install the ntfy app on your phone.</li>
                <li>
                  Subscribe to a private topic, like <code>cared4-kuroda-pets</code>.
                </li>
                <li>Paste that topic below and save.</li>
                <li>
                  Run <code>supabase/notify.sql</code> in Supabase so alerts can be stored.
                </li>
                <li>
                  You’ll get a push on each check-in, plus a reminder if a care time passes with
                  no check-in (about 45 minutes late), and another if nothing was logged by 8pm.
                </li>
              </ol>

              <form className="stack-form" onSubmit={handleSaveAlerts}>
                <label>
                  <span>ntfy topic</span>
                  <input
                    value={topicDraft}
                    onChange={(e) => setTopicDraft(e.target.value)}
                    placeholder="cared4-kuroda-pets"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={savingAlerts}
                  />
                </label>
                <button type="submit" className="btn btn--primary" disabled={savingAlerts}>
                  {savingAlerts ? 'Saving…' : alertsSaved ? 'Saved' : 'Save alerts'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleTestAlert}
                  disabled={testingAlert || savingAlerts}
                >
                  {testingAlert ? 'Sending…' : 'Test alert'}
                </button>
                {testMessage && <p className="claim-sheet__hint">{testMessage}</p>}
                {notifyTopic ? (
                  <p className="claim-sheet__hint">Alerts are on for topic “{notifyTopic}”.</p>
                ) : (
                  <p className="claim-sheet__hint">No topic saved yet — alerts are off.</p>
                )}
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
