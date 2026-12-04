import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LonLat } from '../countries'
import { forgetAskedPoints, regionShape } from './resolve'
import { forgetKeptRegions, keptRegions } from './store'
import { A, B, countries, line, region, square } from './fixtures'

beforeEach(() => {
  forgetKeptRegions()
  forgetAskedPoints()
})

describe('regionShape', () => {
  it('fetches a missing region once and then works from the kept one', async () => {
    const fetchRegion = vi.fn(async (p: LonLat) => [A, B].find((r) => p[0] >= r.box[0] && p[0] <= r.box[2]) ?? null)
    const route = line([0.2, 0.5], [0.8, 0.5])
    expect((await regionShape(countries(), route, 'whole', fetchRegion))!.names).toEqual(['A'])
    expect(fetchRegion).toHaveBeenCalledTimes(1)
    expect((await regionShape(countries(), route, 'whole', fetchRegion))!.names).toEqual(['A'])
    expect(fetchRegion).toHaveBeenCalledTimes(1)
    expect(keptRegions().map((r) => r.code)).toEqual(['A'])
  })

  it('fetches only the neighbour a longer route reaches', async () => {
    const fetchRegion = vi.fn(async (p: LonLat) => (p[0] < 1 ? A : B))
    await regionShape(countries(), line([0.2, 0.5], [0.8, 0.5]), 'whole', fetchRegion)
    const shape = (await regionShape(countries(), line([0.3, 0.5], [1.7, 0.5]), 'whole', fetchRegion))!
    expect(shape.names.sort()).toEqual(['A', 'B'])
    expect(fetchRegion).toHaveBeenCalledTimes(2)
    expect(fetchRegion.mock.calls[1][0][0]).toBeGreaterThan(1)
  })

  it('asks nothing about the open sea between two lands', async () => {
    const fetchRegion = vi.fn(async (p: LonLat) => (p[0] < 10 ? B : region('ISL', square(20, 0, 21, 1))))
    await regionShape(countries(), line([1.5, 0.5], [20.5, 0.5], 400), 'whole', fetchRegion)
    expect(fetchRegion.mock.calls.every(([p]) => p[0] <= 2 || p[0] >= 20)).toBe(true)
  })

  it('does not ask again about a point the kept regions still miss', async () => {
    // The region answered leaves the route's end outside (a beach past the simplified coast).
    const fetchRegion = vi.fn(async () => region('A', square(0, 0, 0.7, 1)))
    const route = line([0.2, 0.5], [0.8, 0.5])
    await regionShape(countries(), route, 'whole', fetchRegion)
    const first = fetchRegion.mock.calls.length
    await regionShape(countries(), route, 'island', fetchRegion)
    expect(fetchRegion.mock.calls.length).toBe(first)
  })

  it('falls back to nothing when offline and nothing is kept', async () => {
    const fetchRegion = vi.fn(async () => {
      throw new Error('offline')
    })
    expect(await regionShape(countries(), line([0.2, 0.5], [0.8, 0.5]), 'whole', fetchRegion)).toBeNull()
    expect(fetchRegion).toHaveBeenCalledTimes(1)
  })

  it('does not fetch for a route on no country', async () => {
    const fetchRegion = vi.fn(async () => A)
    expect(await regionShape(countries(), line([50, 50], [51, 50]), 'whole', fetchRegion)).toBeNull()
    expect(fetchRegion).not.toHaveBeenCalled()
  })
})
