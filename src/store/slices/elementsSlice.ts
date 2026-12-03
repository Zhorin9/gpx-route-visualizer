import { FORMATS } from '../../core/formats/registry'
import { canvasElement } from '../../core/canvas/registry'
import { DEFAULT_MAP_STICKER, stickerKind } from '../../features/map-sticker/model'
import i18n from '../../i18n'
import { makeText, makeWaypoint, nextId } from '../defaults'
import { TEXT_KINDS } from '../textKinds'
import { styledText, styledWaypoint } from '../newElementLook'
import { dayBreaks, selectRouteDays, selectTrack, trackCumKm } from '../derived'
import { routeCaptions } from '../../utils/routeCaptions'

// Large, as on the board, the distance larger still; each stands off its point to its own side.
const END_CAPTIONS = [
  { dx: 30, dy: 40, fontSize: 40 },
  { dx: 40, dy: -60, fontSize: 40 },
]
const DISTANCE_CAPTION = { dx: -200, dy: -40, fontSize: 52 }
import type { DocumentState, ElementsSlice, SliceContext } from '../types'
import type { TextNode } from '../../types'
import { elementLayer } from '../../core/canvas/layers'

const DUPLICATE_SHIFT = 40

type ElementTraces = Pick<DocumentState, 'placements' | 'layerOrder' | 'layoutOverrides'>

function withoutElement(s: ElementTraces, kind: string): ElementTraces {
  const { [kind]: _placed, ...placements } = s.placements
  const layoutOverrides = Object.fromEntries(
    Object.entries(s.layoutOverrides).map(([format, overrides]) => {
      if (!overrides) return [format, overrides]
      const { [kind]: _overridden, ...elements } = overrides.elements
      return [format, { ...overrides, elements }]
    }),
  )
  return { placements, layerOrder: s.layerOrder.filter((key) => key !== elementLayer(kind)), layoutOverrides }
}


// Derived from the list rather than a module counter, so ids stay unique after undo.
export function createElementsSlice({ get, commit }: SliceContext): ElementsSlice {
  const slice: ElementsSlice = {
    addText: (kind = 'text') => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const base = makeText(nextId(s.texts), w, h)
      const shown = { ...base, x: base.x + Math.min(s.activeSlide, s.slides.length - 1) * w }
      const node = styledText(s, { ...shown, ...TEXT_KINDS[kind](s.statsStyle.color, shown) })
      commit('text:add', {
        texts: [...s.texts, node],
        selection: { kind: 'text', id: node.id },
        activeTab: 'texts',
      })
      return node.id
    },
    setIconFinish: (iconFinish) => commit('iconFinish', { iconFinish }),
    addMapSticker: () => {
      const s = get()
      const sticker = { ...DEFAULT_MAP_STICKER, id: nextId(s.mapStickers) }
      commit(`mapSticker:add:${sticker.id}`, { mapStickers: [...s.mapStickers, sticker], selection: { kind: 'element', element: stickerKind(sticker.id) } })
      return stickerKind(sticker.id)
    },
    duplicateMapSticker: (id) => {
      const s = get()
      const source = s.mapStickers.find((m) => m.id === id)
      if (!source) return
      const copy = { ...source, id: nextId(s.mapStickers) }
      const placed = s.placements[stickerKind(id)]
      const shifted = placed && placed.x != null && placed.y != null ? { [stickerKind(copy.id)]: { x: placed.x + DUPLICATE_SHIFT, y: placed.y + DUPLICATE_SHIFT } } : null
      commit(`mapSticker:add:${copy.id}`, {
        mapStickers: [...s.mapStickers, copy],
        placements: { ...s.placements, ...shifted },
        selection: { kind: 'element', element: stickerKind(copy.id) },
      })
    },
    removeMapSticker: (id) =>
      commit('mapSticker:remove', (s) => ({
        mapStickers: s.mapStickers.filter((m) => m.id !== id),
        ...withoutElement(s, stickerKind(id)),
        ...(s.selection?.kind === 'element' && s.selection.element === stickerKind(id) ? { selection: null } : null),
      })),
    arrangeMapStickers: (layout) => commit('mapSticker:arrange', layout),
    setLayerOrder: (layerOrder) => commit(`layers:${layerOrder.join(',')}`, { layerOrder }),
    updateMapSticker: (id, patch) => commit(`mapSticker:${id}`, (s) => ({ mapStickers: s.mapStickers.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    setKicker: (patch) => commit('kicker', (s) => ({ kicker: { ...s.kicker, ...patch } })),
    setStamp: (stamp) => commit('stamp', { stamp, ...(stamp ? null : { selection: null }) }),
    setStampTime: (stampTime) => commit('stamp', { stampTime }),
    updatePhotoLook: (patch) => commit('photoLook', (s) => ({ photoLook: { ...s.photoLook, ...patch } })),
    updateSticker: (patch) => commit('sticker', (s) => (s.sticker ? { sticker: { ...s.sticker, ...patch } } : {})),
    updateText: (id, patch) =>
      commit(`text:${id}:${Object.keys(patch).join()}`, (s) => ({
        texts: s.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      })),
    deleteText: (id) => {
      commit('text:delete', (s) => ({
        texts: s.texts.filter((t) => t.id !== id),
      }))
      get().showToast(i18n.t('elementsSlice.textDeleted'), 'undo')
    },

    duplicateText: (id) => {
      const s = get()
      const original = s.texts.find((t) => t.id === id)
      if (!original) return null
      const { w, h } = FORMATS[s.aspectKey]
      const newId = nextId(s.texts)
      // Offset 24 px, kept on the ribbon. A title's copy is a plain text.
      const copy: TextNode = {
        ...structuredClone(original),
        id: newId,
        x: Math.max(0, Math.min(original.x + 24, w * s.slides.length - 60)),
        y: Math.max(0, Math.min(original.y + 24, h - 20)),
        role: original.role === 'title' ? undefined : original.role,
      }
      // Where the original was placed by hand in another format, its copy goes beside it there too.
      const beside = (texts: Record<number, { x: number; y: number }>) =>
        texts[id] ? { ...texts, [newId]: { x: texts[id].x + 24, y: texts[id].y + 24 } } : texts
      commit('text:duplicate', {
        texts: [...s.texts, copy],
        selection: { kind: 'text', id: newId },
        sourceLayout: s.sourceLayout && { ...s.sourceLayout, texts: beside(s.sourceLayout.texts) },
        layoutOverrides: Object.fromEntries(
          Object.entries(s.layoutOverrides).map(([key, ov]) => [key, ov && { ...ov, texts: beside(ov.texts) }]),
        ) as typeof s.layoutOverrides,
      })
      return newId
    },

    addWaypoint: (trackPos) => {
      const s = get()
      const node = styledWaypoint(s, makeWaypoint(nextId(s.waypoints), trackPos))
      commit('waypoint:add', {
        waypoints: [...s.waypoints, node],
        selection: { kind: 'waypoint', id: node.id },
        addingWaypoint: false,
        activeTab: s.activeTab === 'texts' ? 'texts' : 'route',
      })
      return node.id
    },
    addRouteCaptions: () => {
      const s = get()
      const track = selectTrack(s)
      const cum = trackCumKm(track, dayBreaks(selectRouteDays(s)))
      if (!track || !cum) return
      const first = nextId(s.waypoints)
      const captions = routeCaptions(track.points, cum, s.range, s.statsContent.units)
      const added = captions.map(({ trackPos, text }, i) => ({
        ...styledWaypoint(s, makeWaypoint(first + i, trackPos)),
        text,
        ...(i === captions.length - 1 ? DISTANCE_CAPTION : END_CAPTIONS[i]),
      }))
      commit('waypoint:captions', { waypoints: [...s.waypoints, ...added] })
    },
    updateWaypoint: (id, patch) =>
      commit(`waypoint:${id}:${Object.keys(patch).join()}`, (s) => ({
        waypoints: s.waypoints.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      })),
    updatePointStyle: (patch) => commit(`waypoint:style:${Object.keys(patch).join()}`, (s) => ({ pointStyle: { ...s.pointStyle, ...patch } })),
    deleteWaypoint: (id) => {
      commit('waypoint:delete', (s) => ({
        waypoints: s.waypoints.filter((w) => w.id !== id),
      }))
      get().showToast(i18n.t('elementsSlice.waypointDeleted'), 'undo')
    },

    applyGlobalFont: (family) => {
      commit('globalFont', (s) => ({
        statsStyle: { ...s.statsStyle, fontFamily: family },
        titleStyle: { ...s.titleStyle, fontFamily: family },
        texts: s.texts.map((t) => ({ ...t, fontFamily: family })),
        waypoints: s.waypoints.map((w) => ({ ...w, fontFamily: family })),
      }))
      get().showToast(i18n.t('elementsSlice.fontChanged'), 'undo')
    },

    setPlacement: (kind, placement) => commit(`element:move:${kind}`, (s) => ({ placements: { ...s.placements, [kind]: placement } })),

    deleteSelection: () => {
      const sel = get().selection
      if (!sel) return
      if (sel.kind === 'text') slice.deleteText(sel.id)
      else if (sel.kind === 'waypoint') slice.deleteWaypoint(sel.id)
      else if (sel.kind === 'element') canvasElement(sel.element)?.remove?.(sel.element)
    },

    nudgeSelection: (dx, dy) => {
      const s = get()
      const sel = s.selection
      if (!sel) return
      if (sel.kind === 'text') {
        commit(`nudge:text:${sel.id}`, {
          texts: s.texts.map((t) => (t.id === sel.id ? { ...t, x: t.x + dx, y: t.y + dy } : t)),
        })
      } else if (sel.kind === 'waypoint') {
        commit(`nudge:waypoint:${sel.id}`, {
          waypoints: s.waypoints.map((w) => (w.id === sel.id ? { ...w, dx: w.dx + dx, dy: w.dy + dy } : w)),
        })
      }
    },
  }
  return slice
}
