import { reverseGeocode } from './openRouteService.js'
import { simplifyPlaceLabel } from './routeLabels.js'

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function asFiniteNumber(value) {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * @param {unknown} body
 * @returns {{ lat: number, lon: number } | { error: string }}
 */
export function parseLatLon(body) {
  const lat = asFiniteNumber(body && typeof body === 'object' ? body.lat : undefined)
  const lon = asFiniteNumber(body && typeof body === 'object' ? body.lon : undefined)
  if (lat == null || lat < -90 || lat > 90) {
    return { error: 'lat must be a number between -90 and 90' }
  }
  if (lon == null || lon < -180 || lon > 180) {
    return { error: 'lon must be a number between -180 and 180' }
  }
  return { lat, lon }
}

/**
 * Rounded to ~100 m so nearby GPS reads share a cached Photon reverse call.
 * Separate prefix from checkpoint reverse keys (`r:`), which store a string or null.
 * @param {number} lat
 * @param {number} lon
 */
export function locationCacheKey(lat, lon) {
  return `loc:${lat.toFixed(3)},${lon.toFixed(3)}`
}

/**
 * Reverse-geocode a device location into a short Start-field label.
 * Counts against the HeiGIT geocode allowance; results are cached.
 *
 * @param {object} input
 * @param {string} input.apiKey
 * @param {number} input.lat
 * @param {number} input.lon
 * @param {{ get: (k: string) => any, set: (k: string, v: unknown, ttlMs: number) => void }} input.cache
 * @param {typeof fetch} [input.fetchImpl]
 * @returns {Promise<{ label: string }>}
 */
export async function lookupCurrentPlace({
  apiKey,
  lat,
  lon,
  cache,
  fetchImpl = globalThis.fetch,
}) {
  const key = locationCacheKey(lat, lon)
  const cached = cache.get(key)
  if (cached?.label) {
    return cached
  }

  const rev = await reverseGeocode(apiKey, lon, lat, fetchImpl)
  const label = simplifyPlaceLabel(rev.label) || rev.label
  const result = { label }
  cache.set(key, result, 24 * 60 * 60 * 1000)
  return result
}
