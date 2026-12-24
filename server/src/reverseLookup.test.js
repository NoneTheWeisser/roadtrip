import { describe, expect, it, vi } from 'vitest'

import { createTtlCache } from './cache.js'
import {
  locationCacheKey,
  lookupCurrentPlace,
  parseLatLon,
} from './reverseLookup.js'

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }
}

describe('parseLatLon', () => {
  it('accepts numeric coordinates', () => {
    expect(parseLatLon({ lat: 44.977, lon: -93.265 })).toEqual({
      lat: 44.977,
      lon: -93.265,
    })
  })

  it('rejects out-of-range values', () => {
    expect(parseLatLon({ lat: 120, lon: -93 })).toEqual({
      error: 'lat must be a number between -90 and 90',
    })
    expect(parseLatLon({ lat: 44, lon: -200 })).toEqual({
      error: 'lon must be a number between -180 and 180',
    })
  })
})

describe('lookupCurrentPlace', () => {
  it('reverse geocodes and simplifies the Start label', async () => {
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
    const cache = createTtlCache()

    const result = await lookupCurrentPlace({
      apiKey: 'test-key',
      lat: 44.9778,
      lon: -93.265,
      cache,
      fetchImpl,
    })

    expect(result).toEqual({ label: 'Minneapolis, Minnesota' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(cache.get(locationCacheKey(44.9778, -93.265))).toEqual({
      label: 'Minneapolis, Minnesota',
    })
  })

  it('returns a cached label without calling Photon again', async () => {
    const fetchImpl = vi.fn()
    const cache = createTtlCache()
    cache.set(
      locationCacheKey(44.9778, -93.265),
      { label: 'Minneapolis, Minnesota' },
      60_000
    )

    const result = await lookupCurrentPlace({
      apiKey: 'test-key',
      lat: 44.9778,
      lon: -93.265,
      cache,
      fetchImpl,
    })

    expect(result).toEqual({ label: 'Minneapolis, Minnesota' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
