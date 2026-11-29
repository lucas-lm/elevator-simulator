import { useEffect, useRef, useState } from 'react'
import { useElevator } from './useElevator'
import { ascendingSortRouting, descendingSortRouting, simpleRouting } from './elevator'

const TICK_MS = 2000

// Routing strategies available in the selector (the first one is the Elevator's default)
const ROUTING_STRATEGIES = {
  simple: { label: 'Request order', routing: simpleRouting },
  ascending: { label: 'Lowest floor first', routing: ascendingSortRouting },
  descending: { label: 'Highest floor first', routing: descendingSortRouting },
}
type RoutingKey = keyof typeof ROUTING_STRATEGIES

// Building size (floors are numbered from 0)
const MIN_FLOOR_COUNT = 2 // an elevator needs at least two floors to go anywhere
const MAX_FLOOR_COUNT = 20 // keeps the building readable on screen
const DEFAULT_FLOOR_COUNT = 10

// Speed in floors per second
const MIN_SPEED = 1
const MAX_SPEED = 5
const SPEED_STEP = 0.5
const DEFAULT_SPEED = 1

// Floors shrink as the building grows, so it stays about the same height
const BUILDING_HEIGHT = 560 // px
const MAX_FLOOR_HEIGHT = 56 // px
const MIN_FLOOR_HEIGHT = 28 // px

const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`

interface LogEntry {
  id: number
  time: string
  message: string
}

export default function App() {
  const elevator = useElevator(DEFAULT_SPEED, TICK_MS)
  const {
    floor,
    moving,
    nextFloor,
    queue,
    speed,
    travelDuration,
    queueTotalDistance,
    queueTotalDuration,
    running,
    setRunning,
    addFloor,
    setSpeed,
    setRouting,
  } = elevator
  const [floorCount, setFloorCount] = useState(DEFAULT_FLOOR_COUNT)
  const [routingKey, setRoutingKey] = useState<RoutingKey>('simple')
  const [log, setLog] = useState<LogEntry[]>([])

  const topFloor = floorCount - 1
  const floors = Array.from({ length: floorCount }, (_, i) => topFloor - i)
  const floorHeight = Math.max(
    MIN_FLOOR_HEIGHT,
    Math.min(MAX_FLOOR_HEIGHT, Math.floor(BUILDING_HEIGHT / floorCount)),
  )

  // The building can't shrink below a floor the elevator is on, heading to, or has queued
  const highestFloorInUse = Math.max(floor, nextFloor ?? 0, ...queue)
  const minFloorCount = Math.max(MIN_FLOOR_COUNT, highestFloorInUse + 1)
  const logId = useRef(0)

  const pushLog = (message: string) => {
    const entry = {
      id: logId.current++,
      time: new Date().toLocaleTimeString(),
      message,
    }
    setLog((prev) => [entry, ...prev].slice(0, 50))
  }

  // Track movement transitions to build the activity log
  const prev = useRef({ floor, moving })
  useEffect(() => {
    if (!prev.current.moving && moving) {
      pushLog(
        `Moving from floor ${floor} to floor ${nextFloor} (${formatSeconds(travelDuration)})`,
      )
    } else if (prev.current.moving && !moving) {
      pushLog(`Arrived at floor ${floor}`)
    }
    prev.current = { floor, moving }
  }, [floor, moving, nextFloor, travelDuration])

  const requestFloor = (target: number) => {
    // Only log requests the elevator accepted (not duplicates or the current floor)
    if (addFloor(target)) {
      pushLog(`Floor ${target} requested`)
    }
  }

  // While moving, render the car at its destination and let a CSS transition
  // lasting exactly travelDuration animate it there, so it arrives in sync
  // with the core's arrival timer.
  const displayFloor = moving && nextFloor !== null ? nextFloor : floor
  const direction: Direction | null =
    moving && nextFloor !== null ? (nextFloor > floor ? 'up' : 'down') : null
  useLiveFavicon(direction)
  const carOffset = displayFloor * floorHeight
  const carTransition = moving ? `${travelDuration}ms` : '0ms'

  return (
    <div className="app">
      <header>
        <h1>
          <img
            className="logo"
            src={`${import.meta.env.BASE_URL}favicon.svg`}
            alt=""
            width={32}
            height={32}
          />
          Elevator Simulator
        </h1>
        <p className="subtitle">
          Call the elevator by clicking a floor or using the call panel. It checks its queue every{' '}
          {TICK_MS / 1000} seconds and travels at {speed} floor
          {speed === 1 ? '' : 's'} per second.
        </p>
      </header>

      <main className="layout">
        <section className="building" aria-label="Building">
          <div className="shaft" style={{ height: floorCount * floorHeight }}>
            {floors.map((f) => (
              <button
                key={f}
                type="button"
                className={`floor ${queue.includes(f) ? 'queued' : ''}`}
                style={{ height: floorHeight }}
                onClick={() => requestFloor(f)}
                aria-label={`Call elevator to floor ${f}`}
                title={`Call elevator to floor ${f}`}
              >
                <span className="floor-label">{f}</span>
              </button>
            ))}
            <div
              className={`car ${moving ? 'moving' : ''}`}
              style={{
                transform: `translateY(-${carOffset}px)`,
                transitionDuration: carTransition,
                height: floorHeight - 8,
              }}
            >
              <span className="doors" />
              <span className="car-floor">
                {direction && <DirectionArrow direction={direction} />}
                {moving ? nextFloor : floor}
              </span>
            </div>
          </div>
        </section>

        <section className="controls">
          <div className="card status">
            <div>
              <span className="label">Current floor</span>
              <span className="value">{floor}</span>
            </div>
            <div>
              <span className="label">Status</span>
              <span className={`value badge ${moving ? 'moving' : 'idle'}`}>
                {!running ? 'Paused' : moving ? 'Moving' : 'Idle'}
              </span>
            </div>
            <div>
              <span className="label">Next floor</span>
              <span className="value">{nextFloor ?? '—'}</span>
            </div>
            <div>
              <span className="label">{moving ? 'Trip time' : 'Next trip'}</span>
              <span className="value">
                {nextFloor === null ? '—' : formatSeconds(travelDuration)}
              </span>
            </div>
          </div>

          <div className="card">
            <h2>Call panel</h2>
            <div className="keypad">
              {[...floors].reverse().map((f) => (
                <button
                  key={f}
                  className={`key ${queue.includes(f) ? 'active' : ''} ${
                    f === floor && !moving ? 'here' : ''
                  }`}
                  onClick={() => requestFloor(f)}
                >
                  {f}
                </button>
              ))}
            </div>

            <button className="secondary" onClick={() => setRunning(!running)}>
              {running ? 'Pause simulation' : 'Resume simulation'}
            </button>
          </div>

          <div className="card settings">
            <h2>Settings</h2>
            <label className="setting">
              <span className="setting-header">
                <span>Routing strategy</span>
              </span>
              <select
                value={routingKey}
                onChange={(e) => {
                  const key = e.target.value as RoutingKey
                  setRoutingKey(key)
                  setRouting(ROUTING_STRATEGIES[key].routing)
                  pushLog(`Routing strategy set to "${ROUTING_STRATEGIES[key].label}"`)
                }}
              >
                {Object.entries(ROUTING_STRATEGIES).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              {moving && queue.length > 1 && (
                <span className="hint">The current trip keeps its destination</span>
              )}
            </label>

            <label className="setting">
              <span className="setting-header">
                <span>Speed</span>
                <output>{speed} floors/s</output>
              </span>
              <input
                type="range"
                min={MIN_SPEED}
                max={MAX_SPEED}
                step={SPEED_STEP}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              />
              {moving && <span className="hint">Applies from the next trip</span>}
            </label>

            <label className="setting">
              <span className="setting-header">
                <span>Floors</span>
                <output>{floorCount}</output>
              </span>
              <input
                type="range"
                min={MIN_FLOOR_COUNT}
                max={MAX_FLOOR_COUNT}
                step={1}
                value={floorCount}
                onChange={(e) =>
                  setFloorCount(Math.max(minFloorCount, Number(e.target.value)))
                }
              />
              {minFloorCount > MIN_FLOOR_COUNT && (
                <span className="hint">
                  At least {minFloorCount} while floor {highestFloorInUse} is in use
                </span>
              )}
            </label>
          </div>

          <div className="card">
            <h2>Queue</h2>
            {queue.length === 0 ? (
              <p className="muted">No pending floors</p>
            ) : (
              <>
                <ol className="queue">
                  {queue.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ol>
                <dl className="queue-totals">
                  <div>
                    <dt>Total distance</dt>
                    <dd>
                      {queueTotalDistance} floor{queueTotalDistance === 1 ? '' : 's'}
                    </dd>
                  </div>
                  <div>
                    <dt>Total travel time</dt>
                    <dd>{formatSeconds(queueTotalDuration)}</dd>
                  </div>
                </dl>
              </>
            )}
          </div>

          <div className="card">
            <h2>Activity</h2>
            {log.length === 0 ? (
              <p className="muted">Nothing yet</p>
            ) : (
              <ul className="log">
                {log.map((entry) => (
                  <li key={entry.id}>
                    <time>{entry.time}</time> {entry.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

type Direction = 'up' | 'down'

const FAVICON_LIT = '#ff5a4f'
const FAVICON_DIM = '#4a5059'

// Light up the favicon's arrow for the direction of travel, so the elevator
// can be followed from another tab. Idle shows the normal icon (both lit).
function useLiveFavicon(direction: Direction | null) {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link || direction === null) return

    const up = direction === 'up' ? FAVICON_LIT : FAVICON_DIM
    const down = direction === 'down' ? FAVICON_LIT : FAVICON_DIM
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
      `<rect width="32" height="32" rx="7" fill="#1f2328"/>` +
      `<path d="M16 5.5 23 13.5H9Z" fill="${up}"/>` +
      `<path d="M16 26.5 23 18.5H9Z" fill="${down}"/></svg>`

    const original = link.href
    link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`
    return () => {
      link.href = original
    }
  }, [direction])
}

// Same triangle as the favicon's call arrows, drawn in the text colour
function DirectionArrow({ direction }: { direction: Direction }) {
  return (
    <svg
      className="direction"
      viewBox="0 0 14 8"
      role="img"
      aria-label={direction === 'up' ? 'Going up to' : 'Going down to'}
    >
      <path d={direction === 'up' ? 'M7 0 14 8H0Z' : 'M7 8 14 0H0Z'} fill="currentColor" />
    </svg>
  )
}
