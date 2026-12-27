import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { FORMATS } from '../../../core/formats/registry'
import { useViewTransform } from '../../../core/route/view'
import { useTrackFit } from '../../../store/selectors'
import { selectSeed } from '../../../store/derived'
import { useAppStore } from '../../../store/useAppStore'
import { ensureFontLoaded } from '../../../utils/fonts'
import { asStyle, loadMapLibre, publishMapScene, styleExtras, styleKey } from '../maplibre'
import { mapCamera } from '../model/placement'
import { grainCss, vignetteCss } from '../model/mood'
import { buildStyle, mapFilter, setBorderScale, withBorderScale } from '../model/styles'
import { mapColors } from '../../../core/model/mapColors'
import { drawSketch } from '../sketch/draw'
import { sketchArea } from '../sketch/area'
import { sketchFrame } from '../sketch/frame'
import { drawnTone } from '../store'
import { mapIsSeeThrough, needsSketchExtras } from '../../../core/model/map'
import { useSlidesInView } from '../../../store/selectors'
import BorderOverlay from './BorderOverlay'
import PaperMap from './PaperMap'
import { SETTLE_MS } from './settle'
import { sizedContext } from './sizedContext'
import { useMapWindow } from './useMapWindow'
import { parkKey, parksOnRoute } from '../../borders/parks'
import { addParks, useParks } from '../../borders/scene'
import { dimmedCodes, useBorderScene, useMapView, useRouteLonLat } from '../../borders/useBorderScene'
import { bordersOf, drawsParks } from '../../../core/model/borders'

function LiveMap({ previewScale }: { previewScale: number }) {
  const { t } = useTranslation()
  const settings = useAppStore((s) => s.map)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slideCount = useAppStore((s) => s.slides.length)
  const fit = useTrackFit()
  const transform = useViewTransform()
  const ref = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  // The style last drawn in full, and one that failed to load.
  const [shown, setShown] = useState('')
  const [failed, setFailed] = useState('')
  const { w, h } = FORMATS[aspectKey]
  const { x: left, width } = useMapWindow()

  const borders = bordersOf(settings)
  const route = useRouteLonLat()
  const view = useMapView(fit, transform, w * slideCount, h)
  const scene = useBorderScene(borders, route, view)
  const dimmedKey = JSON.stringify(dimmedCodes(borders, scene))
  const dimmed = useMemo(() => JSON.parse(dimmedKey) as string[], [dimmedKey])
  const rk = parkKey(route)
  const parks = useParks(rk)
  const parkNamesKey = JSON.stringify(parks.map((p) => p.name))
  const parkNames = useMemo(() => JSON.parse(parkNamesKey) as string[], [parkNamesKey])

  useLayoutEffect(() => publishMapScene({ settings, fit, transform, dimmed, parkNames }))
  useEffect(() => () => publishMapScene(null), [])

  useEffect(() => {
    let created: MapLibreMap | null = null
    let cancelled = false
    loadMapLibre().then(
      ({ Map }) => {
        if (cancelled || !ref.current) return
        created = new Map({ container: ref.current, style: { version: 8, sources: {}, layers: [] }, interactive: false, attributionControl: false, fadeDuration: 0 })
        setMap(created)
      },
      () => setFailed('maplibre'),
    )
    return () => {
      cancelled = true
      created?.remove()
    }
  }, [])

  // The style depends on these settings only; dimming and blur are CSS.
  const { styleId, palette, labels, hillshade } = settings
  const key = styleKey(settings, dimmed, parkNames)
  const scaleRef = useRef(previewScale)
  useLayoutEffect(() => {
    scaleRef.current = previewScale
  })
  useEffect(() => {
    if (!map) return
    let stale = false
    buildStyle({ styleId, palette, labels, hillshade, borders: settings.borders }, styleExtras(dimmed, parkNames)).then(
      (style) => {
        if (stale) return
        map.setStyle(asStyle(withBorderScale(style, scaleRef.current)))
        map.once('idle', () => {
          // The preview may have been resized while the style loaded, when setBorderScale could not reach it.
          setBorderScale(map, scaleRef.current)
          setShown(key)
        })
      },
      () => !stale && setFailed(key),
    )
    return () => {
      stale = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key holds the borders, the dimmed countries and the parks
  }, [map, key, styleId, palette, labels, hillshade])

  // Which parks the route passes through, read from the tiles once they are drawn.
  const findsParks = drawsParks(borders)
  useEffect(() => {
    if (!map || !findsParks || !route.length) return
    const find = () => {
      if (!map.getSource('openmaptiles')) return
      addParks(rk, parksOnRoute(map.querySourceFeatures('openmaptiles', { sourceLayer: 'park' }) as never, route))
    }
    map.on('idle', find)
    return () => {
      map.off('idle', find)
    }
  }, [map, findsParks, route, rk])

  // Resizing rebuilds the map's canvas, so only when the frame's size changes; moving it is cheap.
  useEffect(() => {
    map?.resize()
  }, [map, width, h, previewScale])
  useEffect(() => {
    if (map?.isStyleLoaded()) setBorderScale(map, previewScale)
  }, [map, previewScale])
  const { center, zoom, bearing } = mapCamera(fit, transform, { x: left + width / 2, y: h / 2 }, previewScale)
  const [lon, lat] = center
  useEffect(() => {
    map?.jumpTo({ center: [lon, lat], zoom, bearing })
  }, [map, lon, lat, zoom, bearing])

  const dark = drawnTone(settings) === 'dark'
  const status = failed === key || failed === 'maplibre' ? 'error' : shown === key ? 'ready' : 'loading'
  return (
    <div
      className="map-underlay"
      style={{ width: width * previewScale, height: h * previewScale, background: mapColors(settings)?.land ?? (dark ? '#2b2c30' : '#ecebe7') }}
      aria-hidden="true"
    >
      {/* Sized inline: MapLibre's own stylesheet makes its container relative. */}
      <div ref={ref} className="map-underlay-map" style={{ position: 'absolute', inset: 0, filter: mapFilter(settings, previewScale) }} />
      {settings.dim !== 0 && <div className="map-underlay-dim" style={{ background: settings.dim > 0 ? '#000' : '#fff', opacity: Math.abs(settings.dim) }} />}
      {status !== 'ready' && <span className={dark ? 'map-status dark' : 'map-status'}>{t(status === 'error' ? 'map.unavailable' : 'map.loading')}</span>}
    </div>
  )
}

function SketchMap({ previewScale }: { previewScale: number }) {
  const state = useAppStore(
    useShallow((s) => ({ routeSource: s.routeSource, trackCache: s.trackCache, aspectKey: s.aspectKey, slides: s.slides, map: s.map, sketchLayers: s.sketchLayers, sketchExtras: s.sketchExtras, range: s.range, routeStyle: s.routeStyle, routeTransform: s.routeTransform, texts: s.texts, statsContent: s.statsContent, statsStyle: s.statsStyle, statsLayout: s.statsLayout, fontsVersion: s.fontsVersion })),
  )
  const loadSketchLayers = useAppStore((s) => s.loadSketchLayers)
  const loadSketchExtras = useAppStore((s) => s.loadSketchExtras)
  const fit = useTrackFit()
  const transform = useViewTransform()
  const { x: left, width: shown } = useMapWindow()
  const ref = useRef<HTMLCanvasElement>(null)
  // The view transform is a new object at every render; its numbers say whether the drawing changed.
  const { x, y, scaleX, scaleY, rotation } = transform
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the transform's numbers, not its identity
  const frame = useMemo(() => sketchFrame(state, fit, transform), [state, fit, x, y, scaleX, scaleY, rotation])
  const ratio = previewScale * (window.devicePixelRatio || 1)

  useLayoutEffect(() => publishMapScene({ settings: state.map, fit, transform }))
  useEffect(() => () => publishMapScene(null), [])
  const extras = needsSketchExtras(state.map.sketch)
  const areaKey = JSON.stringify(sketchArea(state, fit))
  // At once for a route not drawn yet; while one is being moved, once it stops.
  const drawn = !!frame.shape
  useEffect(() => {
    const load = () => {
      const area = JSON.parse(areaKey)
      void loadSketchLayers(area)
      if (extras) void loadSketchExtras(area)
    }
    if (!drawn) return load()
    const timer = setTimeout(load, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [areaKey, drawn, extras, loadSketchLayers, loadSketchExtras, state.routeSource, state.trackCache])
  // Names are drawn in Caveat; canvas text won't wait for it.
  useEffect(() => {
    ensureFontLoaded('Caveat').then(() => useAppStore.getState().bumpFontsVersion())
  }, [])

  // The whole sketch is painted again only when what it shows changes, at most once a render.
  useLayoutEffect(() => {
    const ctx = sizedContext(ref.current, Math.round(shown * ratio), Math.round(frame.height * ratio))
    if (ctx) drawSketch(ctx, frame, ratio, left)
  }, [frame, ratio, left, shown])

  return <canvas ref={ref} className="map-underlay" style={{ width: shown * previewScale, height: frame.height * previewScale }} aria-hidden="true" />
}

export default function MapUnderlay({ previewScale }: { previewScale: number }) {
  const on = useAppStore((s) => s.collage.bgKind === 'map')
  const map = useAppStore((s) => s.map)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const { from } = useSlidesInView()
  const { x, width } = useMapWindow()
  const seed = useAppStore(selectSeed)
  if (!on) return null
  const { w, h } = FORMATS[aspectKey]
  const vignette = vignetteCss(map, w, x, previewScale)
  const grain = grainCss(map, x, previewScale, seed)
  // The mood wraps the map always, so turning it on doesn't rebuild the map under it.
  return (
    <div className="map-underlay" style={{ left: (x - from * w) * previewScale, width: width * previewScale, height: h * previewScale, background: mapIsSeeThrough(map) ? undefined : map.ground }} aria-hidden="true">
      <div className="map-mood" style={{ opacity: map.opacity, filter: map.sepia > 0 ? `sepia(${map.sepia})` : undefined }}>
        {map.kind === 'sketch' ? <SketchMap previewScale={previewScale} /> : map.kind === 'paper' ? <PaperMap previewScale={previewScale} /> : <LiveMap previewScale={previewScale} />}
      </div>
      {vignette && <div className="map-mood" style={vignette} />}
      {grain && <div className="map-mood" style={grain} />}
      <BorderOverlay previewScale={previewScale} />
    </div>
  )
}
