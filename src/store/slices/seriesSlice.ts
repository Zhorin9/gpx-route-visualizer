import { FORMATS } from '../../core/formats/registry'
import i18n from '../../i18n'
import { LIMIT_MESSAGE, MAX_EXPORT_SLIDES, applyToPhotoSlides, daysOf, exportedSlides, insertIndex, isExported, isPhotoSlide, moved, newSlide, nextTrip, roomForSlide, seriesRoute, slideKind, slidePlace, tripSlides } from '../../utils/series'
import { dayBreaks, recordedDays, selectRouteDays, selectRouteParts, selectTrack, trackDays } from '../derived'
import { planStory, storyTemplate } from '../../utils/storyTemplates'
import { newSlideScenery } from '../../core/model/scenery'
import { terrainScene } from '../../core/model/terrainModel'
import { newSlideId } from '../../core/model/place'
import { DEFAULT_SLOT_CROP } from '../defaults'
import { elementsOf } from '../elements'
import { readPhotoFiles, takePhotoIds } from './mediaSlice'
import type { AppState, SeriesSlice, SliceContext } from '../types'
import type { Slide } from '../../types'

const withSlides = (s: AppState, slides: Slide[], active: number): Partial<AppState> => ({
  slides,
  activeSlide: active,
  selection: s.selection?.kind === 'slot' ? null : s.selection,
})

const inserted = (s: AppState, at: number, ...made: Slide[]) => withSlides(s, [...s.slides.slice(0, at), ...made, ...s.slides.slice(at)], at)

export function createSeriesSlice({ set, get, commit }: SliceContext): SeriesSlice {
  // A series needs a carousel of its own slides: a format without one switches to the feed's 4:5,
  // and a panorama ribbon becomes separate slides.
  function prepareSeries(): boolean {
    const s = get()
    if (!roomForSlide(s.slides)) {
      s.showToast(i18n.t(LIMIT_MESSAGE), undefined, true)
      return false
    }
    if (!FORMATS[s.aspectKey].carousel) {
      s.setAspectKey('4:5')
      s.showToast(i18n.t('seriesSlice.seriesFormat'))
    }
    if (get().carouselKind !== 'slides') set({ carouselKind: 'slides' })
    return true
  }

  return {
    photoImport: null,

    addSeriesSlide: (kind) => {
      if (!prepareSeries()) return
      commit('slide:add', (s) => {
        const at = insertIndex(s.slides, Math.min(s.activeSlide, s.slides.length - 1), kind === 'collage' ? 'photos' : kind === 'scenery' || kind === 'mood' || kind === 'terrain' ? 'profile' : kind)
        // Without a route a summary starts as one number typed in.
        const slide: Slide =
          kind === 'scenery'
            ? { ...newSlide('profile'), profileStyle: 'scenery' as const, scenery: newSlideScenery(s.collage) }
            : kind === 'terrain'
              ? { ...newSlide('profile'), profileStyle: 'terrain' as const, terrain: { settings: terrainScene(s.collage.terrain).settings } }
              : kind === 'mood'
                ? { ...newSlide('profile'), profileStyle: 'mood' as const }
                : kind === 'summary' && !selectTrack(s)
                  ? { ...newSlide(kind), summaryStyle: 'hero' as const }
                  : newSlide(kind)
        return inserted(s, at, slide)
      })
    },

    // The copy lands right after the slide; the first slide's copy is a plain photo slide.
    duplicateSlide: (index) => {
      const source = get().slides[index]
      if (!source || !prepareSeries()) return
      commit('slide:dup', (s) => {
        const copy: Slide =
          index === 0
            ? { id: newSlideId(), layoutKey: source.layoutKey, slots: source.slots, kind: 'photos', ...(isPhotoSlide(source) && source.collageOverride && { collageOverride: source.collageOverride }), ...(isPhotoSlide(source) && source.torn && { torn: source.torn }) }
            : { ...source, id: newSlideId(), skipped: false, ...(daysOf(source)?.trip && { days: { ...daysOf(source), trip: undefined } }) }
        return inserted(s, index + 1, copy)
      })
    },

    // The first slide is the editor's frame and can't go.
    removeSlide: (index) => {
      const count = get().slides.length
      if (index < 1 || index >= count) return
      commit('slide:remove', (s) => {
        const slides = s.slides.filter((_, i) => i !== index)
        return { ...withSlides(s, slides, Math.min(index, count - 2)), ...elementsOf(s, slides) }
      })
    },

    moveSlide: (from, to) => {
      const { slides } = get()
      const order = moved(slides, from, to)
      if (order) commit('slide:move', (s) => withSlides(s, order, order.indexOf(slides[from])))
    },

    // Bringing a skipped slide back counts against the limit like a new one.
    toggleSkipSlide: (index) => {
      const s = get()
      const slide = s.slides[index]
      if (!slide || index === 0) return
      if (!isExported(slide) && !roomForSlide(s.slides)) {
        s.showToast(i18n.t(LIMIT_MESSAGE), undefined, true)
        return
      }
      commit('slide:skip', (st) => ({ slides: st.slides.map((sl, i) => (i === index ? { ...sl, skipped: !sl.skipped } : sl)) }))
    },

    updateSlide: (index, patch) =>
      commit(`slide:${Object.keys(patch).join()}`, (s) => ({ slides: s.slides.map((sl, i) => (i === index ? ({ ...sl, ...patch } as Slide) : sl)) })),

    updateMood: (index, step, change) =>
      commit(`slide:mood:${step}`, (s) => ({ slides: s.slides.map((sl, i) => (i === index && sl.kind === 'profile' ? { ...sl, mood: change(sl.mood ?? {}) } : sl)) })),

    updateDays: (index, step, change) =>
      commit(`slide:days:${step}`, (s) => {
        const source = s.slides[index]
        if (source.kind !== 'summary') return {}
        const patch = change(source)
        const chain = new Set(tripSlides(s.slides, index))
        return { slides: s.slides.map((sl, i) => (chain.has(i) ? { ...sl, ...patch, ...('days' in patch && { days: { ...patch.days, page: daysOf(sl)?.page, trip: daysOf(sl)?.trip } }) } : sl)) }
      }),

    addRestOfDays: (index, pages) => {
      const have = new Set(tripSlides(get().slides, index).map((i) => daysOf(get().slides[i])?.page ?? 0))
      const missing = Array.from({ length: pages }, (_, p) => p).filter((p) => !have.has(p))
      const room = missing.slice(0, MAX_EXPORT_SLIDES - exportedSlides(get().slides).length)
      if (!missing.length || !prepareSeries()) return
      commit('slide:rest', (s) => {
        const at = Math.max(...tripSlides(s.slides, index)) + 1
        const source = s.slides[index]
        if (source.kind !== 'summary') return {}
        const trip = source.days?.trip ?? nextTrip([...s.slides, ...s.parkedSlides])
        const slides = s.slides.map((sl, i) => (i === index ? { ...source, days: { ...source.days, trip } } : sl))
        const made = room.map((page): Slide => ({ ...source, id: newSlideId(), skipped: false, blank: undefined, slots: {}, days: { ...source.days, page, trip } }))
        return inserted({ ...s, slides }, at, ...made)
      })
    },

    applyBackgroundToKind: (from) =>
      commit('slide:apply:bg', (s) => {
        const source = s.slides[from]
        return { slides: s.slides.map((sl, i) => (i > 0 && slideKind(sl) === slideKind(source) ? { ...sl, background: source.background } : sl)) }
      }),

    applyToPhotoSlides: (from, choice) => commit('slide:apply', (s) => ({ slides: applyToPhotoSlides(s.slides, from, choice) })),

    // Each photo becomes a slide; the dialog says how many matched the route before they are made.
    importPhotoSlides: async (files) => {
      const { loaded, failed } = await readPhotoFiles(files)
      set({ photoError: failed ? i18n.t('mediaSlice.somePhotosFailed') : '' })
      if (loaded.length) set({ photoImport: loaded })
    },

    confirmPhotoSlides: (byRoute) => {
      const loaded = get().photoImport
      set({ photoImport: null })
      if (!loaded || !prepareSeries()) return
      const room = MAX_EXPORT_SLIDES - exportedSlides(get().slides).length
      commit('photos:slides', (s) => {
        const first = takePhotoIds(s.photos, loaded.length)
        const photos = loaded.map((item, i) => ({ id: first + i, ...(byRoute ? item : { ...item, geo: undefined }) }))
        const points = selectTrack(s)?.points ?? null
        const byId = new Map(photos.map((p) => [p.id, p]))
        let made: Slide[] = photos.map((p) => ({ ...newSlide('photos'), slots: { 0: { photoId: p.id, ...DEFAULT_SLOT_CROP } } }))
        // Along the route by default: the place's kilometre, photos without one keep their order at the end.
        if (byRoute) {
          const at = (slide: Slide) => slidePlace(slide, byId, points, s.cameraClocks)?.index ?? Infinity
          made = made.map((slide, i) => ({ slide, i, at: at(slide) })).sort((a, b) => a.at - b.at || a.i - b.i).map((x) => x.slide)
        }
        // Past the limit the slides are made skipped, so nothing is lost.
        made = made.map((slide, i) => (i < room ? slide : { ...slide, skipped: true }))
        const at = insertIndex(s.slides, s.slides.length - 1, 'photos')
        return { photos: [...s.photos, ...photos], ...inserted(s, at, ...made) }
      })
      if (loaded.length > room) get().showToast(i18n.t('seriesSlice.skipped', { n: loaded.length - room, limit: i18n.t(LIMIT_MESSAGE).toLowerCase() }))
    },

    cancelPhotoSlides: () => set({ photoImport: null }),

    // The frame stays (a collage frame without photos gets the opening ones); texts on the replaced slides go with them.
    applyStoryTemplate: (id) => {
      const s = get()
      if (!FORMATS[s.aspectKey].carousel) {
        s.setAspectKey('4:5')
        s.showToast(i18n.t('seriesSlice.seriesFormat'))
      }
      const { w, h } = FORMATS[get().aspectKey]
      let unused = 0
      commit('slide:story', (st) => {
        const breaks = dayBreaks(selectRouteDays(st))
        const plan = planStory(storyTemplate(id), {
          photos: st.photos,
          frame: st.slides[0],
          mode: st.mode,
          route: seriesRoute(selectTrack(st)?.points ?? null, breaks),
          dayBreaks: breaks,
          dayCount: recordedDays(selectRouteParts(st), trackDays(selectTrack(st))).length,
          clocks: st.cameraClocks,
          w,
          h,
        })
        unused = plan.unused
        const slides = [plan.frame, ...plan.slides]
        return { carouselKind: 'slides', ...withSlides(st, slides, plan.slides.length ? 1 : 0), ...elementsOf(st, slides) }
      })
      return unused
    },
  }
}
