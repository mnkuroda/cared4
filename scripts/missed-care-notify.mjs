/**
 * Hourly missed-care notifier for cared4.
 * Alerts ntfy topics when a scheduled care time has passed with no check-in.
 *
 * Env:
 *   VITE_SUPABASE_URL or SUPABASE_URL
 *   VITE_SUPABASE_ANON_KEY or SUPABASE_ANON_KEY
 *   CARE_TZ (optional, default America/New_York)
 *   CARE_GRACE_MINUTES (optional, default 45)
 */

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(
  /\/$/,
  '',
)
const SUPABASE_KEY =
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
const TIME_ZONE = process.env.CARE_TZ || 'America/New_York'
const GRACE_MINUTES = Number(process.env.CARE_GRACE_MINUTES || 45)

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing Supabase URL or anon key.')
  process.exit(1)
}

const headers = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
}

function zonedParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const bits = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]))
  return {
    dateKey: `${bits.year}-${bits.month}-${bits.day}`,
    minutes: Number(bits.hour) * 60 + Number(bits.minute),
  }
}

function slotMinutes(time) {
  const [h, m] = String(time).split(':').map(Number)
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
}

function formatSlotTime(time) {
  const [h, m] = String(time).split(':').map(Number)
  const d = new Date()
  d.setHours(h || 0, m || 0, 0, 0)
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

function routineLabel(time) {
  const hour = Number(String(time).split(':')[0])
  if (!Number.isFinite(hour)) return 'Care visit'
  if (hour < 10) return 'Morning Routine'
  if (hour < 14) return 'Midday Routine'
  if (hour < 17) return 'Afternoon Routine'
  if (hour < 21) return 'Evening Routine'
  return 'Night Routine'
}

function resolveNotifyUrl(topicOrUrl) {
  const cleaned = String(topicOrUrl || '').trim()
  if (!cleaned) return null
  if (/^https?:\/\//i.test(cleaned)) return cleaned
  const topic = cleaned
    .replace(/^https?:\/\/ntfy\.sh\//i, '')
    .replace(/^ntfy\.sh\//i, '')
    .replace(/^\/+/, '')
  if (!topic || /[^a-zA-Z0-9_-]/.test(topic)) return null
  return `https://ntfy.sh/${topic}`
}

async function supabaseGet(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers })
  if (!res.ok) {
    throw new Error(`GET ${path} failed: ${res.status} ${await res.text()}`)
  }
  return res.json()
}

async function supabasePost(path, body, extraHeaders = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal', ...extraHeaders },
    body: JSON.stringify(body),
  })
  return res
}

function canonicalTask(task) {
  const map = {
    'Fed cats': 'Feed cat',
    'Feed cats': 'Feed cat',
    'Feed cat(s)': 'Feed cat',
    'Fed dogs': 'Feed dog(s)',
    'Feed dogs': 'Feed dog(s)',
    'Let dogs out': 'Let dog(s) out',
    'Refilled water': 'Refill water',
    'Emptied litter robot': 'Empty litter robot',
  }
  return map[task] ?? task
}

function checkInDateKey(iso, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return fmt.format(new Date(iso))
}

async function alreadySent(householdId, alertKey) {
  const rows = await supabaseGet(
    `care_alerts?household_id=eq.${encodeURIComponent(householdId)}&alert_key=eq.${encodeURIComponent(alertKey)}&select=id`,
  )
  return Array.isArray(rows) && rows.length > 0
}

async function markSent(householdId, alertKey) {
  const res = await supabasePost('care_alerts', {
    household_id: householdId,
    alert_key: alertKey,
  })
  // 409/unique conflict is fine (another run won the race).
  if (!res.ok && res.status !== 409) {
    console.warn(`Could not record alert ${alertKey}: ${res.status} ${await res.text()}`)
  }
}

async function sendNtfy(topicOrUrl, title, body) {
  const url = resolveNotifyUrl(topicOrUrl)
  if (!url) return false
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Title: title,
      Priority: 'high',
      Tags: 'warning,paw_prints',
    },
    body,
  })
  return res.ok
}

async function main() {
  const { dateKey, minutes: nowMinutes } = zonedParts()
  console.log(`Checking missed care for ${dateKey} (${TIME_ZONE}), minute-of-day=${nowMinutes}`)

  let households
  try {
    households = await supabaseGet(
      'households?notify_topic=not.is.null&notify_topic=neq.&select=id,name,notify_topic',
    )
  } catch (err) {
    console.error(err.message || err)
    console.error('If notify_topic is missing, run supabase/notify.sql in Supabase.')
    process.exit(1)
  }

  let sent = 0
  for (const household of households) {
    const trips = await supabaseGet(
      `trips?household_id=eq.${encodeURIComponent(household.id)}&start_date=lte.${dateKey}&end_date=gte.${dateKey}&select=id,title,slots`,
    )
    if (!Array.isArray(trips) || trips.length === 0) continue
    const trip = trips[0]
    const slots = Array.isArray(trip.slots) ? trip.slots : []
    if (slots.length === 0) continue

    // Pull a padded UTC window, then filter to the household's local calendar day.
    const [y, mo, d] = dateKey.split('-').map(Number)
    const windowStart = new Date(Date.UTC(y, mo - 1, d - 1, 0, 0, 0)).toISOString()
    const windowEnd = new Date(Date.UTC(y, mo - 1, d + 2, 0, 0, 0)).toISOString()

    const checkIns = await supabaseGet(
      `check_ins?household_id=eq.${encodeURIComponent(household.id)}&at=gte.${windowStart}&at=lt.${windowEnd}&select=id,task,at,person_name`,
    )
    const todaysCheckIns = (checkIns || []).filter(
      (row) => checkInDateKey(row.at, TIME_ZONE) === dateKey,
    )
    const doneTasks = new Set(todaysCheckIns.map((row) => canonicalTask(row.task)))

    const assignments = await supabaseGet(
      `assignments?household_id=eq.${encodeURIComponent(household.id)}&care_date=eq.${dateKey}&select=care_time,person_name`,
    )

    for (const slot of slots) {
      const time = slot.time
      if (!time) continue
      const due = slotMinutes(time) + GRACE_MINUTES
      if (nowMinutes < due) continue

      const tasks = Array.isArray(slot.tasks)
        ? slot.tasks.map(canonicalTask)
        : slot.task
          ? [canonicalTask(slot.task)]
          : []
      if (tasks.length === 0) continue

      const completed = tasks.some((task) => doneTasks.has(task))
      if (completed) continue

      const alertKey = `${dateKey}:${time}:nocheckin`
      if (await alreadySent(household.id, alertKey)) continue

      const assignees = (assignments || [])
        .filter((item) => item.care_time === time)
        .map((item) => item.person_name)
      const who =
        assignees.length > 0
          ? `Signed up: ${[...new Set(assignees)].join(', ')}`
          : 'Nobody signed up'

      const title = `${household.name}: missed ${routineLabel(time)}`
      const body = [
        `${formatSlotTime(time)} still has no check-in.`,
        tasks.join(' · '),
        who,
        trip.title ? `Trip: ${trip.title}` : null,
      ]
        .filter(Boolean)
        .join('\n')

      const ok = await sendNtfy(household.notify_topic, title, body)
      if (ok) {
        await markSent(household.id, alertKey)
        sent += 1
        console.log(`Sent ${alertKey} for ${household.id}`)
      } else {
        console.warn(`Failed ntfy for ${household.id} / ${alertKey}`)
      }
    }

    // End-of-day: after 8pm local, if the whole day has zero check-ins.
    if (nowMinutes >= 20 * 60 && todaysCheckIns.length === 0) {
      const alertKey = `${dateKey}:day:none`
      if (!(await alreadySent(household.id, alertKey))) {
        const title = `${household.name}: no care logged today`
        const body = `Nobody has checked in for ${dateKey} yet (${trip.title || 'trip day'}).`
        const ok = await sendNtfy(household.notify_topic, title, body)
        if (ok) {
          await markSent(household.id, alertKey)
          sent += 1
          console.log(`Sent ${alertKey} for ${household.id}`)
        }
      }
    }
  }

  console.log(`Done. Alerts sent: ${sent}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
