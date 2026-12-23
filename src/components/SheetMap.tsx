import { useEffect, useRef, useState } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { useAppStore } from '../store/useAppStore'
import { selectTrack } from '../store/derived'
import { asStyle, loadMapLibre } from '../features/map/maplibre'
import { buildStyle } from '../features/map/model/styles'
import type { GpxPoint } from '../types'
import './Sheet.css'

// Map colours of the interface world, not of the user's card.
const SHEET_PALETTE = { land: '#f4f1e6', water: '#c4def0', green: '#d9e5c9', road: '#d8cdb5', label: '#4f5a4b' }
const ROUTE_RED = '#c8352b'
// Enough points for a line seen behind the card.
const MAX_LINE_POINTS = 1500

function routeLine(points: GpxPoint[]): [number, number][] {
  const step = Math.max(1, Math.ceil(points.length / MAX_LINE_POINTS))
  const line: [number, number][] = []
  for (let i = 0; i < points.length; i += step) line.push([points[i].lon, points[i].lat])
  const last = points[points.length - 1]
  if (last) line.push([last.lon, last.lat])
  return line
}

// The route's area under the preview, so the card sits on its own map sheet.
// Its own still map: no interaction, no camera animation, drawn again only when the
// route or the work area changes. It is decoration on screen and never reaches a file.
// Without a network (or MapLibre) it simply isn't there.
export default function SheetMap({ mode }: { mode: 'dim' | 'full' }) {
  const track = useAppStore(selectTrack)
  const ref = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let created: MapLibreMap | null = null
    let cancelled = false
    loadMapLibre()
      .then(async ({ Map }) => {
        const style = await buildStyle({ styleId: 'liberty', palette: SHEET_PALETTE, labels: false, hillshade: true })
        if (cancelled || !ref.current) return
        created = new Map({ container: ref.current, style: asStyle(style), interactive: false, attributionControl: false, fadeDuration: 0 })
        created.once('load', () => !cancelled && setReady(true))
        created.on('error', () => undefined)
        setMap(created)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      created?.remove()
    }
  }, [])

  // The route in red, and the camera fitted to it.
  useEffect(() => {
    if (!map || !ready || !track || track.points.length < 2) return
    const line = routeLine(track.points)
    const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: line } }
    const source = map.getSource('sheet-route') as { setData?: (d: unknown) => void } | undefined
    if (source?.setData) source.setData(data)
    else {
      map.addSource('sheet-route', { type: 'geojson', data })
      map.addLayer({ id: 'sheet-route', type: 'line', source: 'sheet-route', paint: { 'line-color': ROUTE_RED, 'line-width': 3 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    }
    let west = Infinity
    let south = Infinity
    let east = -Infinity
    let north = -Infinity
    for (const [lon, lat] of line) {
      west = Math.min(west, lon)
      east = Math.max(east, lon)
      south = Math.min(south, lat)
      north = Math.max(north, lat)
    }
    // The route fills about the card's own footprint, so the line runs on from under the card.
    const fit = () => {
      const container = map.getContainer()
      const { clientWidth: w, clientHeight: h } = container
      if (!w || !h) return
      map.resize()
      const box = container.getBoundingClientRect()
      const card = container.closest('.canvas-viewport')?.querySelector('.stage-wrapper, .slide-window')?.getBoundingClientRect()
      const inset = 0.1
      const padding = card
        ? {
            top: Math.max(0, card.top - box.top + card.height * inset),
            bottom: Math.max(0, box.bottom - card.bottom + card.height * inset),
            left: Math.max(0, card.left - box.left + card.width * inset),
            right: Math.max(0, box.right - card.right + card.width * inset),
          }
        : { top: h * 0.2, bottom: h * 0.2, left: w * 0.25, right: w * 0.25 }
      if (padding.left + padding.right >= w || padding.top + padding.bottom >= h) return
      map.fitBounds([west, south, east, north], { padding, animate: false })
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map, ready, track])

  if (failed) return null
  // MapLibre styles its own container, so the map lives inside a positioned box.
  return (
    <div className={`sheet-map ${mode}`} aria-hidden="true">
      <div ref={ref} className="sheet-map-canvas" />
    </div>
  )
}
