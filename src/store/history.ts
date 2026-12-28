import { canvasElement } from '../core/canvas/registry'
import { withoutStaleEdits } from '../core/model/dayEdits'
import i18n, { type TKey } from '../i18n'
import { pickDocument } from './document'
import type { AppState, Commit, DocumentState, GetState, HistorySlice, SetState } from './types'

const COALESCE_MS = 800
const HISTORY_LIMIT = 100

// What the undo toast calls a step: the whole commit key if listed, else its first two segments, else its first.
const STEP_LABELS: Record<string, TKey> = {
  'text:add': 'history.textAdd',
  layers: 'history.layers',
  'text:delete': 'history.textDelete',
  'arrow:add': 'history.arrowAdd',
  'arrow:remove': 'history.arrowRemove',
  arrow: 'history.arrow',
  'marker:stroke': 'history.markerStroke',
  'marker:add': 'history.markerStroke',
  'marker:remove': 'history.markerRemove',
  'marker:font': 'history.markerFont',
  marker: 'history.marker',
  'chat:add': 'history.chatAdd',
  'chat:remove': 'history.chatRemove',
  chat: 'history.chat',
  'caption:add': 'history.textAdd',
  'text:duplicate': 'history.textDuplicate',
  slideOverride: 'history.slideOverride',
  slideBg: 'history.slideBg',
  slideFrame: 'history.slideFrame',
  slideSpacing: 'history.slideSpacing',
  'waypoint:add': 'history.waypointAdd',
  'waypoint:delete': 'history.waypointDelete',
  'waypoint:captions': 'history.waypointCaptions',
  'waypoint:towns': 'history.waypointTowns',
  'waypoint:move': 'history.waypointMove',
  'waypoint:look': 'history.waypointLook',
  'waypoint:look:shared': 'history.waypointLookShared',
  'waypoint:look:reset': 'history.waypointLookReset',
  'waypoint:look:scatter': 'history.waypointLookScatter',
  'waypoint:addPhoto': 'history.waypointAddPhoto',
  'waypoint:spread': 'history.waypointSpread',
  'waypoint:pinPhotos': 'history.waypointPinPhotos',
  'camera:clock': 'history.cameraClock',
  'dataColor:palette': 'history.dataColorPalette',
  'route:load': 'history.routeLoad',
  mode: 'history.mode',
  'route:append': 'history.routeAppend',
  'route:remove': 'history.routeRemove',
  'slide:add': 'history.slideAdd',
  'slide:remove': 'history.slideRemove',
  'slide:dup': 'history.slideDup',
  'slide:move': 'history.slideMove',
  'slide:skip': 'history.slideSkip',
  'slide:days': 'history.days',
  'slide:mood': 'history.mood',
  'slide:rest': 'history.slideAdd',
  'slide:projectColors': 'history.slideProjectColors',
  'slide:apply': 'history.slideApply',
  'slide:apply:bg': 'history.slideApplyBg',
  slide: 'history.slide',
  'photos:slides': 'history.photosSlides',
  'slide:story': 'history.story',
  text: 'history.text',
  waypoint: 'history.waypoint',
  nudge: 'history.nudge',
  element: 'history.element',
  route: 'history.route',
  routeStyle: 'history.routeStyle',
  preset: 'history.routeStyle',
  dataColor: 'history.dataColor',
  range: 'history.range',
  progress: 'history.progress',
  kmInterval: 'history.kmInterval',
  profile: 'history.profile',
  stats: 'history.stats',
  statsStyle: 'history.statsStyle',
  statsContent: 'history.stats',
  statVisible: 'history.stats',
  statOverride: 'history.stats',
  statOrder: 'history.statOrder',
  photos: 'history.photos',
  slot: 'history.slot',
  layout: 'history.layout',
  torn: 'history.torn',
  collage: 'history.collage',
  frame: 'history.frame',
  dim: 'history.dim',
  format: 'history.format',
  carousel: 'history.carousel',
  animation: 'history.animation',
  globalFont: 'history.globalFont',
  projectFonts: 'history.projectFonts',
  template: 'history.template',
  photoTheme: 'history.photoTheme',
  iconFinish: 'history.iconFinish',
  sticker: 'history.sticker',
  photoLook: 'history.photoLook',
  stamp: 'history.stamp',
  mapSticker: 'history.mapSticker',
  'terrainModel:add': 'history.terrainModelAdd',
  'terrainModel:remove': 'history.terrainModelRemove',
  terrainModel: 'history.terrainModel',
  wrapper: 'history.wrapper',
  travel: 'history.travel',
  camera: 'history.camera',
  map: 'history.map',
}

function stepLabel(key: string): TKey {
  const parts = key.split(':')
  return STEP_LABELS[key] ?? STEP_LABELS[parts.slice(0, 2).join(':')] ?? STEP_LABELS[parts[0]] ?? 'history.change'
}

// Undo/redo restores a snapshot, so a selection may point at something gone.
function validSelection(s: AppState, doc: DocumentState): Partial<AppState> {
  const sel = s.selection
  // A stroke picked within a drawing may be gone too (a copy undone).
  const stroke = s.markerStroke
  const strokeGone = stroke != null && !doc.markers.some((d) => d.id === stroke.drawing && d.strokes.some((st) => st.id === stroke.stroke))
  const strokePatch = strokeGone ? { markerStroke: null } : {}
  if (!sel) return strokePatch
  if (sel.kind === 'element') return canvasElement(sel.element)?.exists?.(doc, sel.element) === false ? { selection: null, markerStroke: null } : strokePatch
  if (sel.kind === 'slot') return doc.slides[sel.slide] ? {} : { selection: null }
  const list = sel.kind === 'text' ? doc.texts : doc.waypoints
  return list.some((item) => item.id === sel.id) ? {} : { selection: null }
}

// `settle`: what else has to change with a step, so that one undo takes both back.
export function createHistory(set: SetState, get: GetState, settle: (s: AppState, patch: Partial<AppState>) => Partial<AppState> = (_, patch) => patch) {
  let lastKey: string | null = null
  let lastAt = 0
  // A live preview (a font under the pointer): changes reach the canvas but not the history
  // until the user keeps them, as one step from the document the draft started on.
  let draft: { base: DocumentState; key: string | null } | null = null

  // Rapid repeats of the same action (slider drag, typing, arrow nudges)
  // collapse into one undo step; a different action always starts a new one.
  // A step taken while a template is previewed keeps the template first, so neither is lost.
  const commit: Commit = (key, update) => {
    get().keepPreview()
    const s = get()
    if (draft) {
      draft.key = key
      const patch = settle(s, withoutStaleEdits(s, typeof update === 'function' ? update(s) : update))
      const next = { ...s, ...patch }
      set({ ...patch, ...validSelection(next, next) })
      return
    }
    const now = Date.now()
    const newStep = key !== lastKey || now - lastAt > COALESCE_MS
    lastKey = key
    lastAt = now
    const patch = settle(s, withoutStaleEdits(s, typeof update === 'function' ? update(s) : update))
    const next = { ...s, ...patch }
    set({
      ...(newStep ? { past: [...s.past, { doc: pickDocument(s), label: stepLabel(key) }].slice(-HISTORY_LIMIT), future: [] } : null),
      ...patch,
      ...validSelection(next, next),
    })
  }

  const breakCoalescing = () => {
    lastKey = null
  }

  const endDraft = (keep: boolean) => {
    if (!draft) return
    const { base, key } = draft
    draft = null
    breakCoalescing()
    const s = get()
    const doc = pickDocument(s)
    const changed = (Object.keys(base) as (keyof DocumentState)[]).some((k) => base[k] !== doc[k])
    if (!changed) return
    if (keep) set({ past: [...s.past, { doc: base, label: stepLabel(key ?? '') }].slice(-HISTORY_LIMIT), future: [] })
    else set({ ...base, ...validSelection(s, base) })
  }

  const resetHistory = () => {
    draft = null
    breakCoalescing()
    set({ past: [], future: [] })
  }

  const slice: HistorySlice = {
    past: [],
    future: [],
    startDraft: () => {
      if (draft) return
      get().keepPreview()
      breakCoalescing()
      draft = { base: pickDocument(get()), key: null }
    },
    endDraft,
    undo: () => {
      endDraft(true)
      get().endPreview()
      const s = get()
      const prev = s.past[s.past.length - 1]
      if (!prev) return
      breakCoalescing()
      set({
        ...prev.doc,
        ...validSelection(s, prev.doc),
        past: s.past.slice(0, -1),
        future: [{ doc: pickDocument(s), label: prev.label }, ...s.future].slice(0, HISTORY_LIMIT),
      })
      get().showToast(i18n.t('history.undone', { step: i18n.t(prev.label) }), 'redo')
    },
    redo: () => {
      endDraft(true)
      get().endPreview()
      const s = get()
      const next = s.future[0]
      if (!next) return
      breakCoalescing()
      set({
        ...next.doc,
        ...validSelection(s, next.doc),
        past: [...s.past, { doc: pickDocument(s), label: next.label }].slice(-HISTORY_LIMIT),
        future: s.future.slice(1),
      })
      get().showToast(i18n.t('history.redone', { step: i18n.t(next.label) }), 'undo')
    },
  }

  return { commit, resetHistory, slice }
}
