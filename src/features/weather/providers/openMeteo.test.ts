import { describe, expect, it } from 'vitest'
import fixture from './fixtures/open-meteo-hourly.json'
import { roundCoord } from '../model'
import { parseHourly, weatherUrl, wmoGroup } from './openMeteo'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 6)
const trip = { lat: 50.0647, lon: 19.9450, startMs: Date.UTC(2026, 10, 1, 8), endMs: Date.UTC(2026, 10, 1, 12) }

describe('weatherUrl', () => {
  it('uses the archive for a trip older than five days', () => {
    expect(weatherUrl(trip, NOW)).toMatch(/^https:\/\/archive-api\.open-meteo\.com\/v1\/archive\?/)
  })

  it('uses the forecast endpoint for a recent trip', () => {
    const recent = { ...trip, startMs: NOW - 2 * DAY, endMs: NOW - DAY }
    expect(weatherUrl(recent, NOW)).toMatch(/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/)
  })

  it('sends rounded coordinates and the trip days widened by one on each side', () => {
    const url = new URL(weatherUrl(trip, NOW))
    expect(url.searchParams.get('latitude')).toBe('50.06')
    expect(url.searchParams.get('longitude')).toBe('19.95')
    expect(url.searchParams.get('start_date')).toBe('2026-10-31')
    expect(url.searchParams.get('end_date')).toBe('2026-11-02')
    expect(url.searchParams.get('timeformat')).toBe('unixtime')
  })
})

describe('wmoGroup', () => {
  it('groups WMO codes into the kinds a sticker says', () => {
    expect(wmoGroup(0)).toBe('clear')
    expect(wmoGroup(2)).toBe('cloud')
    expect(wmoGroup(45)).toBe('fog')
    expect(wmoGroup(53)).toBe('drizzle')
    expect(wmoGroup(66)).toBe('rain')
    expect(wmoGroup(81)).toBe('rain')
    expect(wmoGroup(77)).toBe('snow')
    expect(wmoGroup(86)).toBe('snow')
    expect(wmoGroup(99)).toBe('storm')
  })

  it('reads a code the service does not send as cloud', () => {
    expect(wmoGroup(20)).toBe('cloud')
  })
})

describe('roundCoord', () => {
  it('keeps two decimals', () => {
    expect(roundCoord(50.06471)).toBe(50.06)
  })
})

describe('parseHourly', () => {
  it('turns the columns into hours and drops rows with a missing value', () => {
    const hours = parseHourly(fixture)
    expect(hours).toHaveLength(3)
    expect(hours[0]).toEqual({ time: 1765000800_000, tempC: 14.2, precipMm: 0, group: 'cloud', windKmh: 22.5, gustKmh: 41, windFrom: 270 })
    expect(hours.map((h) => h.time)).toEqual([1765000800_000, 1765004400_000, 1765011600_000])
  })

  it('keeps an hour without a gust or rain value, with the wind as the gust and no rain', () => {
    const hours = parseHourly({ hourly: { time: [1], temperature_2m: [5], weather_code: [0], wind_speed_10m: [12], wind_direction_10m: [90], wind_gusts_10m: [null] } })
    expect(hours).toEqual([{ time: 1000, tempC: 5, group: 'clear', windKmh: 12, windFrom: 90, gustKmh: 12, precipMm: 0 }])
  })

  it('returns nothing for a response without hourly data', () => {
    expect(parseHourly({})).toEqual([])
  })
})
