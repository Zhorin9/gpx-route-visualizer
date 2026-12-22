import i18n from '../../i18n'
import { LIMIT_MESSAGE, MAX_EXPORT_SLIDES, isDaysSlide, isExported } from '../../utils/series'
import { isBlank } from './model'
import { selectTripSource } from './source'
import type { AppState } from '../../store/types'
import type { Slide } from '../../types'

type TabState = Pick<AppState, 'slides' | 'activeSlide' | 'carouselKind'>

export const showsDaysTab = ({ slides, activeSlide, carouselKind }: TabState): boolean => {
  const slide = slides[Math.min(activeSlide, slides.length - 1)]
  return carouselKind === 'slides' && activeSlide > 0 && !!slide && isDaysSlide(slide)
}

// The slides one trip takes, wherever they stand in the series.
export function tripSlides(slides: Slide[], index: number): number[] {
  const trip = slides[index]?.days?.trip
  if (trip == null || !isDaysSlide(slides[index])) return [index]
  return slides.flatMap((s, i) => (isDaysSlide(s) && s.days?.trip === trip ? [i] : []))
}

export const nextTrip = (slides: Slide[]) => 1 + Math.max(0, ...slides.map((s) => s.days?.trip ?? 0))

interface Store {
  setState: (patch: Partial<AppState>) => void
  subscribe: (listener: (s: AppState, before: AppState) => void) => unknown
}

// Slides change in many ways (a click, undo, removing one), so the tab follows the result and not each action.
export function watchDaysTab(store: Store) {
  store.subscribe((s, before) => {
    if (s.slides === before.slides && s.activeSlide === before.activeSlide && s.carouselKind === before.carouselKind) return
    const moved = s.activeSlide !== before.activeSlide
    const shown = showsDaysTab(s)
    if (s.openDay && (moved || !shown)) store.setState({ openDay: null })
    if (shown === showsDaysTab(before)) return
    // Picking the style in Zdjęcia leaves the user there, next to the other styles.
    if (shown) store.setState({ tabBeforeDays: s.activeTab, ...(moved && !s.leftDaysTab && { activeTab: 'days', followedTab: { tab: 'days' } }) })
    else if (s.activeTab === 'days') store.setState({ activeTab: s.tabBeforeDays, followedTab: { tab: s.tabBeforeDays } })
  })
}

const TRIP_FIELDS = ['slides', 'parkedSlides', 'routeSource', 'trackCache', 'waypoints', 'photos', 'cameraClocks'] as const

// The days can shrink from anywhere (a file removed, a day hidden), and a further page left with none stays out of the export until they are back.
export function watchBlankPages(store: Store) {
  store.subscribe((s, before) => {
    if (TRIP_FIELDS.every((k) => s[k] === before[k])) return
    if (![...s.slides, ...s.parkedSlides].some((sl) => sl.days?.page || sl.blank)) return
    const source = selectTripSource(s)
    const isEmpty = (sl: Slide) => !!sl.days?.page && isBlank(sl, source)
    let count = [...s.slides, ...s.parkedSlides].filter((sl) => isExported(sl) && !isEmpty(sl)).length
    let full = false
    const mark = (slides: Slide[]) => {
      const next = slides.map((sl) => {
        const blank = isEmpty(sl)
        if (blank === !!sl.blank) return sl
        if (blank) return { ...sl, blank }
        const skipped = sl.skipped || count >= MAX_EXPORT_SLIDES
        if (!skipped) count++
        else if (!sl.skipped) full = true
        return { ...sl, blank: undefined, skipped }
      })
      return next.some((sl, i) => sl !== slides[i]) ? next : slides
    }
    const slides = mark(s.slides)
    const parkedSlides = mark(s.parkedSlides)
    if (slides !== s.slides || parkedSlides !== s.parkedSlides) store.setState({ slides, parkedSlides })
    if (full) s.showToast(i18n.t(LIMIT_MESSAGE), undefined, true)
  })
}
