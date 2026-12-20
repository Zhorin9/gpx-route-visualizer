import { FORMATS, textColumn } from '../../core/formats/registry'
import { canvasElement } from '../../core/canvas/registry'
import { DEFAULT_MAP_STICKER, stickerKind } from '../../features/map-sticker/model'
import { DEFAULT_ARROW, arrowKind, type ArrowNode } from '../../features/annotation-arrow/model'
import { arrowFromCaption } from '../../features/annotation-arrow/geometry'
import { moveArrow } from '../../features/annotation-arrow/placement'
import { DEFAULT_CHAT, chatKind, type ChatSticker } from '../../features/chat-sticker/model'
import { ASPECT, DEFAULT_WIDTH, EMPTY_FIELDS, boardingKind, firstLeg, variantOf, type BoardingPass } from '../../features/boarding/model'
import { defaultFontForSlide, drawingCentre, isHandFont, markerKind, movePoints, type MarkerDrawing } from '../../features/marker/model'
import i18n from '../../i18n'
import { makeText, makeWaypoint, nextId } from '../defaults'
import { TEXT_KINDS } from '../textKinds'
import { textLevel } from '../../utils/fontPairs'
import { styledText, styledWaypoint } from '../newElementLook'
import { canTilt, pointLook, scatterTilts, withLook } from '../../components/place/placeLayout'
import { dayBreaks, selectRouteDays, selectTrack, trackCumKm } from '../derived'
import { routeCaptions } from '../../utils/routeCaptions'
import { distanceAt, posAtDistance } from '../../utils/geometry'
import { clamp } from '../../utils/math'
import { matchGeo } from '../../utils/series'
import { cameraKey } from '../../utils/photoClock'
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

const STROKE_SHIFT = 30

// Every drawing gesture is a step of its own, even two quick strokes in a row.
let gesture = 0

// The slide a drawing sits on: where the middle of its strokes is.
function drawingSlide(s: Pick<AppState, 'aspectKey' | 'slides'>, drawing: MarkerDrawing): number {
  const x = drawingCentre(drawing)?.x ?? 0
  return Math.min(Math.max(Math.floor(x / FORMATS[s.aspectKey].w), 0), s.slides.length - 1)
}

// The handwritten texts of a slide (not the title, not icons) in the drawing's font: the ring and the note look like one pen.
function restyledTexts(s: Pick<AppState, 'aspectKey' | 'texts'>, slide: number, font: string): AppState['texts'] {
  const w = FORMATS[s.aspectKey].w
  return s.texts.map((t) => (t.role !== 'title' && !t.icon && Math.floor(t.x / w) === slide && isHandFont(t.fontFamily) && t.fontFamily !== font ? { ...t, fontFamily: font } : t))
}

function withStrokes(markers: MarkerDrawing[], id: number, change: (strokes: MarkerDrawing['strokes']) => MarkerDrawing['strokes']): MarkerDrawing[] {
  return markers.map((d) => (d.id === id ? { ...d, strokes: change(d.strokes) } : d))
}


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
    addMarkerStroke: (slide, stroke) => {
      const s = get()
      const w = FORMATS[s.aspectKey].w
      const existing = s.markers.find((d) => d.strokes.length && drawingSlide(s, d) === slide)
      // A font picked before the first stroke goes to the new drawing and its slide's texts.
      const picked = existing ? undefined : s.markerMode?.font
      const drawing: MarkerDrawing = existing ?? { id: nextId(s.markers), strokes: [], font: picked ?? defaultFontForSlide(s.texts, slide, w), linked: true }
      const added = { ...stroke, id: nextId(drawing.strokes), font: drawing.font }
      const next = { ...drawing, strokes: [...drawing.strokes, added] }
      commit(`marker:stroke:${++gesture}`, {
        markers: existing ? s.markers.map((d) => (d.id === drawing.id ? next : d)) : [...s.markers, next],
        ...(picked ? { texts: restyledTexts(s, slide, picked) } : null),
      })
      return drawing.id
    },
    updateMarkerStroke: (drawing, stroke, patch) =>
      commit(`marker:${drawing}:${stroke}:${Object.keys(patch).join()}`, (s) => ({
        markers: withStrokes(s.markers, drawing, (strokes) => strokes.map((st) => (st.id === stroke ? { ...st, ...patch } : st))),
      })),
    moveMarkerStroke: (drawing, stroke, dx, dy) => {
      const s = get()
      const target = s.markers.find((d) => d.id === drawing)
      if (!target || (dx === 0 && dy === 0)) return
      const moved = (by: number) => ({ ...target, strokes: target.strokes.map((st) => (st.id === stroke ? { ...st, points: movePoints(st.points, by, dy) } : st)) })
      // The drawing stays on its slide (one per slide): a stroke dragged past the border stops where the middle of
      // the drawing would cross it.
      const slide = drawingSlide(s, target)
      let x = dx
      if (drawingSlide(s, moved(x)) !== slide) {
        let lo = 0
        for (let i = 0; i < 24; i++) {
          const mid = (lo + x) / 2
          if (drawingSlide(s, moved(mid)) === slide) lo = mid
          else x = mid
        }
        x = lo
      }
      if (x === 0 && dy === 0) return
      const next = moved(x)
      commit(`marker:move:${++gesture}`, { markers: s.markers.map((d) => (d.id === drawing ? next : d)) })
    },
    reorderMarkerStroke: (drawing, stroke, to) =>
      commit(`marker:order:${++gesture}`, (s) => ({
        markers: withStrokes(s.markers, drawing, (strokes) => {
          const picked = strokes.find((st) => st.id === stroke)
          if (!picked) return strokes
          const rest = strokes.filter((st) => st !== picked)
          return to === 'front' ? [...rest, picked] : [picked, ...rest]
        }),
      })),
    duplicateMarkerStroke: (drawing, stroke) => {
      const s = get()
      const source = s.markers.find((d) => d.id === drawing)?.strokes.find((st) => st.id === stroke)
      if (!source) return
      const id = nextId(s.markers.find((d) => d.id === drawing)!.strokes)
      commit(`marker:add:${++gesture}`, {
        markers: withStrokes(s.markers, drawing, (strokes) => [...strokes, { ...source, id, points: movePoints(source.points, STROKE_SHIFT, STROKE_SHIFT) }]),
        ...selected(markerKind(drawing)),
        markerStroke: { drawing, stroke: id },
      })
    },
    removeMarkerStroke: (drawing, stroke) => {
      // A stroke already gone (an undo took it) leaves no empty step behind.
      if (!get().markers.some((d) => d.id === drawing && d.strokes.some((st) => st.id === stroke))) return
      commit('marker:remove', (s) => {
        const target = s.markers.find((d) => d.id === drawing)
        if (!target) return {}
        const strokes = target.strokes.filter((st) => st.id !== stroke)
        if (strokes.length) return { markers: s.markers.map((d) => (d.id === drawing ? { ...d, strokes } : d)), markerStroke: null }
        return { markers: s.markers.filter((d) => d.id !== drawing), markerStroke: null, ...dropElement(s, markerKind(drawing)) }
      })
    },
    setMarkerFont: (drawing, font) =>
      commit(`marker:font:${++gesture}`, (s) => {
        const target = s.markers.find((d) => d.id === drawing)
        if (!target) return {}
        return {
          markers: s.markers.map((d) => (d.id === drawing ? { ...d, font } : d)),
          texts: restyledTexts(s, drawingSlide(s, target), font),
        }
      }),
    setMarkerLinked: (drawing, linked) => commit(`marker:linked:${++gesture}`, (s) => ({ markers: s.markers.map((d) => (d.id === drawing ? { ...d, linked } : d)) })),
    removeMarker: (drawing) => commit('marker:remove', (s) => ({ markers: s.markers.filter((d) => d.id !== drawing), markerStroke: null, ...dropElement(s, markerKind(drawing)) })),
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
    addBoardingPass: () => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const leg = firstLeg(s.routeSource?.parts ?? [])
      const variant = variantOf(leg?.plan?.mode ?? null)
      const width = DEFAULT_WIDTH[variant]
      const jokes = variant === 'rail'
        ? { seat: '45', gate: '7', klass: i18n.t('boarding.sample.klass') }
        : { seat: i18n.t('boarding.sample.seat'), gate: i18n.t('boarding.sample.gate'), klass: i18n.t('boarding.sample.klass'), boarding: i18n.t('boarding.sample.boarding') }
      const pass: BoardingPass = {
        id: nextId(s.boardingPasses),
        x: slideLeft(s) + (w - width) / 2,
        y: (h - width * ASPECT[variant]) / 2,
        width,
        rotation: variant === 'rail' ? 1.5 : -2.5,
        partId: leg?.id ?? null,
        variant,
        fields: { ...EMPTY_FIELDS, ...jokes },
        stamp: variant === 'plane',
        color: null,
      }
      commit(`boarding:add:${pass.id}`, { boardingPasses: [...s.boardingPasses, pass], ...selected(boardingKind(pass.id)) })
      return boardingKind(pass.id)
    },
    duplicateBoardingPass: (id) => {
      const s = get()
      const source = s.boardingPasses.find((p) => p.id === id)
      if (!source) return
      const copy: BoardingPass = { ...structuredClone(source), id: nextId(s.boardingPasses), x: source.x + DUPLICATE_SHIFT, y: source.y + DUPLICATE_SHIFT }
      commit(`boarding:add:${copy.id}`, {
        boardingPasses: [...s.boardingPasses, copy],
        placements: placedBeside(s, boardingKind(id), boardingKind(copy.id)),
        ...selected(boardingKind(copy.id)),
      })
    },
    removeBoardingPass: (id) => commit('boarding:remove', (s) => ({ boardingPasses: s.boardingPasses.filter((p) => p.id !== id), ...dropElement(s, boardingKind(id)) })),
    updateBoardingPass: (id, patch) =>
      commit(`boarding:${id}:${Object.keys(patch).join()}`, (s) => ({ boardingPasses: s.boardingPasses.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
    setLayerOrder: (layerOrder) => commit(`layers:${layerOrder.join(',')}`, { layerOrder }),
    updateMapSticker: (id, patch) => commit(`mapSticker:${id}`, (s) => ({ mapStickers: s.mapStickers.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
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
    addPhotoWaypoint: (trackPos, photoId) => {
      const s = get()
      const node = { ...styledWaypoint(s, makeWaypoint(nextId(s.waypoints), trackPos)), photoId }
      commit('waypoint:addPhoto', {
        waypoints: [...s.waypoints, node],
        selection: { kind: 'waypoint', id: node.id },
        addingWaypoint: false,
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
    spreadWaypointLabels: (layout) =>
      commit('waypoint:spread', (s) => {
        const offsets = layout(s.waypoints)
        return { waypoints: s.waypoints.map((w) => (offsets.has(w.id) ? { ...w, ...offsets.get(w.id) } : w)) }
      }),
    pinPhotoWaypoints: (pins, layout) => {
      if (!pins.length) return
      commit('waypoint:pinPhotos', (s) => {
        const first = nextId(s.waypoints)
        const added = pins.map((pin, i) => ({ ...styledWaypoint(s, makeWaypoint(first + i, pin.trackPos)), text: '', photoId: pin.photoId, pinnedBy: pin.pinnedBy }))
        const waypoints = [...s.waypoints, ...added]
        const offsets = layout?.(waypoints)
        return { waypoints: offsets ? waypoints.map((w) => (offsets.has(w.id) ? { ...w, ...offsets.get(w.id) } : w)) : waypoints }
      })
    },
    setCameraClock: (camera, offset) =>
      commit(`camera:clock:${camera}`, (s) => {
        const { [camera]: _old, ...rest } = s.cameraClocks
        const cameraClocks = Math.round(offset / 60_000) ? { ...rest, [camera]: offset } : rest
        const points = selectTrack(s)?.points ?? null
        // Places put on the route by their photo's time move with the camera's clock; GPS and hand-placed ones stay.
        const waypoints = s.waypoints.map((w) => {
          if (w.pinnedBy !== 'time') return w
          const geo = s.photos.find((p) => p.id === w.photoId)?.geo
          if (cameraKey(geo) !== camera) return w
          const place = matchGeo(points, geo, cameraClocks)
          return place?.source === 'time' && place.index !== w.trackPos ? { ...w, trackPos: place.index } : w
        })
        return { cameraClocks, waypoints: waypoints.some((w, i) => w !== s.waypoints[i]) ? waypoints : s.waypoints }
      }),
    updateWaypoint: (id, patch) =>
      commit(`waypoint:${id}:${Object.keys(patch).join()}`, (s) => {
        // A photo swapped or a dot moved by hand is no longer where the pinning put it.
        const unpin = ('photoId' in patch || 'trackPos' in patch) && !('pinnedBy' in patch)
        return { waypoints: s.waypoints.map((w) => (w.id === id ? { ...w, ...patch, ...(unpin && w.pinnedBy ? { pinnedBy: undefined } : null) } : w)) }
      }),
    moveWaypoint: (id, trackPos) => {
      const s = get()
      const w = s.waypoints.find((wp) => wp.id === id)
      if (!w) return
      const pos = clamp(trackPos, s.range.start, s.range.end)
      if (pos === w.trackPos) return
      const unpinned = w.stopId != null
      // Same key while it moves, so a run of arrow presses is one undo step.
      commit(`waypoint:move:${id}`, {
        waypoints: s.waypoints.map((wp) => (wp.id === id ? { ...wp, trackPos: pos, ...(unpinned ? { stopId: undefined } : null), ...(wp.pinnedBy ? { pinnedBy: undefined } : null) } : wp)),
      })
      if (unpinned) get().showToast(i18n.t('elementsSlice.waypointUnpinned'))
    },
    stepWaypoint: (id, deltaKm) => {
      const s = get()
      const w = s.waypoints.find((wp) => wp.id === id)
      const cum = trackCumKm(selectTrack(s), dayBreaks(selectRouteDays(s)))
      if (!w || !cum) return
      slice.moveWaypoint(id, posAtDistance(cum, Math.floor(s.range.start), Math.ceil(s.range.end), distanceAt(cum, w.trackPos) + deltaKm))
    },
    updatePointStyle: (patch) => commit(`waypoint:style:${Object.keys(patch).join()}`, (s) => ({ pointStyle: { ...s.pointStyle, ...patch } })),
    updatePointLook: (id, patch) =>
      commit(`waypoint:look:${id}:${Object.keys(patch).join()}`, (s) => ({
        waypoints: s.waypoints.map((w) => (w.id === id ? withLook(w, patch, s.pointStyle) : w)),
      })),
    setSharedPointLook: (id) => {
      const s = get()
      const place = s.waypoints.find((w) => w.id === id)
      if (!place) return
      commit('waypoint:look:shared', {
        pointStyle: pointLook(place, s.pointStyle),
        waypoints: s.waypoints.map((w) => withLook(w, { marker: undefined, size: undefined, tilt: undefined }, s.pointStyle)),
      })
    },
    resetPointLook: (id) =>
      commit('waypoint:look:reset', (s) => ({
        waypoints: s.waypoints.map((w) => (w.id === id ? withLook(w, { marker: undefined, size: undefined, tilt: undefined }, s.pointStyle) : w)),
      })),
    scatterPointTilts: () => {
      const s = get()
      const leaning = s.waypoints.filter((w) => s.photos.some((p) => p.id === w.photoId) && canTilt(pointLook(w, s.pointStyle).marker))
      const tilts = scatterTilts(leaning, Math.floor(Math.random() * 2 ** 31))
      if (!tilts.size) return
      commit('waypoint:look:scatter', {
        waypoints: s.waypoints.map((w) => (tilts.has(w.id) ? withLook(w, { tilt: tilts.get(w.id) }, s.pointStyle) : w)),
      })
    },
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

    setProjectFonts: ({ heading, text }) =>
      commit('projectFonts', (s) => ({
        titleStyle: { ...s.titleStyle, ...(heading ? { fontFamily: heading } : null), ...(text ? { textFont: text } : null) },
        texts: s.texts.map((t) => {
          if (t.icon) return t
          const family = textLevel(t) === 'text' ? text : heading
          return family ? { ...t, fontFamily: family } : t
        }),
      })),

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
