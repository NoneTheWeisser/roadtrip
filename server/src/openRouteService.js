// HeiGIT retired api.openrouteservice.org (HTTP 410 as of 2026-11-24).
// Directions: https://api.heigit.org/openrouteservice/v2/...
// Geocoding: Pelias is deprecated; Photon is the replacement
// (https://api.heigit.org/photon/v1). Same ORS_API_KEY; free-tier quotas still apply.
const HEIGIT_BASE = 'https://api.heigit.org'
const PHOTON_BASE = `${HEIGIT_BASE}/photon/v1`
const ORS_DIRECTIONS_URL = `${HEIGIT_BASE}/openrouteservice/v2/directions/driving-car/geojson`

/**
 * Build a comma-separated place label from Photon properties so existing
 * simplifyPlaceLabel() still yields "City, State" for US results.
 * @param {Record<string, unknown> | null | undefined} props
 * @param {string} [fallback]
 */
export function photonPlaceLabel(props, fallback = '') {
  if (!props || typeof props !== 'object') {
    return fallback
  }
  const parts = []
  const push = (value) => {
    if (typeof value !== 'string') return
    const trimmed = value.trim()
    if (trimmed && !parts.includes(trimmed)) {
      parts.push(trimmed)
    }
  }
  // Prefer city/locality first so reverse hits look like Pelias labels
  // ("Fergus Falls, Otter Tail County, Minnesota, United States").
  const type = typeof props.type === 'string' ? props.type : ''
  if (type === 'city' || type === 'locality') {
    push(/** @type {string} */ (props.name))
  } else {
    push(/** @type {string} */ (props.city) || /** @type {string} */ (props.name))
  }
  push(/** @type {string} */ (props.county))
  push(/** @type {string} */ (props.state))
  push(/** @type {string} */ (props.country))
  if (parts.length === 0) {
    push(/** @type {string} */ (props.name))
  }
  return parts.join(', ') || fallback
}

/**
 * @param {string} apiKey
 * @param {string} text
 * @param {typeof fetch} [fetchImpl]
 */
export async function geocodeSearch(apiKey, text, fetchImpl = globalThis.fetch) {
  const q = new URLSearchParams({ q: text, limit: '1', lang: 'en' })
  const res = await fetchImpl(`${PHOTON_BASE}/api?${q}`, {
    headers: { Authorization: apiKey },
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`ORS geocode ${res.status}: ${body.slice(0, 200)}`)
  }
  /** @type {any} */
  const data = await res.json()
  const feat = data?.features?.[0]
  if (!feat?.geometry?.coordinates) {
    throw new Error(`No geocode result for "${text}"`)
  }
  const [lon, lat] = feat.geometry.coordinates
  const label = photonPlaceLabel(feat.properties, text)
  return { lon, lat, label }
}

/**
 * Reverse geocode a point (counts against the HeiGIT geocode allowance).
 * @param {string} apiKey
 * @param {number} lon
 * @param {number} lat
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<{ label: string }>}
 */
export async function reverseGeocode(apiKey, lon, lat, fetchImpl = globalThis.fetch) {
  const q = new URLSearchParams({
    lon: String(lon),
    lat: String(lat),
    limit: '1',
    lang: 'en',
  })
  const res = await fetchImpl(`${PHOTON_BASE}/reverse?${q}`, {
    headers: { Authorization: apiKey },
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`ORS reverse ${res.status}: ${body.slice(0, 200)}`)
  }
  /** @type {any} */
  const data = await res.json()
  const feat = data?.features?.[0]
  const label = photonPlaceLabel(feat?.properties, '')
  if (!label) {
    throw new Error('ORS reverse: no label')
  }
  return { label }
}

/**
 * @param {string} apiKey
 * @param {[number, number]} origin [lon, lat]
 * @param {[number, number]} dest [lon, lat]
 * @param {typeof fetch} [fetchImpl]
 */
export async function directionsDrivingGeoJson(
  apiKey,
  origin,
  dest,
  fetchImpl = globalThis.fetch
) {
  const res = await fetchImpl(ORS_DIRECTIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      coordinates: [origin, dest],
      units: 'm',
    }),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`ORS directions ${res.status}: ${body.slice(0, 300)}`)
  }
  /** @type {any} */
  const data = await res.json()
  const feat = data?.features?.[0]
  if (!feat?.geometry?.coordinates?.length) {
    throw new Error('ORS returned no route geometry')
  }

  const coords = feat.geometry.coordinates
  const summary = feat.properties?.summary
  const durationSeconds = Math.round(summary?.duration ?? 0)
  const distanceMeters = summary?.distance

  return {
    coordinates: coords,
    durationSeconds,
    distanceMeters,
    rawFeature: feat,
  }
}
