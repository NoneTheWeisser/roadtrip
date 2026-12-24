import { describe, expect, it } from 'vitest'

import { alertsForSample } from './alerts.js'

describe('alertsForSample', () => {
  it('warns on high precip probability', () => {
    const alerts = alertsForSample({
      time: 'x',
      precipitationProbability: 50,
      precipitationMm: 0,
      rainMm: 0,
      snowfallCm: 0,
      weatherCode: 1,
      windSpeedMph: 8,
      windGustsMph: 12,
    })
    expect(alerts.some((a) => a.code === 'precip')).toBe(true)
  })

  it('warns on strong gusts in mph', () => {
    const alerts = alertsForSample({
      time: 'x',
      precipitationProbability: 0,
      precipitationMm: 0,
      rainMm: 0,
      snowfallCm: 0,
      weatherCode: 2,
      windSpeedMph: 20,
      windGustsMph: 36,
    })
    const wind = alerts.find((a) => a.code === 'wind')
    expect(wind).toBeTruthy()
    expect(wind?.message).toBe('Wind gusts around 36 mph.')
  })

  it('does not warn on gusts below the mph threshold', () => {
    const alerts = alertsForSample({
      time: 'x',
      precipitationProbability: 0,
      precipitationMm: 0,
      rainMm: 0,
      snowfallCm: 0,
      weatherCode: 2,
      windSpeedMph: 12,
      windGustsMph: 24,
    })
    expect(alerts.some((a) => a.code === 'wind')).toBe(false)
  })

  it('respects custom thresholds', () => {
    const alerts = alertsForSample(
      {
        time: 'x',
        precipitationProbability: 30,
        precipitationMm: 0,
        rainMm: 0,
        snowfallCm: 0,
        weatherCode: 2,
        windSpeedMph: 5,
        windGustsMph: 8,
      },
      { precipProbability: 25 }
    )
    expect(alerts.some((a) => a.code === 'precip')).toBe(true)
  })
})
