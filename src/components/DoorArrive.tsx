import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  activeTripOn,
  formatSlotTime,
  pickDoorSlot,
  routineLabel,
  toDateKey,
} from '../lib/careStatus'
import {
  clearDoorScan,
  getKnownNames,
  getRememberedName,
  rememberName,
} from '../storage'
import type { Assignment, Trip } from '../types'

interface DoorArriveProps {
  trips: Trip[]
  assignments: Assignment[]
  knownNames?: string[]
  householdName: string
  onClaim: (input: {
    tripId: string
    dateKey: string
    time: string
    tasks: string[]
    personName: string
  }) => void | Promise<void>
  onDismiss: () => void
}

function mergeNames(...lists: string[][]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const list of lists) {
    for (const name of list) {
      const trimmed = name.trim()
      if (!trimmed) continue
      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      result.push(trimmed)
    }
  }
  return result
}

export function DoorArrive({
  trips,
  assignments,
  knownNames = [],
  householdName,
  onClaim,
  onDismiss,
}: DoorArriveProps) {
  const todayKey = toDateKey(new Date())
  const trip = activeTripOn(trips, todayKey)
  const slot = trip ? pickDoorSlot(trip.slots) : null
  const [name, setName] = useState(getRememberedName)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  const nameOptions = useMemo(
    () => mergeNames(getKnownNames(), knownNames),
    [knownNames],
  )

  const alreadyCovered = useMemo(() => {
    if (!trip || !slot) return [] as string[]
    const seen = new Set<string>()
    const names: string[] = []
    for (const item of assignments) {
      if (item.tripId !== trip.id || item.date !== todayKey || item.time !== slot.time) {
        continue
      }
      const key = item.personName.trim().toLowerCase()
      if (!key || seen.has(key)) continue
      seen.add(key)
      names.push(item.personName.trim())
    }
    return names
  }, [assignments, slot, todayKey, trip])

  const selfAlreadyIn = alreadyCovered.some(
    (person) => person.toLowerCase() === name.trim().toLowerCase(),
  )

  function finish() {
    clearDoorScan()
    onDismiss()
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!trip || !slot || saving) return
    const trimmed = name.trim()
    if (!trimmed) return

    rememberName(trimmed)
    if (
      alreadyCovered.some((person) => person.toLowerCase() === trimmed.toLowerCase())
    ) {
      setDone(true)
      return
    }

    setSaving(true)
    try {
      await onClaim({
        tripId: trip.id,
        dateKey: todayKey,
        time: slot.time,
        tasks: slot.tasks,
        personName: trimmed,
      })
      setDone(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="panel door-arrive">
      <header className="panel__header">
        <h2>You&apos;re at the door</h2>
        <p>
          {householdName} — before 9am this is morning feeding; after 9am it&apos;s
          midday let-out.
        </p>
      </header>

      {!trip ? (
        <p className="empty">No trip is scheduled for today.</p>
      ) : !slot ? (
        <p className="empty">Today&apos;s trip has no care times yet.</p>
      ) : done ? (
        <div className="door-arrive__success" role="status">
          <h3>You&apos;re on {routineLabel(slot.time)}</h3>
          <p>
            {formatSlotTime(slot.time)} · {slot.tasks.join(' · ') || 'Care visit'}
          </p>
          <button type="button" className="btn btn--primary" onClick={finish}>
            Done
          </button>
        </div>
      ) : (
        <>
          <div className="door-arrive__pick">
            <p className="door-arrive__eyebrow">Suggested for now</p>
            <strong>{routineLabel(slot.time)}</strong>
            <span>{formatSlotTime(slot.time)}</span>
            <ul>
              {slot.tasks.map((task) => (
                <li key={task}>{task}</li>
              ))}
            </ul>
            {alreadyCovered.length > 0 && (
              <p className="door-arrive__covered">
                Already signed up: {alreadyCovered.join(', ')}
              </p>
            )}
          </div>

          <form className="stack-form" onSubmit={handleSubmit}>
            <label>
              <span>Your name</span>
              <input
                list="door-helper-names"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Who just arrived?"
                autoComplete="name"
                required
                disabled={saving}
                autoFocus
              />
              <datalist id="door-helper-names">
                {nameOptions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>

            {nameOptions.length > 0 && (
              <div className="name-picks" role="group" aria-label="Saved names">
                {nameOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={option === name ? 'name-pick is-active' : 'name-pick'}
                    onClick={() => setName(option)}
                    disabled={saving}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}

            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving
                ? 'Saving…'
                : selfAlreadyIn
                  ? 'You are already signed up'
                  : 'Assign me to this visit'}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={finish}
              disabled={saving}
            >
              Not now
            </button>
          </form>
        </>
      )}
    </section>
  )
}
