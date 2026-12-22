import { useEffect } from 'react'
import { FORMATS } from '../core/formats/registry'
import { selectSeed, selectTrack } from '../store/derived'
import { withPhotoLook } from '../utils/photoLook'
import { ensureFontLoaded } from '../utils/fonts'
import { RECEIPT_MONO } from '../utils/receipt'
import { projectTextFont } from '../utils/fontPairs'
import { useDayBreaks, useRangeStats, useTrackDays } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { isMountainSlide, projectLook, seriesRoute } from '../utils/series'
import { useSceneryAccent, useSceneryData } from '../features/scenery/useScenery'
import type { SlideScene } from '../utils/drawSlide'
import useReceiptHead from './useReceiptHead'
import useSettled from './useSettled'

export default function useSlideScene(): Omit<SlideScene, 'look'> & { projectLook: SlideScene['look'] } {
  const { w, h, safeZone } = FORMATS[useAppStore((s) => s.aspectKey)]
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
  const receiptHead = useReceiptHead()
  // The mono receipt font loads on first use; the bump redraws the slides when it is ready.
  const monoReceipt = useAppStore((s) => s.slides.some((sl) => sl.summaryStyle === 'receipt' && sl.receiptFont !== 'project'))
  useEffect(() => {
    if (monoReceipt) void ensureFontLoaded(RECEIPT_MONO).then(() => useAppStore.getState().bumpFontsVersion())
  }, [monoReceipt])
  // No text element may use the body-text font yet; the hero's and the mountains' captions do.
  const textFont = projectTextFont({ titleStyle, statsStyle })
  const ownText = useAppStore((s) => s.slides.some((sl) => sl.summaryStyle === 'hero' || isMountainSlide(sl)))
  useEffect(() => {
    if (ownText) void ensureFontLoaded(textFont).then(() => useAppStore.getState().bumpFontsVersion())
  }, [ownText, textFont])
  const mountains = {
    data: useSceneryData(),
    gradient: collage.gradient,
    accent: useSceneryAccent(),
    name: useAppStore((s) => selectTrack(s)?.name ?? ''),
    safeZone,
    seed,
  }
  return {
    mountains,
    statKeys: statsContent.order.filter((key) => statsContent.visible[key]),
    receiptHead,
    textFont,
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
