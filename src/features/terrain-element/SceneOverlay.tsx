import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import FloatingBar from '../../components/FloatingBar'
import { IconMinus, IconPlus, IconReset } from '../../components/icons'
import Button from '../../components/ui/Button'
import { FORMATS } from '../../core/formats/registry'
import { slideIndex } from '../../core/model/place'
import { cleanSceneView, framedView, terrainHeightOf, terrainPlace, terrainScene, usualView, type TerrainView } from '../../core/model/terrainModel'
import { useActiveSlide, useSlidesInView } from '../../store/selectors'
import type { AppState } from '../../store/types'
import { useAppStore } from '../../store/useAppStore'
import { changeView, startAdjusting, stopAdjusting, useAdjusting } from './adjust'
import { IconTerrainModel } from './icon'
import { usePlayback } from '../animation/playback'
import { useFilm } from './playFilm'
import { itemOf, sceneAt, sceneOf, slidesAcross } from './scenes'
import { tryAgain, useModelStates } from './useModelPicture'
import './scene.css'

type Tool = 'turn' | 'move' | 'only-turn'
// In parts of the slide.
interface At {
  x: number
  y: number
}

const WHEEL_RATE = 0.0015
const STEP = 1.25

const turned = (dx: number, dy: number) => (v: TerrainView): TerrainView => ({ ...v, yaw: v.yaw - dx * 180, pitch: v.pitch + dy * 90 })
const shifted = (dx: number, dy: number) => (v: TerrainView): TerrainView => ({ ...v, x: (v.x ?? 0) + dx, y: (v.y ?? 0) + dy })

// What lies under `at` stays there.
function zoomed(factor: number, at?: At) {
  const { key } = useAdjusting.getState()
  return (v: TerrainView): TerrainView => {
    const { zoom } = cleanSceneView({ ...v, zoom: v.zoom * factor })
    if (!at) return { ...v, zoom }
    const s = useAppStore.getState()
    const { x, y } = framedView(v, s.aspectKey, !!key && slidesAcross(s, key) > 1)
    const k = zoom / v.zoom
    return shifted((at.x - 0.5 - x) * (1 - k), (at.y - 0.5 - y) * (1 - k))({ ...v, zoom })
  }
}

// A model standing on a slide isn't cut by a closer view: its frame grows instead.
function zoomBy(factor: number, at?: At) {
  const s = useAppStore.getState()
  const item = itemOf(s, useAdjusting.getState().key ?? '')
  if (item) s.resizeTerrainModel(item.id, item.width * factor)
  else changeView(zoomed(factor, at))
}

interface Box {
  left: number
  top: number
  width: number
  height: number
}

// In frame pixels, from the left edge of the slide in view.
function itemBox(s: AppState, key: string, from: number): Box | null {
  const item = itemOf(s, key)
  if (!item) return null
  const placed = s.placements[key]
  const own = placed?.x != null && placed.y != null
  const place = own ? { x: placed.x!, y: placed.y! } : terrainPlace(item, s.aspectKey)
  const slide = Math.max(0, slideIndex(s.slides, own ? placed.slide : item.slide))
  return { left: (slide - from) * FORMATS[s.aspectKey].w + place.x, top: place.y, width: item.width, height: terrainHeightOf(item) }
}

function Surface({ left, top, width, height, tool }: Box & { tool: Tool }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, { at: At; move: boolean }>())

  const place = (e: { clientX: number; clientY: number }): At => {
    const box = ref.current!.getBoundingClientRect()
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }
  }

  useEffect(() => {
    const el = ref.current!
    el.focus({ preventScroll: true })
    // React's own wheel listener can't stop the page from scrolling.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      e.stopPropagation()
      zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 30 : 1) * WHEEL_RATE * (e.ctrlKey ? 4 : 1)), place(e))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  function down(e: PointerEvent<HTMLDivElement>) {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { at: place(e), move: tool !== 'only-turn' && (tool === 'move' || e.shiftKey || e.button > 0) })
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const all = fingers.current
    const mine = all.get(e.pointerId)
    if (!mine) return
    const at = place(e)
    const [dx, dy] = [at.x - mine.at.x, at.y - mine.at.y]
    const other = [...all].find(([id]) => id !== e.pointerId)?.[1]
    if (other) {
      const shape = height / width
      const apart = (p: At) => Math.max(0.02, Math.hypot(p.x - other.at.x, (p.y - other.at.y) * shape))
      const middle = { x: (at.x + other.at.x) / 2, y: (at.y + other.at.y) / 2 }
      const factor = apart(at) / apart(mine.at)
      if (tool === 'only-turn') zoomBy(factor)
      else changeView((v) => zoomed(factor, middle)(shifted(dx / 2, dy / 2)(v)))
    } else changeView((mine.move ? shifted : turned)(dx, dy))
    mine.at = at
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    fingers.current.delete(e.pointerId)
  }

  function keys(e: KeyboardEvent) {
    const arrows: Record<string, At> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } }
    const arrow = arrows[e.key]
    if (arrow) changeView((tool !== 'only-turn' && (e.shiftKey || tool === 'move') ? shifted : turned)(arrow.x * 0.03, arrow.y * 0.03))
    else if (e.key === '+' || e.key === '=') zoomBy(1.1)
    else if (e.key === '-') zoomBy(1 / 1.1)
    else if (e.key === 'Enter' || e.key === 'Escape') stopAdjusting()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div
      ref={ref}
      className={`terrain-surface is-${tool}`}
      style={{ left, top, width, height }}
      tabIndex={0}
      role="application"
      aria-label={t('terrainModel.surface')}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={keys}
    />
  )
}

export default function SceneOverlay({ previewScale }: { previewScale: number }) {
  const { t } = useTranslation()
  const active = useActiveSlide()
  const view = useSlidesInView()
  const turning = useAdjusting((s) => s.key)
  const sceneKey = useAppStore((s) => (s.exporting || s.markerMode ? null : itemOf(s, turning ?? '') ? turning : sceneAt(s, Math.min(s.activeSlide, s.slides.length - 1))))
  const own = useAppStore(useShallow((s) => (sceneKey ? itemBox(s, sceneKey, view.from) : null)))
  const across = useAppStore((s) => (sceneKey ? slidesAcross(s, sceneKey) : 1))
  const { w, h } = useAppStore((s) => FORMATS[s.aspectKey])
  const look = useAppStore((s) => terrainScene(sceneKey ? sceneOf(s, sceneKey) : undefined).settings.look)
  const picked = useAppStore((s) => s.selection !== null)
  const adjusting = turning !== null && turning === sceneKey
  const live = useAdjusting((s) => s.live !== null)
  const problem = useModelStates((s) => (sceneKey ? s.problems[sceneKey] : undefined))
  const built = useModelStates((s) => !!sceneKey && !!s.last[sceneKey])
  const filming = usePlayback((s) => s.previewing)
  const building = useFilm((s) => s.waiting)
  const [tool, setTool] = useState<Tool>('turn')
  // The card is gone (another view of the editor): the model isn't left open behind it.
  useEffect(() => stopAdjusting, [])
  if (!sceneKey) return null
  const box = own ?? { left: (across > 1 ? 0 : active - view.from) * w, top: 0, width: w * across, height: h }
  const [left, top, width, height] = [box.left, box.top, box.width, box.height].map((v) => v * previewScale)
  // Inside the lower edge, and on the slide even when the model reaches past it.
  const under = Math.min(top + height, h * previewScale)
  const bar = { x: left + width / 2, top: under, bottom: under, className: 'slot-toolbar terrain-bar' }

  if (!adjusting) {
    if (picked || (filming && !building && !problem)) return null
    return (
      <FloatingBar {...bar} label={t('terrainModel.label')}>
        {problem ? (
          <>
            <span role="alert">{t(`terrainModel.problems.${problem}`)}</span>
            <Button size="sm" variant="ghost" onClick={() => tryAgain(sceneKey)}>
              {t('terrainModel.retry')}
            </Button>
          </>
        ) : built && !filming ? (
          <Button size="sm" variant="ghost" icon={<IconTerrainModel />} onClick={() => startAdjusting(sceneKey)}>
            {t('terrainModel.adjust')}
          </Button>
        ) : (
          <span role="status">{t('terrainModel.waiting')}</span>
        )}
      </FloatingBar>
    )
  }
  return (
    <>
      <Surface left={left} top={top} width={width} height={height} tool={own ? 'only-turn' : tool} />
      <FloatingBar {...bar} label={t('terrainModel.adjust')}>
        {live ? (
          !own && (['turn', 'move'] as const).map((each) => (
            <Button key={each} size="sm" variant="ghost" pressed={tool === each} onClick={() => setTool(each)}>
              {t(`terrainModel.${each}`)}
            </Button>
          ))
        ) : (
          <span role="status">{t('terrainModel.waiting')}</span>
        )}
        {!own && <span className="slot-toolbar-sep" />}
        <Button size="icon" variant="ghost" aria-label={t('terrainModel.zoomOut')} title={t('terrainModel.zoomOut')} onClick={() => zoomBy(1 / STEP)}>
          <IconMinus />
        </Button>
        <Button size="icon" variant="ghost" aria-label={t('terrainModel.zoomIn')} title={t('terrainModel.zoomIn')} onClick={() => zoomBy(STEP)}>
          <IconPlus />
        </Button>
        <Button size="icon" variant="ghost" aria-label={t('terrainModel.resetView')} title={t('terrainModel.resetView')} onClick={() => changeView(() => usualView(look))}>
          <IconReset />
        </Button>
        <span className="slot-toolbar-sep" />
        <Button size="sm" variant="primary" onClick={stopAdjusting}>
          {t('terrainModel.done')}
        </Button>
      </FloatingBar>
    </>
  )
}
