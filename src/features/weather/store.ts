import { useSyncExternalStore } from 'react'
import type { SliceContext } from '../../store/types'
import { roundCoord, type HourlyWeather, type WeatherQuery, type WeatherSettings } from './model'
import { weatherProvider } from './provider'

// The fetched hours live outside the document on purpose: they are not an edit, so they stay out of undo.
export type WeatherStatus = 'idle' | 'loading' | 'ready' | 'offline' | 'error'

interface Snapshot {
  key: string | null
  status: WeatherStatus
  hours: HourlyWeather[]
}

let snapshot: Snapshot = { key: null, status: 'idle', hours: [] }
const listeners = new Set<() => void>()
// Hours per place and day range, so going back and forth does not ask the service again.
const cache = new Map<string, HourlyWeather[]>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const setSnapshot = (next: Snapshot) => {
  snapshot = next
  listeners.forEach((listener) => listener())
}

export const weatherKey = (q: WeatherQuery) => {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  return `${roundCoord(q.lat)},${roundCoord(q.lon)},${day(q.startMs)},${day(q.endMs)}`
}

// Asks the service for the trip's hours, unless they are already here or on their way.
export function loadWeather(q: WeatherQuery, force = false): void {
  const key = weatherKey(q)
  if (!force && snapshot.key === key && snapshot.status === 'loading') return
  const cached = cache.get(key)
  if (!force && cached) {
    setSnapshot({ key, status: 'ready', hours: cached })
    return
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSnapshot({ key, status: 'offline', hours: [] })
    return
  }
  setSnapshot({ key, status: 'loading', hours: [] })
  weatherProvider.fetchHours(q).then(
    (hours) => {
      cache.set(key, hours)
      if (snapshot.key === key) setSnapshot({ key, status: 'ready', hours })
    },
    () => {
      // "Offline" only when the browser says so: a blocked request (an ad blocker, CORS) fails the same way.
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      if (snapshot.key === key) setSnapshot({ key, status: offline ? 'offline' : 'error', hours: [] })
    },
  )
}

// The current fetch state for the key of this query; a stale result for another place reads as idle.
export function useWeatherData(q: WeatherQuery | null): { status: WeatherStatus; hours: HourlyWeather[] } {
  const current = useSyncExternalStore(subscribe, () => snapshot)
  const key = q ? weatherKey(q) : null
  if (key == null || current.key !== key) return { status: 'idle', hours: [] }
  return { status: current.status, hours: current.hours }
}

export interface WeatherSlice {
  updateWeather: (patch: Partial<WeatherSettings>) => void
}

export function createWeatherSlice({ commit }: SliceContext): WeatherSlice {
  return {
    updateWeather: (patch) => commit(`weather:${Object.keys(patch).join()}`, (s) => ({ weather: { ...s.weather, ...patch } })),
  }
}
