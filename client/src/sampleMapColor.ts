/**
 * Map colors for checkpoint pins and route segments.
 * Thresholds match server alert bars in `server/src/alerts.js`.
 */

export const MAP_COLOR_MODES = ['alerts', 'precip', 'gusts', 'snow'] as const
export type MapColorMode = (typeof MAP_COLOR_MODES)[number]

/** Same bars as the MVP alerts: precip 45%, gusts 31 mph, snow/ice WMO >= 71. */
export const MAP_ALERT_THRESHOLDS = {
  precipProbability: 45,
  windGustsMph: 31,
  snowWeatherCodeMin: 71,
} as const

export const MAP_COLORS = {
  slate: '#64748b',
  amber: '#d97706',
  amberStrong: '#b45309',
  red: '#dc2626',
  blueLight: '#38bdf8',
  blue: '#0284c7',
  blueDeep: '#1e3a8a',
  snow: '#4f46e5',
  start: '#4f46e5',
  end: '#0f766e',
} as const

export type MapColorSample = {
  weather: {
    precipitationProbability: number | null
    windGustsMph: number | null
    weatherCode: number | null
  }
  alerts: Array<{ code: string }>
}

export function sampleMapColor(
  sample: MapColorSample,
  mode: MapColorMode
): string {
  if (mode === 'alerts') {
    return sample.alerts.length ? MAP_COLORS.amber : MAP_COLORS.slate
  }

  if (mode === 'precip') {
    const p = sample.weather.precipitationProbability
    if (p == null) return MAP_COLORS.slate
    if (p < 20) return MAP_COLORS.slate
    if (p < MAP_ALERT_THRESHOLDS.precipProbability) return MAP_COLORS.blueLight
    if (p < 70) return MAP_COLORS.blue
    return MAP_COLORS.blueDeep
  }

  if (mode === 'gusts') {
    const g = sample.weather.windGustsMph
    if (g == null) return MAP_COLORS.slate
    if (g < MAP_ALERT_THRESHOLDS.windGustsMph) return MAP_COLORS.slate
    if (g < 45) return MAP_COLORS.amber
    return MAP_COLORS.red
  }

  const code = sample.weather.weatherCode
  if (code != null && code >= MAP_ALERT_THRESHOLDS.snowWeatherCodeMin) {
    return MAP_COLORS.snow
  }
  return MAP_COLORS.slate
}

function severityRank(sample: MapColorSample, mode: MapColorMode): number {
  if (mode === 'alerts') return sample.alerts.length
  if (mode === 'precip') return sample.weather.precipitationProbability ?? -1
  if (mode === 'gusts') return sample.weather.windGustsMph ?? -1
  const code = sample.weather.weatherCode
  return code != null && code >= MAP_ALERT_THRESHOLDS.snowWeatherCodeMin ? 1 : 0
}

/** Color a stretch of road by the worse of its two endpoint checkpoints. */
export function segmentMapColor(
  a: MapColorSample,
  b: MapColorSample,
  mode: MapColorMode
): string {
  return severityRank(a, mode) >= severityRank(b, mode)
    ? sampleMapColor(a, mode)
    : sampleMapColor(b, mode)
}

export function legendForMode(mode: MapColorMode): Array<{
  color: string
  label: string
}> {
  if (mode === 'alerts') {
    return [
      { color: MAP_COLORS.slate, label: 'No threshold alert' },
      { color: MAP_COLORS.amber, label: 'Precip, gusts, or snow/ice alert' },
    ]
  }
  if (mode === 'precip') {
    return [
      { color: MAP_COLORS.slate, label: 'Under 20%' },
      { color: MAP_COLORS.blueLight, label: '20–44%' },
      { color: MAP_COLORS.blue, label: '45–69% (alert at 45%)' },
      { color: MAP_COLORS.blueDeep, label: '70%+' },
    ]
  }
  if (mode === 'gusts') {
    return [
      { color: MAP_COLORS.slate, label: 'Under 31 mph' },
      { color: MAP_COLORS.amber, label: '31–44 mph (alert at 31 mph)' },
      { color: MAP_COLORS.red, label: '45+ mph' },
    ]
  }
  return [
    { color: MAP_COLORS.slate, label: 'No snow/ice code' },
    { color: MAP_COLORS.snow, label: 'Snow/ice weather code (71+)' },
  ]
}

export const MAP_COLOR_MODE_LABELS: Record<MapColorMode, string> = {
  alerts: 'Alerts',
  precip: 'Precip chance',
  gusts: 'Gusts',
  snow: 'Snow / ice',
}
