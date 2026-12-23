import useSlideScene from '../../../hooks/useSlideScene'
import { useActiveSlide } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import type { DaysPoster, SummarySlide } from '../../../types'
import { slideLook } from '../../../utils/series'
import { dayRows, showsPlaces } from '../model'
import { slideRoles } from '../draw'

export default function useDays() {
  const index = useActiveSlide()
  const { projectLook, ...rest } = useSlideScene()
  const updateDays = useAppStore((s) => s.updateDays)
  // The tab is there only on a slide of days.
  const slide = rest.slides[index] as SummarySlide
  const poster = slide.days ?? {}
  const scene = { ...rest, look: slideLook(slide, projectLook) }
  return {
    index,
    slide,
    poster,
    layout: poster.layout ?? ('bars' as const),
    scene,
    projectLook,
    roles: slideRoles(slide, scene),
    rows: dayRows(scene.trip, poster),
    places: showsPlaces(scene.trip, poster),
    change: (step: string, next: (poster: DaysPoster) => DaysPoster) => updateDays(index, step, (s) => ({ days: next(s.days ?? {}) })),
  }
}

export type Days = ReturnType<typeof useDays>
