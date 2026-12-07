import { useMemo, useState } from 'react'
import { ActivityLog } from './components/ActivityLog'
import { CareCalendar } from './components/CareCalendar'
import { CheckInForm } from './components/CheckInForm'
import { DoorArrive } from './components/DoorArrive'
import { ScheduleView } from './components/ScheduleView'
import { ShareBar } from './components/ShareBar'
import { Welcome } from './components/Welcome'
import { useHousehold } from './hooks/useHousehold'
import { getKnownNames, isDoorScan } from './storage'
import type { TabId } from './types'

const TABS: { id: TabId; label: string }[] = [
  { id: 'calendar', label: 'Calendar' },
  { id: 'checkin', label: 'Check in' },
  { id: 'log', label: 'Activity' },
  { id: 'schedule', label: 'Schedule' },
]

export default function App() {
  const {
    household,
    ready,
    busy,
    error,
    cloudReady,
    startHousehold,
    joinHousehold,
    addCheckIn,
    addTrip,
    updateTrip,
    deleteTrip,
    leaveHousehold,
    isOwner,
    claimScheduleControl,
    saveAssignments,
    removeAssignment,
    claimOpenTask,
    saveNotifyTopic,
    testNotifyTopic,
  } = useHousehold()
  const [tab, setTab] = useState<TabId>('calendar')
  const [doorMode, setDoorMode] = useState(() => isDoorScan())

  const knownNames = useMemo(() => {
    if (!household) return getKnownNames()
    const fromHousehold = [
      ...household.checkIns.map((entry) => entry.personName),
      ...household.assignments.map((entry) => entry.personName),
    ]
    // Keep seeded helpers (Evi/Sarina/Chris/Robert) even before they've been assigned.
    return Array.from(
      new Map(
        [...getKnownNames(), ...fromHousehold]
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => [name.toLowerCase(), name] as const),
      ).values(),
    )
  }, [household])

  if (!ready) {
    return <div className="boot">Loading…</div>
  }

  if (!household) {
    return (
      <div className="app-shell app-shell--welcome">
        <Welcome
          cloudReady={cloudReady}
          busy={busy}
          error={error}
          onCreate={startHousehold}
          onJoin={joinHousehold}
        />
      </div>
    )
  }

  if (doorMode) {
    return (
      <div className="app-shell app-shell--door">
        <header className="topbar">
          <p className="brand brand--sm">cared4</p>
        </header>
        {error && (
          <div className="banner banner--error" role="alert">
            {error}
          </div>
        )}
        <main className="main">
          <DoorArrive
            trips={household.trips}
            assignments={household.assignments}
            knownNames={knownNames}
            householdName={household.name}
            onClaim={claimOpenTask}
            onDismiss={() => {
              setDoorMode(false)
              setTab('calendar')
            }}
          />
        </main>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <p className="brand brand--sm">cared4</p>
        <ShareBar
          householdId={household.id}
          householdName={household.name}
          notifyTopic={household.notifyTopic ?? ''}
          canManageAlerts={isOwner}
          onSaveNotifyTopic={saveNotifyTopic}
          onTestNotifyTopic={testNotifyTopic}
          onLeave={leaveHousehold}
        />
      </header>

      {error && (
        <div className="banner banner--error" role="alert">
          {error}
        </div>
      )}

      <nav className="tabs tabs--four" aria-label="Main">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'is-active' : undefined}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <main className="main">
        {tab === 'calendar' && (
          <CareCalendar
            trips={household.trips}
            checkIns={household.checkIns}
            assignments={household.assignments}
            knownNames={knownNames}
            onCheckIn={() => setTab('checkin')}
            onClaimOpenTask={claimOpenTask}
          />
        )}
        {tab === 'checkin' && (
          <CheckInForm
            tasks={household.tasks}
            knownNames={knownNames}
            onSubmit={addCheckIn}
          />
        )}
        {tab === 'log' && <ActivityLog checkIns={household.checkIns} />}
        {tab === 'schedule' && (
          <ScheduleView
            trips={household.trips}
            tasks={household.tasks}
            assignments={household.assignments}
            knownNames={knownNames}
            canManage={isOwner}
            onAdd={addTrip}
            onUpdate={updateTrip}
            onDelete={deleteTrip}
            onSaveAssignments={saveAssignments}
            onRemoveAssignment={removeAssignment}
            onClaimControl={isOwner ? undefined : claimScheduleControl}
          />
        )}
      </main>

      <p className="local-note">
        Shared live with helpers who have your link or household code.
      </p>
    </div>
  )
}
