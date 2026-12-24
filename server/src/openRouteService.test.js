import { describe, expect, it, vi } from 'vitest'

import {
  directionsDrivingGeoJson,
  expandPlaceQuery,
  geocodeSearch,
  photonPlaceLabel,
  pickGeocodeFeature,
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

describe('expandPlaceQuery', () => {
  it('expands a trailing US state abbreviation', () => {
    expect(expandPlaceQuery('big sky, MT')).toBe('big sky, Montana')
    expect(expandPlaceQuery('Minneapolis, MN')).toBe('Minneapolis, Minnesota')
  })

  it('leaves full region names unchanged', () => {
    expect(expandPlaceQuery('Big Sky, Montana')).toBe('Big Sky, Montana')
  })
})

describe('pickGeocodeFeature', () => {
  const bigSkyLocality = {
    geometry: { coordinates: [-111.2661895, 45.255111] },
    properties: {
      osm_key: 'place',
      osm_value: 'locality',
      type: 'other',
      name: 'Big Sky',
      state: 'Montana',
      country: 'United States',
    },
  }
  const bigSkyTown = {
    geometry: { coordinates: [-111.308725, 45.2589644] },
    properties: {
      osm_key: 'place',
      osm_value: 'town',
      type: 'city',
      name: 'Big Sky',
      state: 'Montana',
      country: 'United States',
    },
  }

  it('prefers the town when Photon ranks a same-name locality first', () => {
    const picked = pickGeocodeFeature(
      [bigSkyLocality, bigSkyTown],
      'big sky, MT'
    )
    expect(picked.geometry.coordinates).toEqual([-111.308725, 45.2589644])
  })

  it('prefers the town over a same-name county', () => {
    const county = {
      geometry: { coordinates: [-121.6475587, 45.5311636] },
      properties: {
        osm_key: 'place',
        osm_value: 'county',
        type: 'county',
        name: 'Hood River',
        state: 'Oregon',
        country: 'United States',
      },
    }
    const town = {
      geometry: { coordinates: [-121.512372, 45.7087902] },
      properties: {
        osm_key: 'place',
        osm_value: 'town',
        type: 'city',
        name: 'Hood River',
        state: 'Oregon',
        country: 'United States',
      },
    }
    const picked = pickGeocodeFeature([county, town], 'Hood River, OR')
    expect(picked.geometry.coordinates).toEqual([-121.512372, 45.7087902])
  })

  it('keeps Photon order for street-address queries', () => {
    const address = {
      geometry: { coordinates: [-111.04, 45.68] },
      properties: {
        osm_key: 'place',
        osm_value: 'house',
        type: 'house',
        name: '10',
        street: 'Main Street',
        city: 'Bozeman',
        state: 'Montana',
      },
    }
    const city = {
      geometry: { coordinates: [-111.044, 45.679] },
      properties: {
        osm_key: 'place',
        osm_value: 'city',
        type: 'city',
        name: 'Bozeman',
        state: 'Montana',
      },
    }
    const picked = pickGeocodeFeature(
      [address, city],
      '10 Main Street, Bozeman, MT'
    )
    expect(picked).toBe(address)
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
              osm_key: 'place',
              osm_value: 'city',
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
    expect(url).toContain('q=Minneapolis%2C+Minnesota')
    expect(url).toContain('limit=8')
    expect(init.headers.Authorization).toBe('test-key')
  })

  it('picks the Big Sky town when Photon returns the locality first', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        features: [
          {
            geometry: { coordinates: [-111.2661895, 45.255111] },
            properties: {
              osm_key: 'place',
              osm_value: 'locality',
              type: 'other',
              name: 'Big Sky',
              county: 'Gallatin',
              state: 'Montana',
              country: 'United States',
            },
          },
          {
            geometry: { coordinates: [-111.308725, 45.2589644] },
            properties: {
              osm_key: 'place',
              osm_value: 'town',
              type: 'city',
              name: 'Big Sky',
              county: 'Gallatin',
              state: 'Montana',
              country: 'United States',
            },
          },
        ],
      })
    )

    const result = await geocodeSearch('test-key', 'big sky, MT', fetchImpl)
    expect(result.lon).toBe(-111.308725)
    expect(result.lat).toBe(45.2589644)
    expect(result.label).toBe('Big Sky, Gallatin, Montana, United States')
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
    expect(JSON.parse(init.body)).toEqual({
      coordinates: [
        [-93.265, 44.977],
        [-92.1, 46.786],
      ],
      units: 'm',
      radiuses: [5000, 5000],
    })
  })
})
