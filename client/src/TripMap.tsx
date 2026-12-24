import { useEffect, useRef, useState } from 'react'
import {
  LngLatBounds,
  Map,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'

import { escapeHtml, formatEta, milesAlong } from './formatTrip'
import { sliceRouteBetween } from './routeSegments'
import {
  MAP_COLOR_MODE_LABELS,
  MAP_COLOR_MODES,
  MAP_COLORS,
  legendForMode,
  sampleMapColor,
  segmentMapColor,
  type MapColorMode,
} from './sampleMapColor'
import type { TripResponse, TripSample } from './tripStore'

/** OpenFreeMap public Liberty style — no API key; keep attribution visible. */
const OPENFREEMAP_LIBERTY = 'https://tiles.openfreemap.org/styles/liberty'

setWorkerUrl(workerUrl)

type TripMapProps = {
  trip: TripResponse
  hoveredIndex: number | null
  selectedIndex: number | null
  onHoverSample: (index: number | null) => void
  onSelectSample: (index: number | null) => void
}

function pinKind(index: number, total: number): 'start' | 'end' | 'checkpoint' {
  if (index === 0) return 'start'
  if (index === total - 1) return 'end'
  return 'checkpoint'
}

function pinElement(
  kind: 'start' | 'end' | 'checkpoint',
  color: string,
  highlighted: boolean
) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = `trip-pin trip-pin-${kind}${highlighted ? ' is-hot' : ''}`
  el.style.setProperty('--pin-color', color)
  el.setAttribute(
    'aria-label',
    kind === 'start' ? 'Start' : kind === 'end' ? 'Destination' : 'Checkpoint'
  )
  return el
}

type SegmentCollection = {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    properties: { color: string }
    geometry: { type: 'LineString'; coordinates: [number, number][] | number[][] }
  }>
}

function segmentCollection(
  trip: TripResponse,
  mode: MapColorMode
): SegmentCollection {
  const coords = trip.route.coordinates
  const samples = trip.samples
  const features: SegmentCollection['features'] = []

  if (coords.length >= 2 && samples.length >= 2) {
    for (let i = 0; i < samples.length - 1; i += 1) {
      const from = samples[i]
      const to = samples[i + 1]
      const line = sliceRouteBetween(
        coords,
        from.metersAlongRoute,
        to.metersAlongRoute
      )
      if (line.length < 2) continue
      features.push({
        type: 'Feature',
        properties: {
          color: segmentMapColor(from, to, mode),
        },
        geometry: { type: 'LineString', coordinates: line },
      })
    }
  } else if (coords.length >= 2) {
    features.push({
      type: 'Feature',
      properties: { color: MAP_COLORS.slate },
      geometry: { type: 'LineString', coordinates: coords },
    })
  }

  return { type: 'FeatureCollection', features }
}

function weatherLine(sample: TripSample) {
  const precip = sample.weather.precipitationProbability
  const gusts = sample.weather.windGustsMph
  const bits: string[] = []
  if (precip != null) bits.push(`Precip ${Math.round(precip)}%`)
  if (gusts != null) bits.push(`Gusts ${Math.round(gusts)} mph`)
  return bits.join(' · ')
}

function popupHtml(sample: TripSample) {
  const place = sample.nearPlace
    ? escapeHtml(sample.nearPlace)
    : 'Unknown place'
  const road = sample.nearRoad
    ? ` · near ${escapeHtml(sample.nearRoad)}`
    : ''
  const weather = weatherLine(sample)
  const alerts = sample.alerts.length
    ? `<ul class="trip-bubble-alerts">${sample.alerts
        .map((alert) => `<li>${escapeHtml(alert.message)}</li>`)
        .join('')}</ul>`
    : `<p class="trip-bubble-ok">No threshold alerts</p>`

  return `<div class="trip-bubble-body">
    <p class="trip-bubble-miles">${escapeHtml(milesAlong(sample.metersAlongRoute))} from start</p>
    <p class="trip-bubble-place">${place}${road}</p>
    <p class="trip-bubble-eta">${escapeHtml(formatEta(sample.etaISO))}</p>
    ${weather ? `<p class="trip-bubble-weather">${escapeHtml(weather)}</p>` : ''}
    ${alerts}
  </div>`
}

function fitTrip(map: Map, trip: TripResponse, duration = 0) {
  const bounds = new LngLatBounds()
  for (const coord of trip.route.coordinates) {
    bounds.extend([coord[0], coord[1]])
  }
  for (const sample of trip.samples) {
    bounds.extend([sample.position.lon, sample.position.lat])
  }
  if (!bounds.isEmpty()) {
    map.fitBounds(bounds, { padding: 48, maxZoom: 11, duration })
  }
}

export function TripMap({
  trip,
  hoveredIndex,
  selectedIndex,
  onHoverSample,
  onSelectSample,
}: TripMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<Map | null>(null)
  const markersRef = useRef<Marker[]>([])
  const popupRef = useRef<Popup | null>(null)
  const [mode, setMode] = useState<MapColorMode>('alerts')
  const [mapError, setMapError] = useState<string | null>(null)

  function recenterTrip() {
    const map = mapRef.current
    if (!map) return
    fitTrip(map, trip, 550)
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    setMapError(null)
    const map = new Map({
      container,
      style: OPENFREEMAP_LIBERTY,
      center: [trip.route.origin.lon, trip.route.origin.lat],
      zoom: 6,
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    mapRef.current = map

    const onLoad = () => {
      map.addSource('trip-segments', {
        type: 'geojson',
        data: segmentCollection(trip, mode),
      })
      map.addLayer({
        id: 'trip-segments-line',
        type: 'line',
        source: 'trip-segments',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 5,
          'line-opacity': 0.9,
        },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      })
      fitTrip(map, trip)
      map.resize()
    }

    map.on('load', onLoad)
    map.on('error', (event) => {
      const message =
        event.error instanceof Error ? event.error.message : 'Map failed to load'
      setMapError(message)
    })

    return () => {
      popupRef.current?.remove()
      popupRef.current = null
      markersRef.current.forEach((marker) => marker.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
    }
    // Recreate when the planned trip changes. Mode/hover update in later effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('trip-segments')) return
    const source = map.getSource('trip-segments') as GeoJSONSource | undefined
    source?.setData(segmentCollection(trip, mode))
  }, [mode, trip])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((marker) => marker.remove())
    markersRef.current = trip.samples.map((sample: TripSample, index: number) => {
      const kind = pinKind(index, trip.samples.length)
      const color =
        kind === 'start'
          ? MAP_COLORS.start
          : kind === 'end'
            ? MAP_COLORS.end
            : sampleMapColor(sample, mode)
      const el = pinElement(kind, color, false)
      el.addEventListener('mouseenter', () => onHoverSample(index))
      el.addEventListener('mouseleave', () => onHoverSample(null))
      el.addEventListener('click', (event) => {
        event.stopPropagation()
        onSelectSample(selectedIndex === index ? null : index)
      })
      return new Marker({ element: el })
        .setLngLat([sample.position.lon, sample.position.lat])
        .addTo(map)
    })
  }, [trip, mode, onHoverSample, onSelectSample, selectedIndex])

  useEffect(() => {
    markersRef.current.forEach((marker, index) => {
      marker.getElement().classList.toggle('is-hot', hoveredIndex === index)
    })
  }, [hoveredIndex])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (selectedIndex == null) {
      popupRef.current?.remove()
      popupRef.current = null
      return
    }

    const sample = trip.samples[selectedIndex]
    if (!sample) return

    if (!popupRef.current) {
      const popup = new Popup({
        closeButton: true,
        closeOnClick: true,
        offset: 18,
        maxWidth: '240px',
        className: 'trip-bubble',
      })
      popup.on('close', () => onSelectSample(null))
      popupRef.current = popup
    }

    map.easeTo({
      center: [sample.position.lon, sample.position.lat],
      zoom: Math.max(map.getZoom(), 8.5),
      duration: 550,
    })

    popupRef.current
      .setLngLat([sample.position.lon, sample.position.lat])
      .setHTML(popupHtml(sample))
      .addTo(map)
  }, [selectedIndex, trip, onSelectSample])

  const legend = legendForMode(mode)

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Map
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {MAP_COLOR_MODES.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                mode === id
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200'
              }`}
            >
              {MAP_COLOR_MODE_LABELS[id]}
            </button>
          ))}
        </div>
      </div>
      <div className="relative mt-3">
        <div
          ref={containerRef}
          className="trip-map h-[380px] w-full overflow-hidden rounded-lg"
        />
        <button
          type="button"
          onClick={recenterTrip}
          className="absolute bottom-3 left-3 z-10 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-sm hover:bg-white dark:border-slate-600 dark:bg-slate-950/95 dark:text-slate-100 dark:hover:bg-slate-950"
        >
          Recenter
        </button>
      </div>
      {mapError ? (
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
          Map tiles could not load. Checkpoints below still list the forecast.
        </p>
      ) : null}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        <li className="flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: MAP_COLORS.start }}
          />
          Start
        </li>
        <li className="flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: MAP_COLORS.end }}
          />
          Destination
        </li>
        {legend.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: item.color }}
            />
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
