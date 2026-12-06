import { FORMATS, textColumn } from '../../core/formats/registry'
import { canvasElement } from '../../core/canvas/registry'
import { DEFAULT_MAP_STICKER, stickerKind } from '../../features/map-sticker/model'
import { DEFAULT_ARROW, arrowKind, type ArrowNode } from '../../features/annotation-arrow/model'
import { arrowFromCaption } from '../../features/annotation-arrow/geometry'
import { moveArrow } from '../../features/annotation-arrow/placement'
import { DEFAULT_CHAT, chatKind, type ChatSticker } from '../../features/chat-sticker/model'
import i18n from '../../i18n'
import { makeText, makeWaypoint, nextId } from '../defaults'
import { TEXT_KINDS } from '../textKinds'
import { styledText, styledWaypoint } from '../newElementLook'
import { dayBreaks, selectRouteDays, selectTrack, trackCumKm } from '../derived'
import { routeCaptions } from '../../utils/routeCaptions'
import { textBox } from '../../utils/title'

// Large, as on the board, the distance larger still; each stands off its point to its own side.
const END_CAPTIONS = [
  { dx: 30, dy: 40, fontSize: 40 },
  { dx: 40, dy: -60, fontSize: 40 },
]
const DISTANCE_CAPTION = { dx: -200, dy: -40, fontSize: 52 }
import type { AppState, DocumentState, ElementsSlice, SliceContext } from '../types'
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

// An element's traces gone, and the selection with it if it was selected.
function dropElement(s: AppState, kind: string): Partial<AppState> {
  return { ...withoutElement(s, kind), ...(s.selection?.kind === 'element' && s.selection.element === kind ? { selection: null } : null) }
}

// A copy of a hand-placed element goes a little off the original's spot.
function placedBeside(s: Pick<DocumentState, 'placements'>, from: string, to: string): DocumentState['placements'] {
  const placed = s.placements[from]
  return placed && placed.x != null && placed.y != null ? { ...s.placements, [to]: { x: placed.x + DUPLICATE_SHIFT, y: placed.y + DUPLICATE_SHIFT } } : s.placements
}

// Left edge of the slide in view, where new elements go.
function slideLeft(s: Pick<AppState, 'activeSlide' | 'slides' | 'aspectKey'>): number {
  return Math.min(s.activeSlide, s.slides.length - 1) * FORMATS[s.aspectKey].w
}

const selected = (kind: string) => ({ selection: { kind: 'element' as const, element: kind } })


// Derived from the list rather than a module counter, so ids stay unique after undo.
export function createElementsSlice({ get, commit }: SliceContext): ElementsSlice {
  // A new arrow in the default look, selected.
  function addArrow(s: AppState, ends: Pick<ArrowNode, 'x1' | 'y1' | 'x2' | 'y2'>): string {
    const arrow: ArrowNode = { ...DEFAULT_ARROW, ...ends, id: nextId(s.arrows) }
    commit(`arrow:add:${arrow.id}`, { arrows: [...s.arrows, arrow], ...selected(arrowKind(arrow.id)) })
    return arrowKind(arrow.id)
  }

  const slice: ElementsSlice = {
    addText: (kind = 'text') => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const base = makeText(nextId(s.texts), w, h)
      const shown = { ...base, x: base.x + slideLeft(s) }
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
      commit(`mapSticker:add:${copy.id}`, {
        mapStickers: [...s.mapStickers, copy],
        placements: placedBeside(s, stickerKind(id), stickerKind(copy.id)),
        ...selected(stickerKind(copy.id)),
      })
    },
    removeMapSticker: (id) =>
      commit('mapSticker:remove', (s) => ({
        mapStickers: s.mapStickers.filter((m) => m.id !== id),
        ...dropElement(s, stickerKind(id)),
      })),
    arrangeMapStickers: (layout) => commit('mapSticker:arrange', layout),
    addArrow: () => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      // From the middle of the frame, a quarter of its width down and to the right.
      const x1 = slideLeft(s) + w / 2
      const y1 = h / 2
      return addArrow(s, { x1, y1, x2: x1 + w / 4, y2: y1 + w / 6 })
    },
    addArrowFromText: (id) => {
      const s = get()
      const text = s.texts.find((t) => t.id === id)
      if (!text) return null
      const { w, h } = FORMATS[s.aspectKey]
      return addArrow(s, arrowFromCaption(textBox(text, textColumn(s.aspectKey).w), { x: slideLeft(s) + w / 2, y: h / 2 }, w / 4))
    },
    duplicateArrow: (id) => {
      const s = get()
      const source = s.arrows.find((a) => a.id === id)
      if (!source) return
      const copy: ArrowNode = { ...moveArrow(source, DUPLICATE_SHIFT, DUPLICATE_SHIFT), id: nextId(s.arrows) }
      commit(`arrow:add:${copy.id}`, { arrows: [...s.arrows, copy], ...selected(arrowKind(copy.id)) })
    },
    removeArrow: (id) => commit('arrow:remove', (s) => ({ arrows: s.arrows.filter((a) => a.id !== id), ...dropElement(s, arrowKind(id)) })),
    updateArrow: (id, patch) => commit(`arrow:${id}:${Object.keys(patch).join()}`, (s) => ({ arrows: s.arrows.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
    addChatSticker: () => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const sticker: ChatSticker = {
        ...DEFAULT_CHAT,
        id: nextId(s.chatStickers),
        x: slideLeft(s) + (w - DEFAULT_CHAT.width) / 2,
        y: h / 3,
        replyLabel: i18n.t('chat.replyLabel'),
        messages: [
          { id: 1, text: i18n.t('chat.sampleQuote'), from: 'quote' },
          { id: 2, text: i18n.t('chat.sampleReply'), from: 'them' },
        ],
      }
      commit(`chat:add:${sticker.id}`, { chatStickers: [...s.chatStickers, sticker], ...selected(chatKind(sticker.id)) })
      return chatKind(sticker.id)
    },
    duplicateChatSticker: (id) => {
      const s = get()
      const source = s.chatStickers.find((c) => c.id === id)
      if (!source) return
      const copy: ChatSticker = { ...structuredClone(source), id: nextId(s.chatStickers), x: source.x + DUPLICATE_SHIFT, y: source.y + DUPLICATE_SHIFT }
      commit(`chat:add:${copy.id}`, {
        chatStickers: [...s.chatStickers, copy],
        placements: placedBeside(s, chatKind(id), chatKind(copy.id)),
        ...selected(chatKind(copy.id)),
      })
    },
    removeChatSticker: (id) => commit('chat:remove', (s) => ({ chatStickers: s.chatStickers.filter((c) => c.id !== id), ...dropElement(s, chatKind(id)) })),
    updateChatSticker: (id, patch) => commit(`chat:${id}:${Object.keys(patch).join()}`, (s) => ({ chatStickers: s.chatStickers.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
    setLayerOrder: (layerOrder) => commit(`layers:${layerOrder.join(',')}`, { layerOrder }),
    updateMapSticker: (id, patch) => commit(`mapSticker:${id}`, (s) => ({ mapStickers: s.mapStickers.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    setKicker: (patch) => commit('kicker', (s) => ({ kicker: { ...s.kicker, ...patch } })),
    setStamp: (stamp) => commit('stamp', { stamp, ...(stamp ? null : { selection: null }) }),
    setStampTime: (stampTime) => commit('stamp', { stampTime }),
    updateWeather: (patch) => commit(`weather:${Object.keys(patch).join()}`, (s) => ({ weather: { ...s.weather, ...patch } })),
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
      // A slot only lets go of its photo: the photo stays in the library.
      else if (sel.kind === 'slot') get().clearSlot(sel.slide, sel.index)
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
