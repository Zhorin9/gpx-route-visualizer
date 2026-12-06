import { describe, expect, it } from 'vitest'
import type { GpxPoint } from '../../types'
import { angleBetween, hourlyHeadings, hoursOnTrack, summarize, windRelative, type HourlyWeather } from './model'

const HOUR = 3_600_000
const T0 = Date.UTC(2026, 10, 1, 8)

const hour = (time: number, over: Partial<HourlyWeather> = {}): HourlyWeather => ({
  time,
  tempC: 10,
  precipMm: 0,
  group: 'clear',
  windKmh: 10,
  gustKmh: 15,
  windFrom: 0,
  ...over,
})

describe('windRelative', () => {
  it('calls wind from the front when it blows against the way the rider goes', () => {
    // Riding north (0°), wind from the north.
    expect(windRelative(0, 0)).toBe('head')
    expect(windRelative(0, 40)).toBe('head')
  })

  it('calls wind from behind when it blows the same way the rider goes', () => {
    expect(windRelative(0, 180)).toBe('tail')
    expect(windRelative(0, 140)).toBe('tail')
  })

  it('calls anything in between a side wind', () => {
    expect(windRelative(0, 90)).toBe('side')
    expect(windRelative(0, 270)).toBe('side')
    expect(windRelative(0, 60)).toBe('side')
  })

  it('handles the wrap around north', () => {
    expect(angleBetween(350, 10)).toBe(20)
    expect(windRelative(350, 10)).toBe('head')
  })
})

describe('hourlyHeadings', () => {
  // Two legs north within the first hour, then one east in the next.
  const points: GpxPoint[] = [
    { lat: 50, lon: 20, ele: 0, time: T0 },
    { lat: 50.01, lon: 20, ele: 0, time: T0 + 10 * 60_000 },
    { lat: 50.02, lon: 20, ele: 0, time: T0 + HOUR },
    { lat: 50.02, lon: 20.02, ele: 0, time: T0 + HOUR + 10 * 60_000 },
  ]

  it('gives the direction of travel per clock hour', () => {
    const headings = hourlyHeadings(points)
    expect(headings.get(T0)).toBeCloseTo(0, 5)
    expect(headings.get(T0 + HOUR)).toBeCloseTo(90, 0)
  })

  it('has no entry for an hour without movement or without times', () => {
    const headings = hourlyHeadings([{ lat: 1, lon: 1, ele: 0, time: null }, { lat: 1.1, lon: 1, ele: 0, time: null }])
    expect(headings.size).toBe(0)
  })
})

describe('summarize', () => {
  const headings = new Map([[T0, 0]])

  it('returns nothing for no hours', () => {
    expect(summarize([], headings)).toBeNull()
  })

  it('averages temperature, takes the strongest wind and gust, sums the rain, and keeps the worst weather', () => {
    const hours = [
      hour(T0, { tempC: 10, windKmh: 20, gustKmh: 30, precipMm: 1, group: 'clear', windFrom: 0 }),
      hour(T0 + HOUR, { tempC: 20, windKmh: 35, gustKmh: 50, precipMm: 2.5, group: 'rain', windFrom: 180 }),
    ]
    const s = summarize(hours, headings)!
    expect(s.tempC).toBe(15)
    expect(s.windKmh).toBe(35)
    expect(s.gustKmh).toBe(50)
    expect(s.precipMm).toBeCloseTo(3.5)
    expect(s.group).toBe('rain')
    expect(s.hours).toBe(2)
  })

  it('picks the side most hours were ridden against', () => {
    const headingsAll = new Map([
      [T0, 0],
      [T0 + HOUR, 0],
      [T0 + 2 * HOUR, 0],
    ])
    const hours = [hour(T0, { windFrom: 0 }), hour(T0 + HOUR, { windFrom: 90 }), hour(T0 + 2 * HOUR, { windFrom: 90 })]
    expect(summarize(hours, headingsAll)!.windRel).toBe('side')
  })

  it('has no wind side when no hour has a direction of travel', () => {
    expect(summarize([hour(T0)], new Map())!.windRel).toBeNull()
  })
})

describe('hoursOnTrack', () => {
  const at = (time: number | null): GpxPoint => ({ lat: 50, lon: 20, ele: 200, time }) as GpxPoint

  it('keeps the hours that have a recorded point', () => {
    const hours = [hour(T0 - HOUR), hour(T0), hour(T0 + HOUR), hour(T0 + 2 * HOUR)]
    expect(hoursOnTrack(hours, [at(T0 + 10 * 60_000), at(T0 + HOUR + 5 * 60_000)]).map((h) => h.time)).toEqual([T0, T0 + HOUR])
  })

  it('leaves out the night between two days of a route', () => {
    const DAY = 24 * HOUR
    const hours = Array.from({ length: 30 }, (_, i) => hour(T0 + i * HOUR))
    const points = [at(T0), at(T0 + HOUR), at(T0 + DAY), at(T0 + DAY + HOUR), at(null)]
    expect(hoursOnTrack(hours, points).map((h) => h.time)).toEqual([T0, T0 + HOUR, T0 + DAY, T0 + DAY + HOUR])
  })
})
