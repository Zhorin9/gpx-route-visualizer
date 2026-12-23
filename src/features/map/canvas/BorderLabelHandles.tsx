import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSlidesInView } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { labelBox, marksLook, type MarkLabel, type TextLook } from '../../borders/marks'
import type { LabelOffset } from '../../../core/model/borders'
import { lightGround } from '../model/styles'
import { useMapBorderMarks } from './useMapBorderMarks'

// Over the stage, one handle per name on the background map: drag to move it, double-click to put it back.
// HTML, so it never reaches the file.

// Frame pixels per arrow press.
const KEY_STEP = 4
const KEY_STEP_LARGE = 24

export default function BorderLabelHandles({ previewScale }: { previewScale: number }) {
  const { t } = useTranslation()
  const { settings, borders, marks, fonts, height, unit, shown } = useMapBorderMarks()
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; from: LabelOffset; stop: () => void } | null>(null)
  // Only while the map's settings are open: elsewhere the names must not catch clicks meant for what lies over them.
  const editing = useAppStore((s) => s.activeTab === 'route' && s.subTabs.route === 'map')
  const { from } = useSlidesInView()
  const activeSlide = useAppStore((s) => Math.min(s.activeSlide, s.slides.length - 1))
  const active = editing && shown && (marks.labels.length > 0 || marks.parks.length > 0)
  const ids = [...marks.labels, ...marks.parks].map((l) => l.id).join('|')
  // A drag ends with the handle it began on: when that name goes (the panel closes, the countries change), the
  // step is closed, or every later change would join it.
  useEffect(() => {
    const d = drag.current
    if (d && !(active && ids.split('|').includes(d.id))) d.stop()
  }, [active, ids])
  useEffect(() => () => drag.current?.stop(), [])
  if (!active) return null
  const look = marksLook(borders, lightGround(settings), fonts)

  const setOffset = (id: string, offset: LabelOffset | null) => {
    const s = useAppStore.getState()
    const current = s.map.borders ?? borders
    const offsets = { ...current.offsets }
    if (offset) offsets[id] = offset
    else delete offsets[id]
    s.updateMap({ borders: { ...borders, ...current, offsets } })
  }

  const down = (e: ReactPointerEvent<HTMLDivElement>, id: string) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    useAppStore.getState().startDraft()
    const pointer = e.pointerId
    // The window hears the release too, should the handle be gone by then.
    const release = (ev: PointerEvent) => ev.pointerId === pointer && stop()
    const stop = () => {
      if (drag.current?.pointer !== pointer) return
      drag.current = null
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      useAppStore.getState().endDraft(true)
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    drag.current = { id, pointer, x: e.clientX, y: e.clientY, from: borders.offsets[id] ?? [0, 0], stop }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    setOffset(d.id, [d.from[0] + (e.clientX - d.x) / previewScale, d.from[1] + (e.clientY - d.y) / previewScale])
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer === e.pointerId) drag.current.stop()
  }

  // From the keyboard: arrows move the name a little (with Shift, more), Delete or Backspace puts it back.
  // The keys stop here, so the editor's own shortcuts (delete the selection, walk the slides) do not run as well.
  const key = (e: ReactKeyboardEvent<HTMLDivElement>, id: string) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      e.stopPropagation()
      if (borders.offsets[id]) setOffset(id, null)
      return
    }
    const step = e.shiftKey ? KEY_STEP_LARGE : KEY_STEP
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!by) return
    e.preventDefault()
    e.stopPropagation()
    const from = useAppStore.getState().map.borders?.offsets?.[id] ?? [0, 0]
    setOffset(id, [from[0] + by[0], from[1] + by[1]])
  }

  const handle = (l: MarkLabel, text: TextLook) => {
    const box = labelBox(l, text)
    // Tab reaches only the names on the slide in front, inside the frame; the rest are not seen.
    const seen = l.x >= activeSlide * unit && l.x < (activeSlide + 1) * unit && l.y >= 0 && l.y <= height
    return (
      <div
        key={l.id}
        className="border-label-handle"
        role="button"
        tabIndex={seen ? 0 : -1}
        aria-label={l.beside ? t('map.borders.handleLabelBeside', { name: l.text, beside: l.beside }) : t('map.borders.handleLabel', { name: l.text })}
        title={t('map.borders.dragHint')}
        style={{
          left: (l.x - from * unit) * previewScale,
          top: l.y * previewScale,
          width: box.w * previewScale,
          height: box.h * previewScale,
          transform: `translate(-50%, -50%) rotate(${l.angle}deg)`,
        }}
        onPointerDown={(e) => down(e, l.id)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={() => borders.offsets[l.id] && setOffset(l.id, null)}
        onKeyDown={(e) => key(e, l.id)}
      />
    )
  }
  return (
    <>
      {marks.labels.map((l) => handle(l, look.names))}
      {marks.parks.map((l) => handle(l, look.parks))}
    </>
  )
}
