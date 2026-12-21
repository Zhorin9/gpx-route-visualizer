import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import useElementSize from '../hooks/useElementSize'
import useMediaQuery, { PHONE_QUERY } from '../hooks/useMediaQuery'
import useGpxImport, { GPX_ACCEPT } from '../hooks/useGpxImport'
import { useActiveSlide, useHasPhotos, useHasRoute, useManualFlags, usePhotoBackground, useRibbon, sceneryHidesRoute } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { FORMATS, FORMAT_ORDER } from '../core/formats/registry'
import { gradientPresetName } from '../utils/gradients'
import { layoutDef, takesOverride } from '../utils/layouts'
import { hasManualLayout } from '../utils/reflow'
import { canvasControls, workspaceFor } from '../core/canvas/chrome'
import CanvasStage from './CanvasStage'
import CenterViewSwitch from './CenterViewSwitch'
import GpxErrorCard from './GpxErrorCard'
import PhotoPicker from './PhotoPicker'
import SlideStrip from './SlideStrip'
import PhotoSlidesDialog from './PhotoSlidesDialog'
import Segmented from './ui/Segmented'
import { IconFit, IconImage, IconMinus, IconMove, IconPlus, IconReset, IconRoute, IconSafeZone, IconSlides, IconUpload } from './icons'
import { useMapNavigable } from '../hooks/useMapNavigation'
import { zoomedAround } from '../core/route/view'
import Button from './ui/Button'
import FileButton from './ui/FileButton'
import StatusCard from './ui/StatusCard'
import Toast from './ui/Toast'
import PostByDefault from './PostByDefault'
import SheetFrame from './SheetFrame'
import { useSheetStripHeight } from './sheetTool'
import SheetMap from './SheetMap'
import { VIEW_ZOOM_STEP, maxViewZoom, useViewZoom } from './viewZoom'
import RouteOffCard from './RouteOffCard'
import { pixelSnappedScale } from '../utils/math'

// Room for the sheet's cartouche and north arrow around the card.
const VIEWPORT_PADDING = 40
const PHONE_VIEWPORT_PADDING = 10
const RAIL_MIN_AREA_WIDTH = 480

// Mapa w tle: off, dimmed or full. Only where there is a route to map, and not on a phone.
function SheetMapSwitch() {
  const { t } = useTranslation()
  const value = useAppStore((s) => s.sheetMap)
  const setSheetMap = useAppStore((s) => s.setSheetMap)
  const hasRoute = useHasRoute()
  const collage = useAppStore((s) => s.mode === 'collage')
  const phone = useMediaQuery(PHONE_QUERY)
  if (!hasRoute || collage || phone) return null
  return (
    <div className="sheet-map-switch">
      <span className="sheet-map-switch-label" aria-hidden="true">
        {t('sheet.mapBehind')}
      </span>
      <Segmented
        label={t('sheet.mapBehind')}
        value={value}
        options={[
          { value: 'off', label: t('sheet.mapOff') },
          { value: 'dim', label: t('sheet.mapDim') },
          { value: 'full', label: t('sheet.mapFull') },
        ]}
        onChange={setSheetMap}
      />
    </div>
  )
}

function CanvasToolbar() {
  const { t } = useTranslation()
  const hasWorkspace = useAppStore((s) => workspaceFor(s) != null)
  const hasRoute = useHasRoute()
  const routeHidden = useAppStore(sceneryHidesRoute)
  const collage = useAppStore((s) => s.mode === 'collage')
  const aspectKey = useAppStore((s) => s.aspectKey)
  const routeEditable = useAppStore((s) => s.routeEditable)
  const setRouteEditable = useAppStore((s) => s.setRouteEditable)
  // Only whether the route was moved: the toolbar has no reason to re-render at every step of a zoom.
  const isTransformed = useAppStore(({ routeTransform: t }) => t.x !== 0 || t.y !== 0 || t.scaleX !== 1 || t.scaleY !== 1 || t.rotation !== 0)
  const resetRouteTransform = useAppStore((s) => s.resetRouteTransform)
  const adding = useAppStore((s) => s.addingWaypoint)
  const slideCount = useAppStore((s) => s.slides.length)
  const parkedSlides = useAppStore((s) => s.parkedSlides.length)
  const setCarousel = useAppStore((s) => s.setCarousel)
  const setAspectKey = useAppStore((s) => s.setAspectKey)
  const customLayout = hasManualLayout(useManualFlags())
  const setAddingWaypoint = useAppStore((s) => s.setAddingWaypoint)
  const seriesOfSlides = !useRibbon() && slideCount > 1
  const wholeCarousel = useAppStore((s) => s.wholeCarousel)
  const setWholeCarousel = useAppStore((s) => s.setWholeCarousel)

  return (
    <div className="canvas-toolbar" role="toolbar" aria-label={t('canvasArea.toolbar')}>
      {hasWorkspace && <CenterViewSwitch />}
      {FORMATS[aspectKey].carousel && (
        <Segmented
          label={t('canvasArea.frameMode')}
          value={slideCount > 1 ? 'carousel' : 'single'}
          options={[
            { value: 'single', label: t('canvasArea.single') },
            { value: 'carousel', label: t('canvasArea.carousel') },
          ]}
          onChange={(mode) => setCarousel(mode === 'carousel')}
        />
      )}
      {seriesOfSlides && (
        <Button size="sm" variant="ghost" icon={<IconSlides />} pressed={wholeCarousel} onClick={() => setWholeCarousel(!wholeCarousel)} title={t('canvasArea.wholeCarouselTitle')}>
          <span className="toolbar-btn-label">{t('canvasArea.wholeCarousel')}</span>
        </Button>
      )}
      {!collage && (
        <Button
          size="sm"
          variant="ghost"
          icon={<IconMove />}
          pressed={routeEditable}
          disabled={!hasRoute || routeHidden}
          onClick={() => setRouteEditable(!routeEditable)}
          title={t('canvasArea.editRouteTitle')}
        >
          <span className="toolbar-btn-label">{t('canvasArea.editRoute')}</span>
        </Button>
      )}
      {isTransformed && (
        <Button size="sm" variant="ghost" icon={<IconReset />} onClick={resetRouteTransform}>
          <span className="toolbar-btn-label">{t('canvasArea.resetPosition')}</span>
        </Button>
      )}
      <ViewZoomControl />
      <SheetMapSwitch />
      <div className="format-chips" role="radiogroup" aria-label={t('canvasArea.format')} title={useFrameSummary()}>
        {FORMAT_ORDER.map((key) => (
          <button key={key} type="button" role="radio" aria-checked={key === aspectKey} title={t(FORMATS[key].label)} className={key === aspectKey ? 'format-chip active' : 'format-chip'} onClick={() => setAspectKey(key)}>
            {key}
          </button>
        ))}
      </div>
      {customLayout && <span className="tag-custom">{t('canvasArea.movedManually')}</span>}
      {parkedSlides > 0 && (
        <span className="toolbar-hint" role="status">
          {t('canvasArea.parkedSlides', { count: parkedSlides })}
        </span>
      )}
      {adding && (
        <span className="toolbar-hint" role="status">
          {t('canvasArea.clickToAddPlace')} ·{' '}
          <button type="button" className="link-btn" onClick={() => setAddingWaypoint(false)}>
            {t('canvasArea.cancelEsc')}
          </button>
        </span>
      )}
    </div>
  )
}


function useFrameSummary() {
  const { t } = useTranslation()
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slideCount = useAppStore((s) => s.slides.length)
  const collage = useAppStore((s) => s.collage)
  const { w, h } = FORMATS[aspectKey]

  const photoBackground = usePhotoBackground()
  const ownBackgrounds = useAppStore((s) => s.slides.filter((sl, i) => takesOverride(s, i) && sl.collageOverride?.background).length)
  const mode = slideCount > 1 ? t('canvasArea.summaryCarousel', { count: slideCount, aspect: aspectKey }) : t('canvasArea.summaryFrame', { aspect: aspectKey })
  const own = ownBackgrounds ? ` · ${t('canvasArea.ownBackgrounds', { count: ownBackgrounds })}` : ''
  const preset = gradientPresetName(collage.gradient)
  const background = photoBackground
    ? t('canvasArea.bgPhoto')
    : collage.bgKind === 'gradient'
      ? preset
        ? t('canvasArea.bgGradientPreset', { name: t(preset) })
        : t('canvasArea.bgGradientCustom')
      : collage.bgKind === 'color'
        ? t('canvasArea.bgColor', { color: collage.bgColor.toUpperCase() })
        : collage.bgKind === 'scenery'
          ? t('canvasArea.bgScenery')
          : t('canvasArea.bgTransparent')

  return `${mode} · ${t('canvasArea.background', { background })}${own} · ${w}×${h} px`
}

function SafeZoneToggle() {
  const { t } = useTranslation()
  const shown = useAppStore((s) => s.showSafeZones)
  const setShown = useAppStore((s) => s.setShowSafeZones)
  return (
    <Button
      size="icon"
      variant="ghost"
      className="canvas-corner-btn"
      icon={<IconSafeZone />}
      pressed={shown}
      aria-label={t('canvasArea.safeZones')}
      title={t('canvasArea.safeZonesTitle')}
      onClick={() => setShown(!shown)}
    />
  )
}

const BUTTON_ZOOM_FACTOR = 1.25
const WHEEL_VIEW_ZOOM_RATE = 0.002
// How long the wheel rests before the stretched card is drawn again at its new scale.
const ZOOM_REST_MS = 160
// A view zoomed to a section leaves this much of the viewport around it.
const FOCUS_FILL = 0.6

// How close the editor looks at the card: the card grows and the viewport scrolls. Not the map's zoom.
function ViewZoomControl() {
  const { t } = useTranslation()
  const max = useViewZoom((s) => s.maxZoom)
  // What the frame shows: the stored zoom may stand above what this viewport allows.
  const zoom = Math.min(useViewZoom((s) => s.zoom), max)
  const scale = useViewZoom((s) => s.shownScale)
  const setZoom = useViewZoom((s) => s.setZoom)
  if (scale <= 0) return null
  return (
    <div className="view-zoom" role="group" aria-label={t('canvasArea.viewZoom')}>
      <Button size="icon" variant="ghost" icon={<IconMinus />} aria-label={t('canvasArea.viewZoomOut')} title={`${t('canvasArea.viewZoomOut')} (${t('canvasArea.viewWheelHint')})`} disabled={zoom <= 1} onClick={() => setZoom(zoom / VIEW_ZOOM_STEP)} />
      <button type="button" className="view-zoom-value" title={t('canvasArea.viewFit')} aria-label={`${t('canvasArea.viewFit')} (${Math.round(scale * 100)}%)`} disabled={zoom <= 1} onClick={() => setZoom(1)}>
        {Math.round(scale * 100)}%
      </button>
      <Button size="icon" variant="ghost" icon={<IconPlus />} aria-label={t('canvasArea.viewZoomIn')} title={`${t('canvasArea.viewZoomIn')} (${t('canvasArea.viewWheelHint')})`} disabled={zoom >= max - 0.001} onClick={() => setZoom(Math.min(zoom * VIEW_ZOOM_STEP, max))} />
    </div>
  )
}

function MapZoomControls() {
  const { t } = useTranslation()
  const navigable = useMapNavigable()
  const aspectKey = useAppStore((s) => s.aspectKey)
  const setRouteTransform = useAppStore((s) => s.setRouteTransform)
  const resetRouteTransform = useAppStore((s) => s.resetRouteTransform)
  if (!navigable) return null
  const { w, h } = FORMATS[aspectKey]
  const zoomBy = (factor: number) => setRouteTransform(zoomedAround(useAppStore.getState().routeTransform, { x: w / 2, y: h / 2 }, factor))
  return (
    <div className="map-zoom" role="group" aria-label={t('canvasArea.mapZoom')}>
      <Button size="icon" variant="ghost" icon={<IconPlus />} aria-label={t('canvasArea.zoomIn')} title={`${t('canvasArea.zoomIn')} (${t('canvasArea.wheelZoomHint')})`} onClick={() => zoomBy(BUTTON_ZOOM_FACTOR)} />
      <Button size="icon" variant="ghost" icon={<IconMinus />} aria-label={t('canvasArea.zoomOut')} title={`${t('canvasArea.zoomOut')} (${t('canvasArea.wheelZoomHint')})`} onClick={() => zoomBy(1 / BUTTON_ZOOM_FACTOR)} />
      <Button size="icon" variant="ghost" icon={<IconFit />} aria-label={t('canvasArea.showWholeRoute')} title={t('canvasArea.showWholeRoute')} onClick={resetRouteTransform} />
    </div>
  )
}

function EmptyState({ onFiles }: { onFiles: (files: FileList | null) => void }) {
  const { t } = useTranslation()
  const collage = useAppStore((s) => s.mode === 'collage')
  if (collage) {
    return (
      <StatusCard
        icon={<IconImage />}
        title={t('canvasArea.collageEmptyTitle')}
        actions={
          <FileButton accept="image/*" multiple onFiles={onFiles} variant="primary" icon={<IconUpload />}>
            {t('canvasArea.addPhotos')}
          </FileButton>
        }
      >
        {t('canvasArea.collageEmptyBody')}
      </StatusCard>
    )
  }
  return (
    <StatusCard
      icon={<IconRoute />}
      title={t('canvasArea.emptyTitle')}
      actions={
        <div className="button-row">
          <FileButton accept="image/*" multiple onFiles={onFiles} variant="primary" icon={<IconUpload />}>
            {t('canvasArea.addPhotos')}
          </FileButton>
          <FileButton accept={GPX_ACCEPT} onFiles={onFiles} icon={<IconUpload />}>
            {t('canvasArea.addGpx')}
          </FileButton>
        </div>
      }
    >
      {t('canvasArea.emptyBody')}
    </StatusCard>
  )
}

function FramePreview({ width, height }: { width: number; height: number }) {
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slideCount = useAppStore((s) => s.slides.length)
  const { w, h } = FORMATS[aspectKey]
  return <CanvasStage thumbnail previewScale={pixelSnappedScale(Math.min(width / (w * slideCount), height / h), w, h, window.devicePixelRatio || 1)} />
}

export default function CanvasArea() {
  const workspace = useAppStore((s) => (s.centerView === 'map' ? workspaceFor(s) : undefined))
  if (workspace) {
    return (
      <div className="canvas-area">
        <workspace.Component preview={(box) => <FramePreview {...box} />} />
        <Toast />
      </div>
    )
  }
  return <FrameArea />
}

const zoomedIn = () => {
  const { zoom, maxZoom } = useViewZoom.getState()
  return Math.min(zoom, maxZoom) > 1
}

interface ViewNavigationInput {
  previewScale: number
  fitScale: number
  maxZoom: number
  cardW: number
  activeSlide: number
}

// Zooming the view keeps the point under the pointer (or the viewport's centre) still; a focus request centres a
// point of the card; Ctrl + wheel beside the card zooms, Space + drag or the middle button pans.
function useViewNavigation({ previewScale, fitScale, maxZoom, cardW, activeSlide }: ViewNavigationInput) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const lastCard = useRef<DOMRect | null>(null)
  const space = useRef(false)
  // Space pans only with the pointer over the card's scroller: elsewhere it scrolls and presses as usual.
  const over = useRef(false)
  const [grabbing, setGrabbing] = useState(false)
  // While a Ctrl + wheel zoom is under way the card keeps the scale it was drawn at and is stretched by CSS;
  // it is drawn again at the new scale once the wheel rests. Null when no zoom is under way.
  const [drawnScale, setDrawnScale] = useState<number | null>(null)
  const liveScale = useRef(previewScale)
  const focus = useViewZoom((s) => s.focus)
  const aspectKey = useAppStore((s) => s.aspectKey)

  const card = () => innerRef.current?.firstElementChild?.getBoundingClientRect() ?? null
  const remember = () => {
    lastCard.current = card()
  }

  useEffect(() => {
    useViewZoom.getState().publish(previewScale, maxZoom)
  }, [previewScale, maxZoom])

  useLayoutEffect(() => {
    liveScale.current = previewScale
  }, [previewScale])

  // A new format starts from the whole card.
  useEffect(() => {
    useViewZoom.getState().setZoom(1)
  }, [aspectKey])

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    const now = card()
    if (!scroller || !now) return
    const state = useViewZoom.getState()
    const before = lastCard.current
    if (focus) {
      if (focus.box) {
        // Pick the zoom first; the next layout centres the point at it.
        const room = scroller.getBoundingClientRect()
        const want = Math.min((room.width * FOCUS_FILL) / (Math.max(focus.box.w, 1) * fitScale), (room.height * FOCUS_FILL) / (Math.max(focus.box.h, 1) * fitScale))
        state.focusOn({ x: focus.x, y: focus.y })
        state.setZoom(Math.min(want, maxZoom))
        return
      }
      const room = scroller.getBoundingClientRect()
      const x = now.left + (focus.x - activeSlide * cardW) * previewScale
      const y = now.top + focus.y * previewScale
      scroller.scrollLeft += x - (room.left + room.width / 2)
      scroller.scrollTop += y - (room.top + room.height / 2)
      state.clearFocus()
    } else if (before && before.width > 0 && Math.abs(before.width - now.width) > 0.5) {
      const room = scroller.getBoundingClientRect()
      const pivot = state.pivot ?? { x: room.left + room.width / 2, y: room.top + room.height / 2 }
      const fx = (pivot.x - before.left) / before.width
      const fy = (pivot.y - before.top) / before.height
      scroller.scrollLeft += now.left + fx * now.width - pivot.x
      scroller.scrollTop += now.top + fy * now.height - pivot.y
    }
    lastCard.current = card()
  }, [previewScale, focus, fitScale, maxZoom, cardW, activeSlide])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    // A trackpad or a smooth wheel sends several events a frame: their steps are multiplied and applied once a frame.
    let frame = 0
    let factor = 1
    let pivot = { x: 0, y: 0 }
    let rest = 0
    const apply = () => {
      frame = 0
      const state = useViewZoom.getState()
      state.setZoom(Math.min(Math.min(state.zoom, state.maxZoom) * factor, state.maxZoom), pivot)
      factor = 1
    }
    const onWheel = (e: WheelEvent) => {
      // The map takes Ctrl + wheel over the card; it marks the event when it does.
      if (!(e.ctrlKey || e.metaKey) || e.defaultPrevented) return
      e.preventDefault()
      factor *= Math.exp(-e.deltaY * WHEEL_VIEW_ZOOM_RATE)
      pivot = { x: e.clientX, y: e.clientY }
      if (!frame) frame = requestAnimationFrame(apply)
      setDrawnScale((drawn) => drawn ?? liveScale.current)
      clearTimeout(rest)
      rest = window.setTimeout(() => setDrawnScale(null), ZOOM_REST_MS)
    }
    scroller.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      scroller.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(frame)
      clearTimeout(rest)
    }
  }, [])

  useEffect(() => {
    // Where Space types a character; anywhere else over the card it is the pan key, even with a button focused
    // (held down, it would press that button again on release).
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'TEXTAREA' || (t instanceof HTMLInputElement && !/^(button|checkbox|radio|range|color|file|submit|reset)$/.test(t.type)))
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !over.current || typing(e.target) || !zoomedIn()) return
      e.preventDefault()
      space.current = true
      scrollRef.current?.classList.add('grab')
    }
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !space.current) return
      e.preventDefault()
      space.current = false
      scrollRef.current?.classList.remove('grab')
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  function startGrab(e: ReactMouseEvent) {
    const scroller = scrollRef.current
    if (!scroller || !zoomedIn() || !(e.button === 1 || (e.button === 0 && space.current))) return
    // Captured before the card sees it: a pan of the view is not a click on the card.
    e.preventDefault()
    e.stopPropagation()
    const start = { x: e.clientX, y: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop }
    setGrabbing(true)
    const move = (m: MouseEvent) => {
      scroller.scrollLeft = start.left - (m.clientX - start.x)
      scroller.scrollTop = start.top - (m.clientY - start.y)
    }
    const end = () => {
      setGrabbing(false)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', end)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', end)
  }

  const hover = (inside: boolean) => () => {
    over.current = inside
    if (!inside && space.current) {
      space.current = false
      scrollRef.current?.classList.remove('grab')
    }
  }

  return { scrollRef, innerRef, grabbing, remember, startGrab, enter: hover(true), leave: hover(false), drawnScale: drawnScale ?? previewScale }
}

// The card drawn at `drawnScale`, stretched to `previewScale`; the box around it takes the stretched size, so the
// scroller's extent and the zoom's pivot follow the view and not the drawing.
function StretchedStage({ previewScale, drawnScale, width, height, shiftX = 0 }: { previewScale: number; drawnScale: number; width: number; height: number; shiftX?: number }) {
  const stretch = previewScale / drawnScale
  return (
    <div style={{ width: width * previewScale, height: height * previewScale }}>
      <div style={{ transform: `translateX(${-shiftX * previewScale}px)${stretch === 1 ? '' : ` scale(${stretch})`}`, transformOrigin: '0 0' }}>
        <CanvasStage previewScale={drawnScale} />
      </div>
    </div>
  )
}

interface CardViewportProps {
  fitScale: number
  maxZoom: number
  w: number
  h: number
  slideCount: number
  series: boolean
  activeSlide: number
  padding: number
  bottom: number
}

// The scroller with the card in it: the one part of the frame that follows the view zoom.
function CardViewport({ fitScale, maxZoom, w, h, slideCount, series, activeSlide, padding, bottom }: CardViewportProps) {
  const select = useAppStore((s) => s.select)
  const zoom = Math.min(useViewZoom((s) => s.zoom), maxZoom)
  // Each slide starts on a whole pixel, so a full-bleed photo leaves no see-through line at its edges.
  const previewScale = pixelSnappedScale(fitScale * zoom, w, h, window.devicePixelRatio || 1)
  const { scrollRef, innerRef, grabbing, remember, startGrab, enter, leave, drawnScale } = useViewNavigation({ previewScale, fitScale, maxZoom, cardW: w, activeSlide: series ? activeSlide : 0 })
  return (
    <div
      ref={scrollRef}
      className={['canvas-scroll', zoom > 1 && 'zoomed', grabbing && 'grabbing'].filter(Boolean).join(' ')}
      style={{ bottom }}
      onScroll={remember}
      onPointerEnter={enter}
      onPointerLeave={leave}
      onMouseDownCapture={startGrab}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget || e.target === innerRef.current) select(null)
      }}
    >
      <div ref={innerRef} className="canvas-scroll-inner" style={{ padding }}>
        {previewScale > 0 &&
          (series ? (
            <div className="slide-window" style={{ width: w * previewScale, height: h * previewScale }}>
              <StretchedStage previewScale={previewScale} drawnScale={drawnScale} width={w * slideCount} height={h} shiftX={activeSlide * w} />
            </div>
          ) : (
            <StretchedStage previewScale={previewScale} drawnScale={drawnScale} width={w * slideCount} height={h} />
          ))}
      </div>
    </div>
  )
}

function FrameArea() {
  const { t } = useTranslation()
  const viewportRef = useRef<HTMLDivElement>(null)
  const { width, height } = useElementSize(viewportRef)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const gpxError = useAppStore((s) => s.gpxError)
  const collage = useAppStore((s) => s.mode === 'collage')
  const exporting = useAppStore((s) => s.exporting)
  const hasRoute = useHasRoute()
  const hasPhotos = useHasPhotos()
  const slideCount = useAppStore((s) => s.slides.length)
  const ribbon = useRibbon()
  const activeSlide = useActiveSlide()
  const cellCount = useAppStore((s) => layoutDef(s.slides[0].layoutKey).cells.length)
  const select = useAppStore((s) => s.select)
  // The pen draws on an empty card too: the invitation to add photos steps aside meanwhile.
  const drawing = useAppStore((s) => s.markerMode != null)
  const { importFiles } = useGpxImport()
  const [dragging, setDragging] = useState(false)
  const phone = useMediaQuery(PHONE_QUERY)
  const areaRef = useRef<HTMLDivElement>(null)
  const area = useElementSize(areaRef)

  const { w, h, safeZone } = FORMATS[aspectKey]
  // A tall frame leaves room at its side: the slides go on a rail there instead of under it.
  const rail = h > w && (phone || area.width >= RAIL_MIN_AREA_WIDTH)
  const strip = !ribbon && !(phone && slideCount === 1)
  // A series shows the selected slide, or every slide when asked; a panorama or ribbon is one picture, so it shows whole.
  const wholeCarousel = useAppStore((s) => s.wholeCarousel)
  const series = !ribbon && slideCount > 1 && !wholeCarousel
  const shown = series ? 1 : slideCount
  const padding = phone ? PHONE_VIEWPORT_PADDING : VIEWPORT_PADDING
  // The map-sheet frame is for the desktop and tablet editor; a phone keeps every pixel for the card.
  const sheet = !phone
  const elevationStrip = sheet && hasRoute && !collage
  const stripHeight = useSheetStripHeight()
  const stripRoom = elevationStrip ? stripHeight : 0
  const sheetMap = useAppStore((s) => s.sheetMap)
  const fitScale = width > 0 && height > 0 ? Math.min((width - padding * 2) / (w * shown), (height - padding * 2 - stripRoom) / h, 1) : 0
  const maxZoom = maxViewZoom(fitScale, w * slideCount, h)
  // Only whether the view is zoomed in: the zoom itself is read by the card's viewport, so a zoom gesture
  // re-renders that and not the toolbar, the slide strip and everything else around the card.
  const zoomed = useViewZoom((s) => Math.min(s.zoom, maxZoom) > 1)

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    importFiles(e.dataTransfer.files)
  }

  return (
    <div
      className="canvas-area"
      ref={areaRef}
      onDragOver={(e) => {
        e.preventDefault()
        // Only files from outside get the drop hint; a photo dragged from the pool doesn't.
        setDragging(e.dataTransfer.types.includes('Files'))
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
      }}
      onDropCapture={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <CanvasToolbar />
      <div className={rail ? 'canvas-body rail' : 'canvas-body'}>
        {rail && strip && <SlideStrip vertical />}
        <div
          className="canvas-viewport"
          ref={viewportRef}
          style={stripRoom ? { paddingBottom: stripRoom } : undefined}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) select(null)
          }}
        >
          {/* The map around the card is fitted to it, so it only shows while the whole card does. */}
          {elevationStrip && sheetMap !== 'off' && !zoomed && <SheetMap mode={sheetMap} />}
          <CardViewport fitScale={fitScale} maxZoom={maxZoom} w={w} h={h} slideCount={slideCount} series={series} activeSlide={activeSlide} padding={padding} bottom={stripRoom} />
          {!hasRoute && !hasPhotos && !drawing && cellCount <= 1 && slideCount === 1 && (
            <div className="canvas-overlay">
              {gpxError ? <GpxErrorCard /> : <EmptyState onFiles={importFiles} />}
            </div>
          )}
          {exporting && (
            <div className="export-cover" role="status">
              {t('canvasArea.preparingFiles')}
            </div>
          )}
          {dragging && (
            <div className="drop-indicator" aria-hidden="true">
              <span>{collage ? t('canvasArea.dropPhotos') : t('canvasArea.dropGpxOrPhoto')}</span>
            </div>
          )}
          {sheet && <SheetFrame strip={elevationStrip} />}
          {safeZone && <SafeZoneToggle />}
          <MapZoomControls />
          {!collage && <RouteOffCard />}
          <PostByDefault />
          {/* In the viewport, not over the toolbar: a toast there covered the format and backdrop switches. */}
          <Toast />
        </div>
      </div>
      {canvasControls().map((Controls, i) => (
        <Controls key={i} />
      ))}
      {!rail && strip && <SlideStrip vertical={false} />}
      <PhotoSlidesDialog />
      <PhotoPicker />
    </div>
  )
}
