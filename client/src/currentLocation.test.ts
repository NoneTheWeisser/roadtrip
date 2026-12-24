import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  geolocationErrorMessage,
  reverseGeocodeLabel,
} from './currentLocation'

describe('geolocationErrorMessage', () => {
  it('explains a denied permission without blocking typed start places', () => {
    expect(geolocationErrorMessage(1)).toMatch(/permission was denied/i)
    expect(geolocationErrorMessage(1)).toMatch(/type a start place/i)
  })

  it('explains a timeout', () => {
    expect(geolocationErrorMessage(3)).toMatch(/timed out/i)
  })
})

describe('reverseGeocodeLabel', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts coordinates and returns the place label', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ label: 'Minneapolis, Minnesota' }),
    }))
    vi.stubGlobal('fetch', fetchImpl)

    await expect(reverseGeocodeLabel(44.9778, -93.265)).resolves.toBe(
      'Minneapolis, Minnesota'
    )

    expect(fetchImpl).toHaveBeenCalledWith(
      '/reverse-geocode',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ lat: 44.9778, lon: -93.265 }),
      })
    )
  })

  it('surfaces the server error message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => ({ error: 'ORS reverse 429: quota' }),
      }))
    )

    await expect(reverseGeocodeLabel(44.9778, -93.265)).rejects.toThrow(
      'ORS reverse 429: quota'
    )
  })
})
