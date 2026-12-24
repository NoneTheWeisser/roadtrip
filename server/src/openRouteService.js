// HeiGIT retired api.openrouteservice.org (HTTP 410 as of 2026-11-24).
// Directions: https://api.heigit.org/openrouteservice/v2/...
// Geocoding: Pelias is deprecated; Photon is the replacement
// (https://api.heigit.org/photon/v1). Same ORS_API_KEY; free-tier quotas still apply.
const HEIGIT_BASE = 'https://api.heigit.org'
const PHOTON_BASE = `${HEIGIT_BASE}/photon/v1`
const ORS_DIRECTIONS_URL = `${HEIGIT_BASE}/openrouteservice/v2/directions/driving-car/geojson`

// Photon often ranks a same-name locality/county above the town when the query
// includes ", ST". Fetch several hits and prefer a populated place.
const GEOCODE_CANDIDATE_LIMIT = '8'

// ORS defaults to a 350 m snap. Some Photon centroids (Big Sky locality,
// Hood River county) sit farther from a road and then return HTTP 404.
const DIRECTIONS_SNAP_RADIUS_M = 5000

const POPULATED_PLACE_VALUES = new Set([
  'city',
  'town',
  'village',
  'hamlet',
  'municipality',
  'borough',
  'suburb',
])

/** Trailing ", MT" / ", AB" → full region name so Photon ranks the right place. */
const REGION_ABBR = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  DC: 'District of Columbia',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
  AB: 'Alberta',
  BC: 'British Columbia',
  MB: 'Manitoba',
  NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador',
  NS: 'Nova Scotia',
  NT: 'Northwest Territories',
  NU: 'Nunavut',
  ON: 'Ontario',
  PE: 'Prince Edward Island',
  QC: 'Quebec',
  SK: 'Saskatchewan',
  YT: 'Yukon',
}

/**
 * Expand a trailing US/Canada region abbreviation: "big sky, MT" → "big sky, Montana".
 * @param {string} text
 */
export function expandPlaceQuery(text) {
  const trimmed = String(text || '').trim()
  return trimmed.replace(
    /,(\s*)([A-Za-z]{2})(\s*)$/i,
    (full, space, abbr, end) => {
      const name = REGION_ABBR[abbr.toUpperCase()]
      return name ? `,${space}${name}${end}` : full
    }
  )
}

function normalizePlaceText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * @param {string} text
 * @returns {{ place: string, region: string, looksLikeAddress: boolean }}
 */
export function splitPlaceQuery(text) {
  const raw = String(text || '').trim()
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const looksLikeAddress = /^\d/.test(parts[0] || raw)
  if (parts.length >= 2) {
    const regionRaw = parts.slice(1).join(', ')
    const abbr = regionRaw.match(/^([A-Za-z]{2})$/)
    const region = abbr
      ? REGION_ABBR[abbr[1].toUpperCase()] || regionRaw
      : regionRaw
    return { place: parts[0], region, looksLikeAddress }
  }
  return { place: raw, region: '', looksLikeAddress }
}

function regionMatches(props, region) {
  if (!region) return false
  const regionN = normalizePlaceText(region)
  const stateN = normalizePlaceText(props?.state)
  const countryN = normalizePlaceText(props?.country)
  if (stateN && (stateN === regionN || regionN.includes(stateN) || stateN.includes(regionN))) {
    return true
  }
  if (countryN && (countryN === regionN || regionN.includes(countryN))) {
    return true
  }
  return false
}

/**
 * Choose a Photon hit for routing. Street-address queries keep Photon's first
 * result; place queries prefer a same-name city/town in the requested region.
 * @param {any[] | null | undefined} features
 * @param {string} queryText
 */
export function pickGeocodeFeature(features, queryText) {
  const list = (features || []).filter(
    (f) => Array.isArray(f?.geometry?.coordinates) && f.geometry.coordinates.length >= 2
  )
  if (!list.length) {
    return null
  }

  const { place, region, looksLikeAddress } = splitPlaceQuery(queryText)
  if (looksLikeAddress) {
    return list[0]
  }

  const placeN = normalizePlaceText(place)
  let best = list[0]
  let bestScore = -Infinity

  list.forEach((feat, index) => {
    const props = feat.properties || {}
    const nameN = normalizePlaceText(props.name)
    let score = -index

    if (nameN && nameN === placeN) {
      score += 50
    }
    if (props.osm_key === 'place' && POPULATED_PLACE_VALUES.has(props.osm_value)) {
      score += 40
    } else if (props.osm_key === 'place' && props.osm_value === 'locality') {
      score += 15
    } else if (props.osm_value === 'county' || props.type === 'county') {
      score += 5
    }
    if (regionMatches(props, region)) {
      score += 30
    }
    if (
      ['amenity', 'shop', 'tourism', 'leisure', 'landuse', 'building'].includes(
        props.osm_key
      ) &&
      nameN !== placeN
    ) {
      score -= 25
    }

    if (score > bestScore) {
      bestScore = score
      best = feat
    }
  })

  return best
}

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
  const photonQuery = expandPlaceQuery(text)
  const q = new URLSearchParams({
    q: photonQuery,
    limit: GEOCODE_CANDIDATE_LIMIT,
    lang: 'en',
  })
  const res = await fetchImpl(`${PHOTON_BASE}/api?${q}`, {
    headers: { Authorization: apiKey },
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`ORS geocode ${res.status}: ${body.slice(0, 200)}`)
  }
  /** @type {any} */
  const data = await res.json()
  const feat = pickGeocodeFeature(data?.features, text)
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
      radiuses: [DIRECTIONS_SNAP_RADIUS_M, DIRECTIONS_SNAP_RADIUS_M],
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
