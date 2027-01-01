import { useCallback, useRef, useState, type FormEvent } from 'react'

import {
  readCurrentPosition,
  reverseGeocodeLabel,
} from './currentLocation'
import { Footer } from './Footer'
import { formatEta, milesAlong } from './formatTrip'
import { TripMap } from './TripMap'
import { useTripStore } from './tripStore'

/** Value for `<input type="datetime-local" />` in the user's local timezone. */
function toDatetimeLocalValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function App() {
  const { trip, loading, error, fetchTrip } = useTripStore()
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [departureLocal, setDepartureLocal] = useState(() =>
    toDatetimeLocalValue(new Date())
  )
  const [interval, setInterval] = useState(45)
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const mapSectionRef = useRef<HTMLDivElement | null>(null)
  const onHoverSample = useCallback((index: number | null) => {
    setHoveredIndex(index)
  }, [])
  const onSelectSample = useCallback((index: number | null) => {
    setSelectedIndex(index)
  }, [])
  const focusCheckpointOnMap = useCallback((index: number) => {
    setSelectedIndex(index)
    mapSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }, [])

  async function useMyLocation() {
    setLocating(true)
    setLocationError(null)
    try {
      const { lat, lon } = await readCurrentPosition()
      const label = await reverseGeocodeLabel(lat, lon)
      setOrigin(label)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setLocationError(message)
    } finally {
      setLocating(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const departure = new Date(departureLocal)
    if (Number.isNaN(departure.getTime())) {
      return
    }
    const departureTime = departure.toISOString()
    setHoveredIndex(null)
    setSelectedIndex(null)
    await fetchTrip({
      origin,
      destination,
      departureTime,
      sampleIntervalMinutes: interval,
    })
  }

  const hours = trip ? Math.round(trip.route.durationSeconds / 360) / 10 : null

  return (
    <div className="flex min-h-svh flex-col items-center p-4 sm:p-8">
      <div className="flex w-full max-w-3xl flex-col gap-8 rounded-3xl bg-white p-6 shadow-2xl shadow-slate-900/20 sm:p-8">
      <header className="flex flex-col items-center gap-4">
        <h1 className="w-full max-w-sm">
          <img
            src="/logo-v2.svg"
            alt="Heimdall's Highway"
            width={778}
            height={452}
            className="h-auto w-full"
          />
        </h1>
        <p className="w-full max-w-xl text-left text-base leading-relaxed text-slate-600 dark:text-slate-400">
          Plan the drive, then peek down the road. Heimdall&apos;s Highway shows
          your route and the weather you&apos;ll meet along the way, timed to
          when you&apos;ll actually be there. It&apos;s named for Heimdall, the
          old watchman who kept lookout and called out trouble before it
          arrived.
        </p>
      </header>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-5"
      >
        <div className="flex flex-col gap-1 text-left text-sm font-medium text-slate-800 dark:text-slate-200">
          <label htmlFor="trip-origin">Start</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="trip-origin"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 shadow-inner dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
              value={origin}
              onChange={(e) => {
                setOrigin(e.target.value)
                setLocationError(null)
              }}
              placeholder="City or address"
              required
            />
            <button
              type="button"
              onClick={useMyLocation}
              disabled={locating || loading}
              className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-accent shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-950 dark:text-accent-fg-dark dark:hover:bg-slate-900"
            >
              {locating ? 'Finding location…' : 'Use my location'}
            </button>
          </div>
          {locationError ? (
            <p className="text-sm font-normal text-red-600 dark:text-red-400">
              {locationError}
            </p>
          ) : null}
        </div>
        <label className="flex flex-col gap-1 text-left text-sm font-medium text-slate-800 dark:text-slate-200">
          Destination
          <input
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 shadow-inner dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="City or address"
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-left text-sm font-medium text-slate-800 dark:text-slate-200">
          Planned departure
          <input
            type="datetime-local"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 shadow-inner dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            value={departureLocal}
            onChange={(e) => setDepartureLocal(e.target.value)}
            required
          />
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            Uses your device timezone. Forecasts align to each checkpoint along
            the route.
          </span>
        </label>
        <label className="flex flex-col gap-1 text-left text-sm font-medium text-slate-800 dark:text-slate-200">
          Sample every (minutes)
          <input
            type="number"
            min={15}
            max={120}
            step={15}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 shadow-inner dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            value={interval}
            onChange={(e) => setInterval(Number(e.target.value))}
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? 'Planning route…' : 'Plan trip & weather'}
        </button>
        {error ? (
          <p className="text-left text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}
      </form>

      {trip ? (
        <section className="space-y-4 text-left">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/60">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Route
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {trip.route.origin.label}
              </span>{' '}
              →{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {trip.route.destination.label}
              </span>
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Departing{' '}
              <strong>{formatEta(trip.meta.departureTime)}</strong> · about{' '}
              <strong>{hours}</strong> hours driving · interval{' '}
              {trip.meta.sampleIntervalMinutes} min
            </p>
          </div>

          <div ref={mapSectionRef}>
            <TripMap
              trip={trip}
              hoveredIndex={hoveredIndex}
              selectedIndex={selectedIndex}
              onHoverSample={onHoverSample}
              onSelectSample={onSelectSample}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/60">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Along the way
            </h2>
            <ul className="mt-3 space-y-3">
              {trip.samples.map((s, index) => (
                <li
                  key={s.etaISO + s.offsetSeconds}
                  onMouseEnter={() => onHoverSample(index)}
                  onMouseLeave={() => onHoverSample(null)}
                  onClick={() => focusCheckpointOnMap(index)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      focusCheckpointOnMap(index)
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Show ${s.nearPlace ?? 'checkpoint'} on the map`}
                  className={`cursor-pointer rounded-lg border p-3 ${
                    hoveredIndex === index || selectedIndex === index
                      ? 'border-accent-border bg-accent-muted dark:border-accent dark:bg-accent/30'
                      : 'border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">
                      {formatEta(s.etaISO)}
                    </span>
                    <span className="text-xs text-slate-500">
                      +{Math.round(s.offsetSeconds / 60)} min
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                    {s.nearPlace ? (
                      <span className="font-medium">{s.nearPlace}</span>
                    ) : (
                      <span className="text-slate-500">Unknown place</span>
                    )}
                    {s.nearRoad ? (
                      <span className="text-slate-600 dark:text-slate-400">
                        {' '}
                        · near {s.nearRoad}
                      </span>
                    ) : null}
                    <span className="text-slate-500">
                      {' '}
                      · {milesAlong(s.metersAlongRoute)} from start
                    </span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    {s.position.lat.toFixed(4)}, {s.position.lon.toFixed(4)}
                  </p>
                  {s.alerts.length ? (
                    <ul className="mt-2 space-y-1">
                      {s.alerts.map((a) => (
                        <li
                          key={a.code + a.message}
                          className="text-sm text-amber-700 dark:text-amber-300"
                        >
                          {a.message}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                      No threshold alerts at this checkpoint.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <footer className="text-xs text-slate-500 dark:text-slate-500">
            {trip.meta.attribution.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </footer>
        </section>
      ) : null}
      </div>
      <Footer />
    </div>
  )
}

export default App
