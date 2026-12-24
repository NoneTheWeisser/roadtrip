import { describe, expect, it } from 'vitest'

import {
  MAP_COLORS,
  sampleMapColor,
  segmentMapColor,
  type MapColorSample,
} from './sampleMapColor'

function sample(
  partial: Partial<MapColorSample['weather']> & {
    alerts?: MapColorSample['alerts']
  }
): MapColorSample {
  return {
    weather: {
      precipitationProbability: partial.precipitationProbability ?? 0,
      windGustsMph: partial.windGustsMph ?? 10,
      weatherCode: partial.weatherCode ?? 1,
    },
    alerts: partial.alerts ?? [],
  }
}

describe('sampleMapColor', () => {
  it('uses amber for any current MVP alert', () => {
    expect(
      sampleMapColor(sample({ alerts: [{ code: 'precip' }] }), 'alerts')
    ).toBe(MAP_COLORS.amber)
    expect(sampleMapColor(sample({}), 'alerts')).toBe(MAP_COLORS.slate)
  })

  it('marks precip at the 45% alert bar', () => {
    expect(
      sampleMapColor(sample({ precipitationProbability: 44 }), 'precip')
    ).toBe(MAP_COLORS.blueLight)
    expect(
      sampleMapColor(sample({ precipitationProbability: 45 }), 'precip')
    ).toBe(MAP_COLORS.blue)
  })

  it('marks gusts at the 31 mph alert bar', () => {
    expect(sampleMapColor(sample({ windGustsMph: 30 }), 'gusts')).toBe(
      MAP_COLORS.slate
    )
    expect(sampleMapColor(sample({ windGustsMph: 31 }), 'gusts')).toBe(
      MAP_COLORS.amber
    )
  })

  it('marks snow/ice at WMO code 71', () => {
    expect(sampleMapColor(sample({ weatherCode: 70 }), 'snow')).toBe(
      MAP_COLORS.slate
    )
    expect(sampleMapColor(sample({ weatherCode: 71 }), 'snow')).toBe(
      MAP_COLORS.snow
    )
  })
})

describe('segmentMapColor', () => {
  it('colors a segment by the worse endpoint', () => {
    const dry = sample({ precipitationProbability: 10 })
    const wet = sample({ precipitationProbability: 80 })
    expect(segmentMapColor(dry, wet, 'precip')).toBe(MAP_COLORS.blueDeep)
  })
})
