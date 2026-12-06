import { useEffect } from 'react'
import { FORMATS } from '../core/formats/registry'
import { selectSeed, selectTrack } from '../store/derived'
import { withPhotoLook } from '../utils/photoLook'
import { ensureFontLoaded } from '../utils/fonts'
import { RECEIPT_MONO } from '../utils/receipt'
import { formatDateSpan } from '../utils/wrappers/routeFields'
import { useDayBreaks, useRangeStats, useTrackDays } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { projectLook, seriesRoute } from '../utils/series'
import type { SlideScene } from '../utils/drawSlide'
import useSettled from './useSettled'

export default function useSlideScene(): Omit<SlideScene, 'look'> & { projectLook: SlideScene['look'] } {
  const { w, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  const slides = useAppStore((s) => s.slides)
  const photos = useAppStore((s) => s.photos)
  const photoLook = useSettled(useAppStore((s) => s.photoLook))
  const seed = useAppStore(selectSeed)
  const units = useAppStore((s) => s.statsContent.units)
  const collage = useAppStore((s) => s.collage)
  const titleStyle = useAppStore((s) => s.titleStyle)
  const routeStyle = useAppStore((s) => s.routeStyle)
  const statsStyle = useAppStore((s) => s.statsStyle)
  const route = seriesRoute(useAppStore((s) => selectTrack(s)?.points ?? null), useDayBreaks())
  const stats = useRangeStats()
  const days = useTrackDays().length
  useAppStore((s) => s.fontsVersion)
  const statsContent = useAppStore((s) => s.statsContent)
  const fields = useAppStore((s) => s.wrapper.fields)
  // The receipt's heading: the place, then the date and the start time from the track.
  const start = route?.points[0]?.time
  const when = start != null ? new Date(start) : null
  const clock = when ? `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}` : ''
  const date = fields.date || (when ? formatDateSpan(when, when) : '')
  const receiptHead = [fields.title || fields.place, [date, clock].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
  // The mono receipt font loads on first use; the bump redraws the slides when it is ready.
  const monoReceipt = useAppStore((s) => s.slides.some((sl) => sl.summaryStyle === 'receipt' && sl.receiptFont !== 'project'))
  useEffect(() => {
    if (monoReceipt) void ensureFontLoaded(RECEIPT_MONO).then(() => useAppStore.getState().bumpFontsVersion())
  }, [monoReceipt])
  return {
    statKeys: statsContent.order.filter((key) => statsContent.visible[key]),
    receiptHead,
    w,
    h,
    slides,
    // Data slides lay the same film look on a photo behind them.
    photos: new Map(photos.map((p) => [p.id, { ...p, image: withPhotoLook(p.image, photoLook, seed) }])),
    units,
    route,
    movingMs: stats?.movingMs ?? null,
    durationMs: stats?.durationMs ?? null,
    gainM: stats?.elevationGainM ?? null,
    days,
    projectLook: projectLook({ collage, titleStyle, routeStyle, statsStyle }),
  }
}
