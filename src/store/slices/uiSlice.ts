import { canvasElement } from '../../core/canvas/registry'
import { INITIAL_DOCUMENT } from '../document'
import { MODE_LABELS } from '../../utils/modeChange'
import { hidesRouteTab } from '../../utils/panelTabs'
import { showsDaysTab } from '../../features/days/tab'
import { sceneryHidesRoute } from '../selectors'
import i18n from '../../i18n'
import type { SliceContext, UiSlice } from '../types'
import type { PanelTab, Selection } from '../../types'
import { markerPenPref, setMarkerPenPref } from '../../features/session/prefs'

let nextToastId = 1

function settingsTabFor(selection: Selection, openTab: PanelTab): { tab: PanelTab; page?: string } {
  const listedInTexts = selection.kind === 'waypoint' || selection.kind === 'element'
  // A photo's frame has its own view in Zdjęcia, as a text has in Teksty.
  if (selection.kind === 'slot') return { tab: 'media' }
  if (listedInTexts && openTab === 'texts') return { tab: 'texts' }
  if (selection.kind === 'waypoint') return { tab: 'route', page: 'onRoute' }
  if (selection.kind === 'element') {
    const def = canvasElement(selection.element)
    return { tab: def?.tab ?? 'texts', page: def?.subTab }
  }
  return { tab: 'texts' }
}

export function createUiSlice({ set, get, commit }: SliceContext): UiSlice {
  return {
    // A collage starts from its photos, a map project from Mapa (on its first page unless asked otherwise).
    startProject: (mode, page) =>
      set({ mode, leftDaysTab: false, activeTab: mode === 'collage' ? 'media' : 'route', subTabs: page ? { route: page } : {}, centerView: 'map' }),
    // Photos, texts and the look always stay; a collage drops the route, its places and a background made of it (a map, the mountains).
    changeMode: (mode) => {
      const s = get()
      if (!s.mode || s.mode === mode) return
      const dropRoute =
        mode === 'collage'
          ? {
              routeSource: INITIAL_DOCUMENT.routeSource,
              range: INITIAL_DOCUMENT.range,
              progress: INITIAL_DOCUMENT.progress,
              routeTransform: INITIAL_DOCUMENT.routeTransform,
              waypoints: [],
              sections: [],
              collage: s.collage.bgKind === 'map' || s.collage.bgKind === 'scenery' ? { ...s.collage, bgKind: 'gradient' as const } : s.collage,
            }
          : null
      commit('mode', { mode, ...dropRoute })
      set({ activeTab: mode === 'collage' ? 'media' : 'route', centerView: 'map', selection: null, addingWaypoint: false, routeEditable: false })
      get().showToast(i18n.t('uiSlice.modeChanged', { mode: i18n.t(MODE_LABELS[mode]) }), 'undo')
    },
    activeTab: 'media',
    openDay: null,
    daysField: null,
    tabBeforeDays: 'media',
    followedTab: null,
    leftDaysTab: false,
    subTabs: {},
    previewBackdrop: 'checkerboard',
    sheetMap: 'dim',
    editorPlacement: 'auto',
    selection: null,
    markerMode: null,
    pen: markerPenPref(),
    markerStroke: null,
    // Draws on the slide in view; the pen bar and the panel take over until Esc or Gotowe.
    startMarker: (slide) => {
      get().keepPreview()
      set((s) => ({
        markerMode: { slide: slide ?? Math.min(s.activeSlide, s.slides.length - 1) },
        activeSlide: slide ?? s.activeSlide,
        selection: null,
        markerStroke: null,
        addingWaypoint: false,
        routeEditable: false,
        activeTab: 'texts',
      }))
    },
    endMarker: () => set({ markerMode: null }),
    setMarkerModeFont: (font) => set((s) => (s.markerMode ? { markerMode: { ...s.markerMode, font } } : {})),
    setPen: (patch) =>
      set((s) => {
        const pen = { ...s.pen, ...patch }
        setMarkerPenPref(pen)
        return { pen }
      }),
    selectMarkerStroke: (drawing, stroke) => {
      get().select({ kind: 'element', element: `marker:${drawing}` })
      set({ markerStroke: stroke == null ? null : { drawing, stroke } })
    },
    addingWaypoint: false,
    routeEditable: false,
    showSafeZones: true,
    wholeCarousel: false,
    previewLayoutKey: null,
    activeSlide: 0,
    photoRequest: null,
    toast: null,
    fontsVersion: 0,
    exporting: false,
    centerView: 'map',

    // A page with its own workspace (Mapa → Przystanki → the map) opens on it; the frame is one click away.
    // Leaving the templates, or reaching for the frame, keeps a previewed template.
    setActiveTab: (tab) => {
      get().keepPreview()
      // The route's settings belong to the first slide, so asking for them goes there.
      set((s) => {
        const toRoute = tab === 'route' && hidesRouteTab(s)
        return { activeTab: tab, followedTab: null, centerView: 'map', markerMode: null, ...(toRoute ? { activeSlide: 0 } : showsDaysTab(s) && { leftDaysTab: tab !== 'days' }) }
      })
    },
    // Going back from a day leads to the list it belongs to.
    setOpenDay: (key) => set((s) => ({ openDay: key, subTabs: { ...s.subTabs, days: 'list' } })),
    // The slide first: changing it closes the open day.
    showDay: (slide, key) => {
      get().keepPreview()
      set({ activeSlide: slide, selection: null, markerStroke: null })
      get().setOpenDay(key)
      set({ activeTab: 'days', leftDaysTab: false, daysField: null })
    },
    showDaysField: (slide, field) => {
      if (!field) return set({ daysField: null })
      get().keepPreview()
      set({ activeSlide: slide, selection: null, markerStroke: null })
      set((s) => ({ activeTab: 'days', leftDaysTab: false, openDay: null, daysField: field, subTabs: { ...s.subTabs, days: 'look' } }))
    },
    setCenterView: (view) => set({ centerView: view }),
    setSubTab: (tab, page) => {
      get().keepPreview()
      set((s) => ({ subTabs: { ...s.subTabs, [tab]: page }, centerView: 'map' }))
    },
    setPreviewBackdrop: (value) => set({ previewBackdrop: value }),
    setSheetMap: (mode) => set({ sheetMap: mode }),
    setEditorPlacement: (editorPlacement) => set({ editorPlacement }),
    select: (selection) => {
      get().keepPreview()
      set((s) => {
        if (!selection) return { selection: null, markerStroke: null }
        const { tab, page } = settingsTabFor(selection, s.activeTab)
        return {
          selection,
          markerMode: null,
          markerStroke: null,
          addingWaypoint: false,
          activeTab: tab,
          ...(page ? { subTabs: { ...s.subTabs, [tab]: page } } : null),
          // A place belongs to the route on the first slide; an element stays on the slide it stands on.
          ...(selection.kind === 'slot' ? { activeSlide: selection.slide } : selection.kind === 'waypoint' && hidesRouteTab(s) ? { activeSlide: 0 } : null),
        }
      })
    },
    setAddingWaypoint: (value) => {
      // A place is put on the route line by a click, so the line has to be on the card to take one.
      if (value && sceneryHidesRoute(get())) get().updateBackground({ scenery: { showRoute: true } })
      set({ addingWaypoint: value, ...(value ? { selection: null, routeEditable: false } : {}) })
    },
    setRouteEditable: (value) => set({ routeEditable: value, ...(value ? { addingWaypoint: false } : {}) }),
    setShowSafeZones: (value) => set({ showSafeZones: value }),
    setWholeCarousel: (value) => set({ wholeCarousel: value }),
    setPreviewLayout: (key) => set({ previewLayoutKey: key }),
    setActiveSlide: (index) => set({ activeSlide: index }),
    requestPhoto: (target) => set({ photoRequest: target }),
    showToast: (message, action, error) => set({ toast: { id: nextToastId++, message, action, error } }),
    setExporting: (value) => set({ exporting: value }),
    dismissToast: () => set({ toast: null }),
    bumpFontsVersion: () => set((s) => ({ fontsVersion: s.fontsVersion + 1 })),
  }
}
