import { FORMATS } from '../../core/formats/registry'
import i18n from '../../i18n'
import { LIMIT_MESSAGE, MAX_EXPORT_SLIDES, applyToPhotoSlides, exportedSlides, followSlides, insertIndex, isExported, moveOrder, newSlide, roomForSlide, seriesRoute, slideKind, slidePlace } from '../../utils/series'
import { dayBreaks, recordedDays, selectRouteDays, selectRouteParts, selectTrack, trackDays } from '../derived'
import { planStory, storyTemplate } from '../../utils/storyTemplates'
import { newSlideScenery } from '../../features/scenery/slide'
import { asTexts } from '../../features/annotation-arrow/placement'
import { chatsAsTexts } from '../../features/chat-sticker/placement'
import { markersAsTexts } from '../../features/marker/placement'
import { nextTrip, tripSlides } from '../../features/days/tab'
import { DEFAULT_SLOT_CROP } from '../defaults'
import { readPhotoFiles, takePhotoIds } from './mediaSlice'
import type { AppState, SeriesSlice, SliceContext } from '../types'
import type { Slide } from '../../types'

// A new order of the slides, each position naming the slide that was there (-1 for a new one):
// texts, arrows, drawings and conversation stickers follow their slide, and the selected slide stays selected.
function reorder(s: AppState, slides: Slide[], order: number[], active: number): Partial<AppState> {
  return {
    slides,
    texts: followSlides(s.texts, order, FORMATS[s.aspectKey].w, s.slides.length),
    arrows: asTexts(s.arrows, (items) => followSlides(items, order, FORMATS[s.aspectKey].w, s.slides.length)),
    markers: markersAsTexts(s.markers, (items) => followSlides(items, order, FORMATS[s.aspectKey].w, s.slides.length)),
    ...chatsAsTexts(s, (items) => followSlides(items, order, FORMATS[s.aspectKey].w, s.slides.length)),
    activeSlide: active,
    selection: s.selection?.kind === 'slot' ? null : s.selection,
  }
}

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
        const at = insertIndex(s.slides, Math.min(s.activeSlide, s.slides.length - 1), kind === 'collage' ? 'photos' : kind === 'scenery' ? 'profile' : kind)
        const order = s.slides.map((_, i) => i)
        order.splice(at, 0, -1)
        // Without a route a summary starts as one number typed in.
        const slide: Slide =
          kind === 'scenery'
            ? { ...newSlide('profile'), profileStyle: 'scenery', scenery: newSlideScenery(s.collage) }
            : kind === 'summary' && !selectTrack(s)
              ? { ...newSlide(kind), summaryStyle: 'hero' }
              : newSlide(kind)
        return reorder(s, [...s.slides.slice(0, at), slide, ...s.slides.slice(at)], order, at)
      })
    },

    // The copy lands right after the slide; the first slide's copy is a plain photo slide.
    duplicateSlide: (index) => {
      const source = get().slides[index]
      if (!source || !prepareSeries()) return
      commit('slide:dup', (s) => {
        const copy: Slide =
          index === 0
            ? { layoutKey: source.layoutKey, slots: source.slots, kind: 'photos', ...(source.collageOverride && { collageOverride: source.collageOverride }) }
            : { ...source, skipped: false, ...(source.days?.trip && { days: { ...source.days, trip: undefined } }) }
        const order = s.slides.map((_, i) => i)
        order.splice(index + 1, 0, -1)
        return reorder(s, [...s.slides.slice(0, index + 1), copy, ...s.slides.slice(index + 1)], order, index + 1)
      })
    },

    // The first slide is the editor's frame and can't go.
    removeSlide: (index) => {
      const count = get().slides.length
      if (index < 1 || index >= count) return
      commit('slide:remove', (s) => {
        const order = s.slides.map((_, i) => i).filter((i) => i !== index)
        return reorder(s, s.slides.filter((_, i) => i !== index), order, Math.min(index, count - 2))
      })
    },

    moveSlide: (from, to) => {
      const order = moveOrder(get().slides.length, from, to)
      if (!order) return
      commit('slide:move', (s) =>
        reorder(
          s,
          order.map((i) => s.slides[i]),
          order,
          order.indexOf(from),
        ),
      )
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
      commit(`slide:${Object.keys(patch).join()}`, (s) => ({ slides: s.slides.map((sl, i) => (i === index ? { ...sl, ...patch } : sl)) })),

    updateDays: (index, step, change) =>
      commit(`slide:days:${step}`, (s) => {
        const source = s.slides[index]
        const patch = change(source)
        const chain = new Set(tripSlides(s.slides, index))
        return { slides: s.slides.map((sl, i) => (chain.has(i) ? { ...sl, ...patch, ...('days' in patch && { days: { ...patch.days, page: sl.days?.page, trip: sl.days?.trip } }) } : sl)) }
      }),

    addRestOfDays: (index, pages) => {
      const have = new Set(tripSlides(get().slides, index).map((i) => get().slides[i].days?.page ?? 0))
      const missing = Array.from({ length: pages }, (_, p) => p).filter((p) => !have.has(p))
      const room = missing.slice(0, MAX_EXPORT_SLIDES - exportedSlides(get().slides).length)
      if (!missing.length || !prepareSeries()) return
      commit('slide:rest', (s) => {
        const at = Math.max(...tripSlides(s.slides, index)) + 1
        const source = s.slides[index]
        const trip = source.days?.trip ?? nextTrip([...s.slides, ...s.parkedSlides])
        const slides = s.slides.map((sl, i) => (i === index ? { ...sl, days: { ...sl.days, trip } } : sl))
        const made = room.map((page): Slide => ({ ...source, skipped: false, blank: undefined, slots: {}, days: { ...source.days, page, trip } }))
        const order = s.slides.map((_, i) => i)
        order.splice(at, 0, ...made.map(() => -1))
        return reorder(s, [...slides.slice(0, at), ...made, ...slides.slice(at)], order, at)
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
        const order = s.slides.map((_, i) => i)
        order.splice(at, 0, ...made.map(() => -1))
        return { photos: [...s.photos, ...photos], ...reorder(s, [...s.slides.slice(0, at), ...made, ...s.slides.slice(at)], order, at) }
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
        const order = [0, ...plan.slides.map(() => -1)]
        return { carouselKind: 'slides', ...reorder(st, [plan.frame, ...plan.slides], order, plan.slides.length ? 1 : 0) }
      })
      return unused
    },
  }
}
