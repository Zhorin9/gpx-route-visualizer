import { FORMATS, textColumn } from '../../core/formats/registry'
import { nextId } from '../../store/defaults'
import { DUPLICATE_SHIFT, dropElement, selected, slideInView } from '../../store/elements'
import type { AppState, SliceContext } from '../../store/types'
import { textBox } from '../../utils/title'
import { arrowFromCaption } from './geometry'
import { DEFAULT_ARROW, arrowKind, type ArrowNode } from '../../core/model/arrow'
import { settled } from '../../core/model/place'
import { moveArrow } from '../../core/model/arrowPlacement'

export interface ArrowSlice {
  // Starts on the slide in view, from the middle of the frame down and to the right.
  addArrow: () => string
  // A copy 40 px right and down, selected.
  duplicateArrow: (id: number) => void
  removeArrow: (id: number) => void
  updateArrow: (id: number, patch: Partial<ArrowNode>) => void
  // An arrow from a caption to the middle of its slide; null if there is no such caption.
  addArrowFromText: (id: number) => string | null
}

const settledArrow = (s: Pick<AppState, 'slides' | 'aspectKey'>, arrow: ArrowNode) =>
  settled(arrow, arrow.x1, s.slides, FORMATS[s.aspectKey].w, (a, dx) => moveArrow(a, dx, 0))

export function createArrowSlice({ get, commit }: SliceContext): ArrowSlice {
  // A new arrow in the default look, selected.
  function addArrow(s: AppState, ends: Pick<ArrowNode, 'slide' | 'x1' | 'y1' | 'x2' | 'y2'>): string {
    const arrow = settledArrow(s, { ...DEFAULT_ARROW, ...ends, id: nextId(s.arrows) })
    commit(`arrow:add:${arrow.id}`, { arrows: [...s.arrows, arrow], ...selected(arrowKind(arrow.id)) })
    return arrowKind(arrow.id)
  }

  return {
    addArrow: () => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      // From the middle of the frame, a quarter of its width down and to the right.
      const x1 = w / 2
      const y1 = h / 2
      return addArrow(s, { slide: slideInView(s).id, x1, y1, x2: x1 + w / 4, y2: y1 + w / 6 })
    },
    duplicateArrow: (id) => {
      const s = get()
      const source = s.arrows.find((a) => a.id === id)
      if (!source) return
      const copy = settledArrow(s, { ...moveArrow(source, DUPLICATE_SHIFT, DUPLICATE_SHIFT), id: nextId(s.arrows) })
      commit(`arrow:add:${copy.id}`, { arrows: [...s.arrows, copy], ...selected(arrowKind(copy.id)) })
    },
    removeArrow: (id) => commit('arrow:remove', (s) => ({ arrows: s.arrows.filter((a) => a.id !== id), ...dropElement(s, arrowKind(id)) })),
    updateArrow: (id, patch) => commit(`arrow:${id}:${Object.keys(patch).join()}`, (s) => ({ arrows: s.arrows.map((a) => (a.id === id ? settledArrow(s, { ...a, ...patch }) : a)) })),
    addArrowFromText: (id) => {
      const s = get()
      const text = s.texts.find((t) => t.id === id)
      if (!text) return null
      const { w, h } = FORMATS[s.aspectKey]
      return addArrow(s, { slide: text.slide, ...arrowFromCaption(textBox(text, textColumn(s.aspectKey).w), { x: w / 2, y: h / 2 }, w / 4) })
    },
  }
}
