/** Split an ORS `[lon, lat][]` polyline between checkpoint distances. */

const EARTH_RADIUS_M = 6371000

function toRad(deg: number) {
  return (deg * Math.PI) / 180
}

export function haversineMeters(
  a: [number, number],
  b: [number, number]
): number {
  const dLat = toRad(b[1] - a[1])
  const dLon = toRad(b[0] - a[0])
  const lat1 = toRad(a[1])
  const lat2 = toRad(b[1])
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

function asLonLat(coord: number[]): [number, number] {
  return [coord[0], coord[1]]
}

export function cumulativeMeters(coordinates: number[][]): number[] {
  const cum = [0]
  for (let i = 1; i < coordinates.length; i += 1) {
    cum.push(
      cum[i - 1] +
        haversineMeters(asLonLat(coordinates[i - 1]), asLonLat(coordinates[i]))
    )
  }
  return cum
}

function interpolate(
  a: [number, number],
  b: [number, number],
  t: number
): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

function pointAtMeters(
  coordinates: number[][],
  cum: number[],
  meters: number
): [number, number] {
  const total = cum[cum.length - 1] ?? 0
  const target = Math.max(0, Math.min(meters, total))
  if (target <= 0) return asLonLat(coordinates[0])
  if (target >= total) return asLonLat(coordinates[coordinates.length - 1])

  let i = 1
  while (i < cum.length && cum[i] < target) i += 1
  const start = asLonLat(coordinates[i - 1])
  const end = asLonLat(coordinates[i])
  const span = cum[i] - cum[i - 1]
  const t = span > 0 ? (target - cum[i - 1]) / span : 0
  return interpolate(start, end, t)
}

/** Coordinates along the route from `startMeters` to `endMeters`, inclusive. */
export function sliceRouteBetween(
  coordinates: number[][],
  startMeters: number,
  endMeters: number
): [number, number][] {
  if (coordinates.length < 2) {
    return coordinates.map(asLonLat)
  }

  const cum = cumulativeMeters(coordinates)
  const total = cum[cum.length - 1] ?? 0
  const from = Math.max(0, Math.min(startMeters, endMeters, total))
  const to = Math.max(0, Math.min(Math.max(startMeters, endMeters), total))

  const out: [number, number][] = [pointAtMeters(coordinates, cum, from)]
  for (let i = 0; i < coordinates.length; i += 1) {
    if (cum[i] > from && cum[i] < to) {
      out.push(asLonLat(coordinates[i]))
    }
  }
  const end = pointAtMeters(coordinates, cum, to)
  const last = out[out.length - 1]
  if (last[0] !== end[0] || last[1] !== end[1]) {
    out.push(end)
  }
  return out
}
