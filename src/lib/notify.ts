import type { CheckIn } from '../types'

function resolveNotifyUrl(topicOrUrl: string): string | null {
  const cleaned = topicOrUrl.trim()
  if (!cleaned) return null
  if (/^https?:\/\//i.test(cleaned)) return cleaned
  const topic = cleaned
    .replace(/^https?:\/\/ntfy\.sh\//i, '')
    .replace(/^ntfy\.sh\//i, '')
    .replace(/^\/+/, '')
  if (!topic || /[^a-zA-Z0-9_-]/.test(topic)) return null
  return `https://ntfy.sh/${topic}`
}

/** Fire-and-forget phone alert via ntfy.sh (or a compatible webhook URL). */
export async function notifyCheckIn(
  topicOrUrl: string | undefined,
  householdName: string,
  checkIn: CheckIn,
): Promise<void> {
  const url = resolveNotifyUrl(topicOrUrl ?? '')
  if (!url) return

  const when = new Date(checkIn.at).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  const body = [
    `${checkIn.personName} logged: ${checkIn.task}`,
    when,
    checkIn.note ? checkIn.note : null,
  ]
    .filter(Boolean)
    .join('\n')

  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        Title: `${householdName}: check-in`,
        Priority: 'high',
        Tags: 'paw_prints,bell',
      },
      body,
    })
  } catch {
    // Never block saving a check-in if notify fails.
  }
}
