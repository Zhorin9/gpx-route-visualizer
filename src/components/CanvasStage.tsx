import { memo, useEffect, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Stage, Layer } from 'react-konva'
import type Konva from 'konva'
import useGpxImport from '../hooks/useGpxImport'
import useMapNavigation from '../hooks/useMapNavigation'
import { useActiveSlide, useAllSlidesOpaque, useInkIsDark, usePanorama, useSlidesInView, useSlidesOnStage } from '../store/selectors'
import { usePreferences } from '../store/preferences'
import { useAppStore } from '../store/useAppStore'
import { FORMATS } from '../core/formats/registry'
import { layoutDef, ribbonSlot, slideSlots, slotAt, slotCount } from '../utils/layouts'
import { stageHandle } from '../utils/exportImage'
import { slideNumbers } from '../utils/series'
import { fromBox, intoBox, slideBox } from '../utils/wrappers'
import { CommitProbe } from '../core/animation/layers'
import OrderedLayers from './OrderedLayers'
import { stageOverlays, stageUnderlays } from '../core/canvas/chrome'
import BackgroundLayer from './BackgroundLayer'
import PhotoLayer from './PhotoLayer'
import SeriesLayer from './SeriesLayer'
import { PHOTO_DRAG_TYPE } from './panel/PhotoPool'
import MapDropHint from './place/MapDropHint'
import { offerClockSync } from './place/clockSync'
import { dropOnMap, sameTarget, type MapDropTarget } from './place/mapDrop'
import SlotToolbar from './SlotToolbar'
import ElementToolbar from './ElementToolbar'
import WrapperLayer from './WrapperLayer'
import type { SlotRect } from '../utils/layouts'
import { clamp } from '../utils/math'

// thumbnail: the small live preview beside a workspace (the travel map); it only shows the card, so it takes no clicks and has no tools.
// Memoised: a view zoom re-renders the frame around it every frame while the card itself keeps its drawn scale.
export default memo(function CanvasStage({ previewScale, thumbnail = false }: { previewScale: number; thumbnail?: boolean }) {
  const { t } = useTranslation()
  const aspectKey = useAppStore((s) => s.aspectKey)
  const allOpaque = useAllSlidesOpaque()
  const previewBackdrop = usePreferences((p) => p.previewBackdrop)
  const adding = useAppStore((s) => s.addingWaypoint)
  const showSafeZones = usePreferences((p) => p.showSafeZones)
  const select = useAppStore((s) => s.select)
  const slides = useAppStore((s) => s.slides)
  const collage = useAppStore((s) => s.collage)
  const wrapper = useAppStore((s) => s.wrapper)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const mode = useAppStore((s) => s.mode)
  const activeSlide = useActiveSlide()
  const panorama = usePanorama()
  const previewLayoutKey = useAppStore((s) => s.previewLayoutKey)
  const currentLayoutKey = slides[activeSlide].layoutKey
  const assignPhoto = useAppStore((s) => s.assignPhoto)
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  const addPhotoWaypoint = useAppStore((s) => s.addPhotoWaypoint)
  const loadPhotoFiles = useAppStore((s) => s.loadPhotoFiles)
  const setActiveSlide = useAppStore((s) => s.setActiveSlide)
  const { importFiles } = useGpxImport()
  const [dragSlot, setDragSlot] = useState<{ slide: number; index: number } | null>(null)
  const [mapTarget, setMapTarget] = useState<MapDropTarget | null>(null)
  const pendingDrag = useRef<{ x: number; y: number; slot: { slide: number; index: number } | null } | null>(null)
  const dragFrame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(dragFrame.current), [])

  const { w, h, safeZone } = FORMATS[aspectKey]
  const slideCount = slides.length
  const view = useSlidesInView()
  const onStage = useSlidesOnStage()
  // Where the first slide in view starts, in the carousel's pixels.
  const left = view.from * w
  const numbers = slideNumbers(slides)
  const slotsBySlide = panorama
    ? [[ribbonSlot(w, h, slideCount)]]
    : slides.map((slide, i) => (slotCount(slide) ? slideSlots(collage, { slides, carouselKind, mode }, i, w, h) : []))
  // Where each slide's content sits under the wrapper; null where it fills the slide.
  const boxes = slides.map((_, i) => slideBox({ wrapper, slides, carouselKind }, i, w, h))
  const first = boxes[0]
  const mapNavigation = useMapNavigation(previewScale, first, w, h, left)
  const isCheckerboard = !allOpaque && previewBackdrop === 'checkerboard'
  const lightChecker = useInkIsDark()
  const classes = ['stage-wrapper', view.count < slideCount && 'one-slide', isCheckerboard && 'checkerboard', lightChecker && 'light-checker', adding && 'is-adding', mapNavigation.navigable && 'map-navigable'].filter(Boolean).join(' ')

  function deselectAndPickSlide(e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    const stage = e.target.getStage()
    if (e.target !== stage) return
    select(null)
    const x = stage?.getPointerPosition()?.x
    if (x != null && !panorama && slideCount > 1) setActiveSlide(Math.min(slideCount - 1, view.from + Math.floor(x / previewScale / w)))
  }

  function stagePoint(e: DragEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: left + (e.clientX - rect.left) / previewScale, y: (e.clientY - rect.top) / previewScale }
  }

  // A place's photo or the route under the pointer; the first slide's content holds both.
  function mapTargetAt(at: { x: number; y: number }) {
    if (mode === 'collage' || thumbnail) return null
    return dropOnMap(useAppStore.getState(), at, first, w, h, previewScale)
  }

  function slotUnderPointer(e: DragEvent<HTMLDivElement>) {
    const { x, y } = stagePoint(e)
    const slide = panorama ? 0 : clamp(Math.floor(x / w), 0, slideCount - 1)
    const box = boxes[slide]
    const at = box ? fromBox(box, w, h, x - slide * w, y) : { x: panorama ? x : x - slide * w, y }
    const slot = slotAt(slotsBySlide[slide], at.x, at.y)
    return slot ? { slide, slot } : null
  }

  function slotInCarousel(slot: SlotRect, slide: number) {
    const box = boxes[slide]
    if (!box) return { ...slot, x: slot.x + slide * w }
    const scale = box.w / w
    const c = intoBox(box, w, h, slot.x + slot.w / 2, slot.y + slot.h / 2)
    return { x: slide * w + c.x - (slot.w * scale) / 2, y: c.y - (slot.h * scale) / 2, w: slot.w * scale, h: slot.h * scale, rotation: (slot.rotation ?? 0) + box.rotation }
  }

  function endDrag() {
    setDragSlot(null)
    setMapTarget(null)
    pendingDrag.current = null
    cancelAnimationFrame(dragFrame.current)
    dragFrame.current = 0
  }

  // On the route's own slide the photo frame is the background under the whole map: a place or the
  // route under the pointer comes first there, the frame takes what is left. Elsewhere frames come first.
  const mapFirst = (slot: ReturnType<typeof slotUnderPointer>) => mode === 'map' && (!slot || slot.slide === 0)

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    const slot = slotUnderPointer(e)
    const slotHint = slot ? { slide: slot.slide, index: slot.slot.index } : null
    if (slot) e.preventDefault()
    const types = e.dataTransfer.types
    if (!mapFirst(slot) || (!types.includes(PHOTO_DRAG_TYPE) && !types.includes('Files'))) {
      setDragSlot(slotHint)
      pendingDrag.current = null
      setMapTarget(null)
      return
    }
    // dragover fires every few dozen ms: places and the route are looked up at most once a frame.
    pendingDrag.current = { ...stagePoint(e), slot: slotHint }
    if (!dragFrame.current) {
      dragFrame.current = requestAnimationFrame(() => {
        dragFrame.current = 0
        const pending = pendingDrag.current
        if (!pending) return
        const next = mapTargetAt(pending)
        setMapTarget((prev) => (sameTarget(prev, next) ? prev : next))
        setDragSlot(next ? null : pending.slot)
      })
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    endDrag()
    const photoId = e.dataTransfer.getData(PHOTO_DRAG_TYPE)
    const images = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'))
    if (!photoId && !images.length) return
    const target = slotUnderPointer(e)
    const onMap = mapFirst(target) ? mapTargetAt(stagePoint(e)) : null
    if (target && !onMap) {
      e.preventDefault()
      e.stopPropagation()
      const place = { slide: target.slide, index: target.slot.index }
      if (photoId) assignPhoto(place.slide, place.index, Number(photoId))
      else importFiles(images, place)
      return
    }
    if (!onMap) return
    e.preventDefault()
    e.stopPropagation()
    if (onMap.kind === 'place') {
      if (photoId) updateWaypoint(onMap.id, { photoId: Number(photoId), photoCrop: undefined })
      else void loadPhotoFiles([images[0]], { waypoint: onMap.id })
      select({ kind: 'waypoint', id: onMap.id })
    } else if (photoId) {
      addPhotoWaypoint(onMap.pos, Number(photoId))
      offerClockSync(Number(photoId), onMap.pos)
    } else void loadPhotoFiles([images[0]], { trackPos: onMap.pos })
  }

  const dragRect = dragSlot ? slotInCarousel(slotsBySlide[dragSlot.slide][dragSlot.index], dragSlot.slide) : null

  return (
    <div
      className={classes}
      onDragOver={handleDragOver}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) endDrag()
      }}
      onDrop={handleDrop}
      style={{
        width: w * view.count * previewScale,
        height: h * previewScale,
        ...(!allOpaque && !isCheckerboard ? { background: previewBackdrop } : null),
      }}
    >
      {/* The map lies under the first slide's content, so it shrinks into the same box. */}
      <div
        className="stage-underlays"
        style={
          first
            ? {
                transformOrigin: `${(w / 2 - left) * previewScale}px ${(h / 2) * previewScale}px`,
                transform: `translate(${(first.x + first.w / 2 - w / 2) * previewScale}px, ${(first.y + first.h / 2 - h / 2) * previewScale}px) rotate(${first.rotation}deg) scale(${first.w / w})`,
              }
            : undefined
        }
      >
        {stageUnderlays().map((Underlay, i) => (
          <Underlay key={i} previewScale={previewScale} />
        ))}
      </div>
      {/* Sized to the preview: a full-size canvas would be redrawn only to be cropped by CSS. */}
      <Stage
        ref={(stage) => {
          stageHandle.current = stage
        }}
        x={-onStage.from * w * previewScale}
        width={w * onStage.count * previewScale}
        height={h * previewScale}
        scaleX={previewScale}
        scaleY={previewScale}
        listening={!thumbnail}
        onMouseDown={(e) => {
          deselectAndPickSlide(e)
          mapNavigation.startPan(e)
        }}
        onWheel={mapNavigation.zoomAtPointer}
        onTouchStart={deselectAndPickSlide}
      >
        <BackgroundLayer />
        <PhotoLayer />
        <SeriesLayer />
        <Layer>
          <CommitProbe />
          <OrderedLayers />
        </Layer>
        <WrapperLayer />
      </Stage>

      {/* HTML overlays, so they can never end up in an exported image. */}
      {!thumbnail && <SlotToolbar previewScale={previewScale} />}
      {!thumbnail && <ElementToolbar />}
      {!thumbnail &&
        stageOverlays().map((Overlay, i) => (
          <Overlay key={i} previewScale={previewScale} />
        ))}
      {dragRect && !thumbnail && (
        <div
          className="drop-slot"
          style={{
            left: (dragRect.x - left) * previewScale,
            top: dragRect.y * previewScale,
            width: dragRect.w * previewScale,
            height: dragRect.h * previewScale,
            transform: dragRect.rotation ? `rotate(${dragRect.rotation}deg)` : undefined,
          }}
        >
          {t('canvasStage.dropToAdd')}
        </div>
      )}
      {mapTarget && !thumbnail && <MapDropHint target={mapTarget} box={first} w={w} h={h} left={left} previewScale={previewScale} />}
      {slideCount > 1 && !thumbnail && (
        <div className="slide-dividers" aria-hidden="true">
          {numbers.slice(view.from, view.from + view.count).map((n, k) => {
            const i = view.from + k
            return (
              <div key={i} className={['slide-divider', i === activeSlide && 'active', i === slideCount - 1 && 'last'].filter(Boolean).join(' ')} style={{ width: w * previewScale }}>
                <span>{n == null ? t('canvasStage.skippedSlide') : t('canvasStage.slide', { n })}</span>
              </div>
            )
          })}
        </div>
      )}
      {!thumbnail && previewLayoutKey && previewLayoutKey !== currentLayoutKey && (
        <>
          <div
            className="layout-preview-outline"
            style={{ left: (activeSlide - view.from) * w * previewScale + 6, width: w * previewScale - 12 }}
            aria-hidden="true"
          />
          <span className="layout-preview-tag" style={{ left: (activeSlide - view.from + 0.5) * w * previewScale }}>{t('canvasStage.layoutPreview', { layout: t(layoutDef(previewLayoutKey).label) })}</span>
        </>
      )}
      {safeZone && showSafeZones && !thumbnail && (
        <div className="safe-zones" aria-hidden="true">
          <div className="safe-zone" style={{ height: safeZone.top * previewScale }}>
            <span>{t(safeZone.topLabel)}</span>
          </div>
          <div className="safe-zone bottom" style={{ height: safeZone.bottom * previewScale }}>
            <span>{t(safeZone.bottomLabel)}</span>
          </div>
          {safeZone.left > 0 && <div className="safe-zone side" style={{ left: 0, width: safeZone.left * previewScale }} />}
          {safeZone.right > 0 && <div className="safe-zone side right" style={{ right: 0, width: safeZone.right * previewScale }} />}
        </div>
      )}
    </div>
  )
})
