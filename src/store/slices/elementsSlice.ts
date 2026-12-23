import { FORMATS } from '../../core/formats/registry'
import { canvasElement } from '../../core/canvas/registry'
import i18n from '../../i18n'
import { makeText, makeWaypoint, nextId } from '../defaults'
import { EDGE, settledX } from '../../core/model/place'
import { slideInView } from '../elements'
import { TEXT_KINDS } from '../textKinds'
import { textLevel } from '../../utils/fontPairs'
import { styledText, styledWaypoint } from '../newElementLook'
import { canTilt, pointLook, scatterTilts, withLook } from '../../utils/pointLook'
import { dayBreaks, selectRouteDays, selectTrack, trackCumKm } from '../derived'
import { routeCaptions } from '../../utils/routeCaptions'
import { distanceAt, posAtDistance } from '../../utils/geometry'
import { clamp } from '../../utils/math'
import { matchGeo } from '../../utils/series'
import { cameraKey } from '../../utils/photoClock'

// Large, as on the board, the distance larger still; each stands off its point to its own side.
const END_CAPTIONS = [
  { dx: 30, dy: 40, fontSize: 40 },
  { dx: 40, dy: -60, fontSize: 40 },
]
const DISTANCE_CAPTION = { dx: -200, dy: -40, fontSize: 52 }
import type { ElementsSlice, SliceContext } from '../types'
import type { TextNode, TextPlace } from '../../types'

// Derived from the list rather than a module counter, so ids stay unique after undo.
export function createElementsSlice({ get, commit }: SliceContext): ElementsSlice {
  const slice: ElementsSlice = {
    addText: (kind = 'text') => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const base = makeText(nextId(s.texts), slideInView(s).id, w, h)
      const node = styledText(s, { ...base, ...TEXT_KINDS[kind](s.statsStyle.color, base) })
      commit('text:add', {
        texts: [...s.texts, node],
        selection: { kind: 'text', id: node.id },
        activeTab: 'texts',
      })
      return node.id
    },
    setIconFinish: (iconFinish) => commit('iconFinish', { iconFinish }),
    setLayerOrder: (layerOrder) => commit(`layers:${layerOrder.join(',')}`, { layerOrder }),
    setStamp: (stamp) => commit('stamp', { stamp, ...(stamp ? null : { selection: null }) }),
    setStampTime: (stampTime) => commit('stamp', { stampTime }),
    updatePhotoLook: (patch) => commit('photoLook', (s) => ({ photoLook: { ...s.photoLook, ...patch } })),
    updateSticker: (patch) => commit('sticker', (s) => (s.sticker ? { sticker: { ...s.sticker, ...patch } } : {})),
    updateText: (id, patch) =>
      commit(`text:${id}:${Object.keys(patch).join()}`, (s) => ({
        texts: s.texts.map((t) => (t.id === id ? settledX({ ...t, ...patch }, s.slides, FORMATS[s.aspectKey].w) : t)),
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
      const last = original.slide === s.slides[s.slides.length - 1].id
      const copy: TextNode = {
        ...structuredClone(original),
        id: newId,
        x: clamp(original.x + 24, 0, last ? w - EDGE : Infinity),
        y: Math.max(0, Math.min(original.y + 24, h - 20)),
        // A title's copy is a plain text.
        role: original.role === 'title' ? undefined : original.role,
      }
      // Where the original was placed by hand in another format, its copy goes beside it there too.
      const beside = (texts: Record<number, TextPlace>) =>
        texts[id] ? { ...texts, [newId]: { ...texts[id], x: texts[id].x + 24, y: texts[id].y + 24 } } : texts
      commit('text:duplicate', {
        texts: [...s.texts, settledX(copy, s.slides, w)],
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

    setPlacement: (kind, place) => commit(`element:move:${kind}`, (s) => ({ placements: { ...s.placements, [kind]: settledX(place, s.slides, FORMATS[s.aspectKey].w) } })),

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
          texts: s.texts.map((t) => (t.id === sel.id ? settledX({ ...t, x: t.x + dx, y: t.y + dy }, s.slides, FORMATS[s.aspectKey].w) : t)),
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
