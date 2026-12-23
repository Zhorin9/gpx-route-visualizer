import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import FloatingBar from '../../components/FloatingBar'
import { FORMATS } from '../../core/formats/registry'
import { useActiveSlide, useSlidesInView } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { slideBox } from '../../utils/wrappers'
import { fromBox, rad, type ContentBox } from '../../utils/wrappers/box'
import { closeLoop, defaultFontForSlide, simplify, steady, tipSize, type MarkerPoint } from '../../core/model/marker'
import type { SlideId } from '../../types'
import { outlinePoints, paintStroke } from './outline'
import PenBar from './PenBar'
import './marker.css'

// The font a new stroke on this slide is drawn to: its drawing's, or the one the drawing would start with.
function useSlideFont(slide: SlideId): string {
  return useAppStore((s) => {
    const drawing = s.markers.find((d) => d.slide === slide)
    // A font picked before the first stroke is the one the stroke will be saved with.
    return drawing?.font ?? s.markerMode?.font ?? defaultFontForSlide(s.texts, slide)
  })
}

// Maps the slide's content (frame pixels) onto the live canvas, as the card's SlideBox does.
function contentTransform(ctx: CanvasRenderingContext2D, k: number, box: ContentBox | null, w: number, h: number) {
  ctx.setTransform(k, 0, 0, k, 0, 0)
  if (!box) return
  ctx.translate(box.x + box.w / 2, box.y + box.h / 2)
  ctx.rotate(rad(box.rotation))
  ctx.scale(box.w / w, box.w / w)
  ctx.translate(-w / 2, -h / 2)
}

// Live painting at most this often, in ms (about 120 a second).
const MIN_PAINT_MS = 8

// The mode note sits inside the card's bottom edge, where it is always in view.
const MODE_TAG_INSET = 44

interface Props {
  previewScale: number
}

// The pen on the card: over the slide in view, it turns the pointer into strokes. The stroke being drawn is painted
// on a canvas of its own (never part of a file); on release it is steadied, closed if it is a ring, simplified and
// added to the slide's drawing as one undo step.
export default function MarkerCanvas({ previewScale }: Props) {
  const on = useAppStore((s) => s.markerMode != null && !s.exporting)
  return on ? <DrawingInput previewScale={previewScale} /> : null
}

function DrawingInput({ previewScale }: Props) {
  const { t } = useTranslation()
  const slide = useActiveSlide()
  const { from } = useSlidesInView()
  const slideId = useAppStore((s) => s.slides[slide].id)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const { w, h } = FORMATS[aspectKey]
  const box = useAppStore(useShallow((s) => slideBox(s, slide, w, h)))
  const pen = useAppStore((s) => s.pen)
  const font = useSlideFont(slideId)
  const addStroke = useAppStore((s) => s.addMarkerStroke)
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const live = useRef<{ id: number; points: MarkerPoint[]; pressure: boolean } | null>(null)
  const frame = useRef(0)
  const lastPaint = useRef(0)
  const touches = useRef(new Set<number>())
  const [narrow, setNarrow] = useState(false)

  const width = w * previewScale
  const height = h * previewScale
  const left = (slide - from) * width
  const boxScale = box ? box.w / w : 1

  // The map round the card dims, so the card is what the eye is on.
  useEffect(() => {
    const viewport = rootRef.current?.closest('.canvas-viewport')
    if (!viewport) return
    viewport.classList.add('is-marker-drawing')
    const measure = () => setNarrow(viewport.clientWidth < 680)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    return () => {
      viewport.classList.remove('is-marker-drawing')
      observer.disconnect()
    }
  }, [])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  // A finger lifted anywhere (off the card too, where a second finger is never captured) ends its touch.
  useEffect(() => {
    const set = touches.current
    const lift = (e: PointerEvent) => set.delete(e.pointerId)
    window.addEventListener('pointerup', lift, true)
    window.addEventListener('pointercancel', lift, true)
    return () => {
      window.removeEventListener('pointerup', lift, true)
      window.removeEventListener('pointercancel', lift, true)
      set.clear()
    }
  }, [])

  function paint() {
    frame.current = 0
    lastPaint.current = performance.now()
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const stroke = live.current
    if (!stroke) return
    contentTransform(ctx, canvas.width / w, box, w, h)
    const shape = { ...pen, pressure: stroke.pressure, points: stroke.points }
    const points = outlinePoints(shape, font)
    if (points.length < 2) return
    const path = new Path2D()
    path.moveTo(points[0][0], points[0][1])
    for (let i = 1; i < points.length; i++) path.quadraticCurveTo(points[i - 1][0], points[i - 1][1], (points[i - 1][0] + points[i][0]) / 2, (points[i - 1][1] + points[i][1]) / 2)
    path.closePath()
    const xs = points.map((p) => p[0])
    const ys = points.map((p) => p[1])
    const x = Math.min(...xs)
    const y = Math.min(...ys)
    paintStroke(ctx, shape, font, { path, box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } })
  }

  const schedule = () => {
    if (!frame.current) frame.current = requestAnimationFrame(paint)
  }

  // While the pen is down the stroke is painted at once, as it moves: a frame of its own could be held back (a busy
  // page, a window in the background) till the release. A pen sending moves faster than the screen draws is caught
  // up with in the next frame, so a long stroke is not outlined again on every one of them.
  const paintNow = () => {
    if (performance.now() - lastPaint.current < MIN_PAINT_MS) {
      schedule()
      return
    }
    cancelAnimationFrame(frame.current)
    paint()
  }

  // From the pointer to the slide's content, in frame pixels (the stretch of a zoom under way included).
  function pointAt(e: { clientX: number; clientY: number; pressure: number }, pressure: boolean): MarkerPoint {
    const rect = rootRef.current!.getBoundingClientRect()
    const lx = ((e.clientX - rect.left) / rect.width) * w
    const ly = ((e.clientY - rect.top) / rect.height) * h
    const at = box ? fromBox(box, w, h, lx, ly) : { x: lx, y: ly }
    return [at.x, at.y, pressure ? Math.max(0.05, e.pressure) : 0.5]
  }

  function moveTip(e: ReactPointerEvent) {
    const tip = tipRef.current
    const rect = rootRef.current?.getBoundingClientRect()
    if (!tip || !rect || e.pointerType === 'touch') return
    const d = Math.max(6, tipSize(pen, font) * boxScale * (rect.width / w))
    tip.style.transform = `translate(${e.clientX - rect.left - d / 2}px, ${e.clientY - rect.top - d / 2}px)`
    tip.style.width = `${d}px`
    tip.style.height = `${d}px`
    tip.style.opacity = '1'
  }

  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'touch') touches.current.add(e.pointerId)
    // A second finger is a pinch: the stroke under way is dropped.
    if (touches.current.size > 1) {
      live.current = null
      schedule()
      return
    }
    if (e.button !== 0) return
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic events and some multi-touch cases can't be captured; the stroke still works while over the card.
    }
    const pressure = e.pointerType === 'pen'
    live.current = { id: e.pointerId, pressure, points: [pointAt(e, pressure)] }
    paintNow()
  }

  function move(e: ReactPointerEvent<HTMLDivElement>) {
    moveTip(e)
    const stroke = live.current
    if (!stroke || stroke.id !== e.pointerId) return
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const ev of events.length ? events : [e.nativeEvent]) stroke.points.push(pointAt(ev, stroke.pressure))
    paintNow()
  }

  function up(e: ReactPointerEvent<HTMLDivElement>) {
    touches.current.delete(e.pointerId)
    const stroke = live.current
    if (!stroke || stroke.id !== e.pointerId) return
    live.current = null
    let points = stroke.points
    if (pen.smooth) points = steady(points)
    if (pen.closeLoops && pen.pen !== 'highlighter') points = closeLoop(points)
    addStroke(slideId, { pen: pen.pen, color: pen.color, size: pen.size, points: simplify(points), ...(stroke.pressure ? { pressure: true } : null) })
    // Cleared once the card has drawn the stroke, so it never blinks.
    schedule()
  }

  function cancel(e: ReactPointerEvent<HTMLDivElement>) {
    touches.current.delete(e.pointerId)
    if (live.current?.id !== e.pointerId) return
    live.current = null
    schedule()
  }

  const ratio = window.devicePixelRatio || 1
  return (
    <>
      <div
        ref={rootRef}
        className="marker-input"
        style={{ left, width, height }}
        role="application"
        aria-label={t('marker.canvas')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onPointerLeave={() => tipRef.current && (tipRef.current.style.opacity = '0')}
      >
        <canvas ref={canvasRef} width={Math.round(width * ratio)} height={Math.round(height * ratio)} />
        <div ref={tipRef} className="marker-tip" style={{ background: `${pen.color}${pen.pen === 'highlighter' ? '66' : 'cc'}` }} />
      </div>
      <FloatingBar x={left + width / 2} top={0} bottom={0} className="slot-toolbar marker-pen-bar" label={t('marker.penBar')}>
        <PenBar font={font} narrow={narrow} />
      </FloatingBar>
      <FloatingBar x={left + width / 2} top={height - MODE_TAG_INSET} bottom={height - MODE_TAG_INSET} side="below" role="status" className="marker-mode-tag" label={t('marker.modeDrawing')}>
        <b>{t('marker.modeDrawing')}</b> · <kbd>Esc</kbd> {t('marker.modeEsc')} · <kbd>Ctrl</kbd>+<kbd>Z</kbd> {t('marker.modeUndo')}
      </FloatingBar>
    </>
  )
}
