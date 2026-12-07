import type { CheckIn } from '../types'

export type NotifyResult = {
  ok: boolean
  topic?: string
  status?: number
  error?: string
}

function parseTopic(topicOrUrl: string): { topic: string; url: string } | null {
  const cleaned = topicOrUrl.trim()
  if (!cleaned) return null

  let topic = cleaned
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned)
      topic = parsed.pathname.replace(/^\/+/, '').split('/')[0] || ''
    } catch {
      return null
    }
  } else {
    topic = cleaned
      .replace(/^ntfy\.sh\//i, '')
      .replace(/^\/+/, '')
      .split(/[/?#]/)[0]
  }

  topic = topic.trim()
  // ntfy topics: keep it permissive; reject only empty / pathy values.
  if (!topic || topic.includes('..') || topic.includes('\\')) return null
  return { topic, url: `https://ntfy.sh/${encodeURIComponent(topic)}` }
}

export async function sendPhoneAlert(
  topicOrUrl: string | undefined,
  title: string,
  message: string,
): Promise<NotifyResult> {
  const parsed = parseTopic(topicOrUrl ?? '')
  if (!parsed) {
    return { ok: false, error: 'No valid ntfy topic saved. Re-save it under Phone alerts.' }
  }

  try {
    // JSON root publish avoids some CORS preflight issues with custom headers.
    const res = await fetch('https://ntfy.sh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: parsed.topic,
        title,
        message,
        priority: 4,
        tags: ['paw_prints', 'bell'],
      }),
    })

    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      return {
        ok: false,
        topic: parsed.topic,
        status: res.status,
        error: detail || `ntfy returned HTTP ${res.status}`,
      }
    }

    return { ok: true, topic: parsed.topic, status: res.status }
  } catch (err) {
    return {
      ok: false,
      topic: parsed.topic,
      error: err instanceof Error ? err.message : 'Network error talking to ntfy.sh',
    }
  }
}

/** Fire-and-forget phone alert via ntfy.sh after a check-in. */
export async function notifyCheckIn(
  topicOrUrl: string | undefined,
  householdName: string,
  checkIn: CheckIn,
): Promise<NotifyResult> {
  const when = new Date(checkIn.at).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  const message = [
    `${checkIn.personName} logged: ${checkIn.task}`,
    when,
    checkIn.note ? checkIn.note : null,
  ]
    .filter(Boolean)
    .join('\n')

  return sendPhoneAlert(topicOrUrl, `${householdName}: check-in`, message)
}
