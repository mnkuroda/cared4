import { DEFAULT_TASKS, type Household } from './types'

const LAST_HOUSEHOLD_KEY = 'cared4:lastHouseholdId'
const LAST_NAME_KEY = 'cared4:lastName'

function makeId(): string {
  return crypto.randomUUID()
}

export function createHouseholdId(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  let id = ''
  for (let i = 0; i < 8; i += 1) {
    id += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return id
}

export function createHousehold(name: string): Household {
  return {
    id: createHouseholdId(),
    name: name.trim() || 'My pets',
    tasks: [...DEFAULT_TASKS],
    checkIns: [],
    trips: [],
    assignments: [],
    notifyTopic: '',
    createdAt: new Date().toISOString(),
  }
}

export function getLastHouseholdId(): string | null {
  return localStorage.getItem(LAST_HOUSEHOLD_KEY)
}

export function rememberHouseholdId(id: string): void {
  localStorage.setItem(LAST_HOUSEHOLD_KEY, id)
}

export function clearLastHouseholdId(): void {
  localStorage.removeItem(LAST_HOUSEHOLD_KEY)
}

function ownerKey(householdId: string): string {
  return `cared4:owner:${householdId}`
}

/** Creator's browser can manage the schedule; helpers cannot. */
export function markHouseholdOwner(householdId: string): void {
  localStorage.setItem(ownerKey(householdId), '1')
}

export function isHouseholdOwner(householdId: string): boolean {
  return localStorage.getItem(ownerKey(householdId)) === '1'
}

const KNOWN_NAMES_KEY = 'cared4:knownNames'

export const DEFAULT_HELPER_NAMES = ['Evi', 'Sarina', 'Chris', 'Robert'] as const

function mergeNameLists(...lists: readonly (readonly string[])[]): string[] {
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

export function getRememberedName(): string {
  return localStorage.getItem(LAST_NAME_KEY) ?? ''
}

export function rememberName(name: string): void {
  const trimmed = name.trim()
  if (!trimmed) return
  localStorage.setItem(LAST_NAME_KEY, trimmed)
  rememberKnownName(trimmed)
}

function readStoredKnownNames(): string[] {
  try {
    const raw = localStorage.getItem(KNOWN_NAMES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim())
  } catch {
    return []
  }
}

export function getKnownNames(): string[] {
  return mergeNameLists(readStoredKnownNames(), DEFAULT_HELPER_NAMES)
}

export function rememberKnownName(name: string): void {
  const trimmed = name.trim()
  if (!trimmed) return
  const next = mergeNameLists([trimmed], readStoredKnownNames())
  localStorage.setItem(KNOWN_NAMES_KEY, JSON.stringify(next.slice(0, 24)))
}

export function newCheckInId(): string {
  return makeId()
}

export function newTripId(): string {
  return makeId()
}

export function newSlotId(): string {
  return makeId()
}

export function newAssignmentId(): string {
  return makeId()
}

export function shareUrl(householdId: string): string {
  const url = new URL(window.location.href)
  url.searchParams.set('h', householdId)
  url.searchParams.delete('door')
  url.hash = ''
  return url.toString()
}

/** Front-door QR target: opens a quick assign flow for the nearest visit. */
export function doorUrl(householdId: string): string {
  const url = new URL(shareUrl(householdId))
  url.searchParams.set('door', '1')
  return url.toString()
}

export function isDoorScan(): boolean {
  return new URLSearchParams(window.location.search).get('door') === '1'
}

export function clearDoorScan(): void {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('door')) return
  url.searchParams.delete('door')
  window.history.replaceState({}, '', url.toString())
}

export function doorQrImageUrl(householdId: string, size = 320): string {
  const data = encodeURIComponent(doorUrl(householdId))
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=12&data=${data}`
}
