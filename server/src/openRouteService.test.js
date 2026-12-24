import { describe, expect, it, vi } from 'vitest'

import {
  directionsDrivingGeoJson,
  geocodeSearch,
  photonPlaceLabel,
  reverseGeocode,
} from './openRouteService.js'
import { simplifyPlaceLabel } from './routeLabels.js'

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }
}

describe('photonPlaceLabel', () => {
  it('builds a Pelias-style US label from Photon city properties', () => {
    expect(
      photonPlaceLabel({
        type: 'city',
        name: 'Minneapolis',
        county: 'Hennepin',
        state: 'Minnesota',
        country: 'United States',
      })
    ).toBe('Minneapolis, Hennepin, Minnesota, United States')
  })

  it('uses city rather than street name for reverse hits', () => {
    const label = photonPlaceLabel({
      type: 'street',
      name: 'South 4th Street',
      city: 'Minneapolis',
      county: 'Hennepin',
      state: 'Minnesota',
      country: 'United States',
    })
    expect(label).toBe('Minneapolis, Hennepin, Minnesota, United States')
    expect(simplifyPlaceLabel(label)).toBe('Minneapolis, Minnesota')
  })
})

describe('geocodeSearch', () => {
  it('calls Photon search and maps the first feature', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        features: [
          {
            geometry: { coordinates: [-93.265, 44.977] },
            properties: {
              type: 'city',
              name: 'Minneapolis',
              county: 'Hennepin',
              state: 'Minnesota',
              country: 'United States',
            },
          },
        ],
      })
    )

    const result = await geocodeSearch('test-key', 'Minneapolis, MN', fetchImpl)
    expect(result).toEqual({
      lon: -93.265,
      lat: 44.977,
      label: 'Minneapolis, Hennepin, Minnesota, United States',
    })

    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toMatch(
      /^https:\/\/api\.heigit\.org\/photon\/v1\/api\?/
    )
    expect(url).toContain('q=Minneapolis%2C+MN')
    expect(url).toContain('limit=1')
    expect(init.headers.Authorization).toBe('test-key')
  })
})

describe('reverseGeocode', () => {
  it('calls Photon reverse with lat/lon', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        features: [
          {
            properties: {
              type: 'street',
              name: 'South 4th Street',
              city: 'Minneapolis',
              county: 'Hennepin',
              state: 'Minnesota',
              country: 'United States',
            },
          },
        ],
      })
    )

    const result = await reverseGeocode('test-key', -93.265, 44.9778, fetchImpl)
    expect(result.label).toBe(
      'Minneapolis, Hennepin, Minnesota, United States'
    )

    const [url] = fetchImpl.mock.calls[0]
    expect(url).toMatch(
      /^https:\/\/api\.heigit\.org\/photon\/v1\/reverse\?/
    )
    expect(url).toContain('lon=-93.265')
    expect(url).toContain('lat=44.9778')
  })
})

describe('directionsDrivingGeoJson', () => {
  it('posts to the HeiGIT openrouteservice directions URL', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        features: [
          {
            geometry: {
              coordinates: [
                [-93.265, 44.977],
                [-92.1, 46.786],
              ],
            },
            properties: { summary: { duration: 9374.6, distance: 248374.2 } },
          },
        ],
      })
    )

    const route = await directionsDrivingGeoJson(
      'test-key',
      [-93.265, 44.977],
      [-92.1, 46.786],
      fetchImpl
    )
    expect(route.durationSeconds).toBe(9375)
    expect(route.distanceMeters).toBe(248374.2)
    expect(route.coordinates).toHaveLength(2)

    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe(
      'https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson'
    )
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('test-key')
  })
})
