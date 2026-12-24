import { describe, expect, it, vi } from 'vitest'

import {
  fetchHourlyForInstant,
  mapOpenMeteoToHourlySlice,
} from './openMeteo.js'

describe('mapOpenMeteoToHourlySlice', () => {
  it('picks the nearest hourly slot to the target instant', () => {
    const data = {
      hourly: {
        time: [
          '2026-04-03T10:00:00Z',
          '2026-04-03T11:00:00Z',
          '2026-04-03T12:00:00Z',
        ],
        precipitation_probability: [10, 80, 20],
        precipitation: [0, 1, 0],
        rain: [0, 1, 0],
        snowfall: [0, 0, 0],
        weathercode: [0, 61, 0],
        windspeed_10m: [12, 18, 14],
        windgusts_10m: [20, 36, 22],
      },
    }

    const slice = mapOpenMeteoToHourlySlice(
      data,
      new Date('2026-04-03T10:55:00Z')
    )
    expect(slice.time).toBe('2026-04-03T11:00:00Z')
    expect(slice.precipitationProbability).toBe(80)
    expect(slice.weatherCode).toBe(61)
    expect(slice.windSpeedMph).toBe(18)
    expect(slice.windGustsMph).toBe(36)
  })
})

describe('fetchHourlyForInstant', () => {
  it('requests wind speeds in mph', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        hourly: {
          time: ['2026-04-03T11:00:00Z'],
          precipitation_probability: [10],
          precipitation: [0],
          rain: [0],
          snowfall: [0],
          weathercode: [1],
          windspeed_10m: [14],
          windgusts_10m: [22],
        },
      }),
      text: async () => '',
    }))

    await fetchHourlyForInstant(
      44.977,
      -93.265,
      new Date('2026-04-03T11:00:00Z'),
      fetchImpl
    )

    const [url] = fetchImpl.mock.calls[0]
    expect(url).toContain('wind_speed_unit=mph')
  })
})
