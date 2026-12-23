import { flushSync } from 'react-dom'
import { pickDocument } from '../../store/document'
import { useAppStore } from '../../store/useAppStore'
import { FORMATS } from '../formats/registry'
import { IMAGE_ONLY, UI_ONLY, stageHandle } from '../../utils/exportImage'
import { reflowTo } from '../../utils/reflow'
import i18n from '../../i18n'
import { newCanvas } from '../../utils/image'
import { exactPixelRatio } from '../../utils/math'
import type { AspectKey } from '../../types'

// Owns the editor's export mode (no selection or handles, the format being saved) and restores it; knows no file formats.
export interface FrameSource {
  // Switches the document to a format and waits until it is drawn.
  useFormat: (key: AspectKey) => Promise<void>
  // Moves time-based content (the animation) to `t` seconds and waits until the frame shows it.
  seek: (t: number) => Promise<void>
  // One slide at output resolution.
  render: (slide: number, scale: number) => Promise<HTMLCanvasElement>
  // Restores the document and the editor exactly as they were.
  end: () => void
}

export interface FrameClock {
  // Rendering starts: remember the editor's moment and show the static design.
  hold: () => Promise<void>
  seek: (t: number) => Promise<void>
  // Called once rendering is over, so the clock can return to the live view.
  release: () => void
}

// Drawn under a slide in files, e.g. a map rendered at the output resolution; null = nothing to add.
export type FrameUnderlay = (slide: number, scale: number) => Promise<HTMLCanvasElement | null>

let clock: FrameClock | null = null
let underlay: FrameUnderlay | null = null

export function provideFrameUnderlay(value: FrameUnderlay) {
  underlay = value
}

// Registered by the animation, so the source never imports it.
export function provideFrameClock(value: FrameClock) {
  clock = value
}

// rAF never fires in a hidden tab, so the timeout keeps the export from hanging.
const nextPaint = () =>
  Promise.race([
    new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)))),
    new Promise<void>((resolve) => setTimeout(resolve, 400)),
  ])

let runInProgress: Promise<void> = Promise.resolve()

// `video`: frames of a film, which leave out what belongs in pictures only (the scale bar).
export async function beginStageFrames({ video = false }: { video?: boolean } = {}): Promise<FrameSource> {
  const previous = runInProgress
  let endRun = () => {}
  runInProgress = new Promise((resolve) => (endRun = resolve))
  await previous
  const store = useAppStore
  // What is on the frame is what gets saved, so a previewed template is kept.
  store.getState().keepPreview()
  const before = store.getState()
  const snapshot = pickDocument(before)
  const { selection, routeEditable } = before
  store.getState().setExporting(true)
  store.setState({ selection: null, routeEditable: false })
  // A still image is the static design, even if the animation preview was paused half way.
  await clock?.hold()

  return {
    useFormat: async (key) => {
      store.setState(reflowTo(store.getState(), key))
      await nextPaint()
    },
    seek: async (t) => {
      await clock?.seek(t)
    },
    render: async (slide, scale) => {
      const stage = stageHandle.current
      if (!stage) throw new Error(i18n.t('frameSource.noPreview'))
      const { w, h } = FORMATS[store.getState().aspectKey]
      const size = { w: Math.round(w * scale), h: Math.round(h * scale) }
      const below = await underlay?.(slide, scale)
      // The stage's own commit takes everything waiting on the canvas with it, so the slide is drawn when this returns.
      flushSync(() => store.setState({ frameSlide: slide }))
      const uiNodes = [...stage.find(`.${UI_ONLY}`), ...(video ? stage.find(`.${IMAGE_ONLY}`) : [])].filter((n) => n.visible())
      uiNodes.forEach((n) => n.hide())
      // The stage is drawn at preview size; pixelRatio scales it back up to exactly the slide's pixels.
      const canvas = stage.toCanvas({ pixelRatio: exactPixelRatio({ w: stage.width(), h: stage.height() }, size) })
      uiNodes.forEach((n) => n.show())
      if (!below) return canvas
      const { canvas: out, ctx } = newCanvas(size.w, size.h)
      if (!ctx) return canvas
      ctx.drawImage(below, 0, 0)
      ctx.drawImage(canvas, 0, 0, out.width, out.height)
      return out
    },
    end: () => {
      clock?.release()
      store.setState({ ...snapshot, selection, routeEditable })
      store.getState().setExporting(false)
      endRun()
    },
  }
}
