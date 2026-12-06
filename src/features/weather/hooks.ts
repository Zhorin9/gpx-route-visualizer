import { useEffect, useMemo } from 'react'
import type { GpxTrack } from '../../types'
import { selectTrack } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import { hourlyHeadings, hoursOnTrack, summarize, type WeatherQuery } from './model'
import { loadWeather, useWeatherData } from './store'

// The place (the route's middle point) and the time (its first to last timed point).
export function weatherQuery(track: GpxTrack | null): WeatherQuery | null {
  if (!track || track.points.length === 0) return null
  const timed = track.points.filter((p) => p.time != null)
  if (timed.length === 0) return null
  const middle = track.points[Math.floor(track.points.length / 2)]
  return { lat: middle.lat, lon: middle.lon, startMs: timed[0].time!, endMs: timed[timed.length - 1].time! }
}

// The trip's summary from the service, fetched on first use. Null while loading, offline or without data.
export function useWeatherSummary() {
  const track = useAppStore(selectTrack)
  const query = useMemo(() => weatherQuery(track), [track])
  const { status, hours } = useWeatherData(query)
  useEffect(() => {
    if (query) loadWeather(query)
  }, [query])
  const summary = useMemo(() => {
    if (!track || !query) return null
    return summarize(hoursOnTrack(hours, track.points), hourlyHeadings(track.points))
  }, [track, query, hours])
  return { status, summary, query }
}
