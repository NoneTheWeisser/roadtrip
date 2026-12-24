import { describe, expect, it } from 'vitest'

import { cumulativeMeters, sliceRouteBetween } from './routeSegments'

describe('sliceRouteBetween', () => {
  const line = [
    [0, 0],
    [0, 1],
    [0, 2],
  ]

  it('returns the full line when slicing from start to end', () => {
    const total = cumulativeMeters(line).at(-1) ?? 0
    const sliced = sliceRouteBetween(line, 0, total)
    expect(sliced[0]).toEqual([0, 0])
    expect(sliced.at(-1)?.[1]).toBeCloseTo(2, 5)
    expect(sliced.length).toBeGreaterThanOrEqual(3)
  })

  it('starts and ends at interpolated checkpoint distances', () => {
    const total = cumulativeMeters(line).at(-1) ?? 0
    const mid = total / 2
    const sliced = sliceRouteBetween(line, 0, mid)
    expect(sliced[0]).toEqual([0, 0])
    expect(sliced.at(-1)?.[1]).toBeCloseTo(1, 2)
  })
})
