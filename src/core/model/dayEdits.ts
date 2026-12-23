import type { DocumentState } from '../../store/types'
import type { DaysPoster, Slide, SummarySlide, Waypoint } from '../../types'

// What a day's edits are kept by when it is a file's or a place's.
export const partKey = (id: number) => `p${id}`
export const placeKey = (id: number) => `w${id}`

// What the user typed or added for the trip before; the layout and the look stay for the next one.
// Edits kept by a date can only meet that date again, as when the same file is loaded once more.
export const withoutTrip = (slides: Slide[]): Slide[] =>
  slides.map((slide) => {
    if (slide.kind !== 'summary' || !slide.days) return slide
    const { title: _t, band: _b, note: _n, closing: _c, firstDate: _f, extra: _x, edits = {}, ...days } = slide.days
    return { ...slide, days: { ...days, edits: Object.fromEntries(Object.entries(edits).filter(([key]) => key.startsWith('d'))) } }
  })

type Keyed = Pick<DocumentState, 'waypoints' | 'routeSource' | 'slides' | 'parkedSlides'>

// The ids of removed places and files go to the next ones added, which mustn't get the old ones' names and photos.
export function withoutStaleEdits<T extends Partial<DocumentState>>(before: Keyed, patch: T): T {
  if (!patch.waypoints && patch.routeSource === undefined) return patch
  const { waypoints, routeSource, slides, parkedSlides } = { ...before, ...patch }
  const places = new Map(waypoints.map((w) => [w.id, w]))
  const parts = new Set(routeSource?.parts.map((p) => p.id))
  // One change to a journey can drop a stop's label and give its id to another stop's.
  const taken = (w: Waypoint) => places.get(w.id)?.stopId != null && places.get(w.id)!.stopId !== w.stopId
  const gone = new Set([
    ...before.waypoints.filter((w) => !places.has(w.id) || taken(w)).map((w) => placeKey(w.id)),
    ...(before.routeSource?.parts ?? []).filter((p) => !parts.has(p.id)).map((p) => partKey(p.id)),
  ])
  if (!gone.size) return patch
  const kept = { slides: withoutEdits(slides, gone), parkedSlides: withoutEdits(parkedSlides, gone) }
  return { ...patch, ...(kept.slides !== slides && { slides: kept.slides }), ...(kept.parkedSlides !== parkedSlides && { parkedSlides: kept.parkedSlides }) }
}

function withoutEdits(slides: Slide[], gone: ReadonlySet<string>): Slide[] {
  const stale = (s: Slide): s is SummarySlide & { days: DaysPoster } => s.kind === 'summary' && Object.keys(s.days?.edits ?? {}).some((k) => gone.has(k))
  if (!slides.some(stale)) return slides
  return slides.map((s) => (stale(s) ? { ...s, days: { ...s.days, edits: Object.fromEntries(Object.entries(s.days.edits ?? {}).filter(([k]) => !gone.has(k))) } } : s))
}
