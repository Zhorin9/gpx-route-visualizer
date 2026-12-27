import { useEffect } from 'react'
import { FORMATS } from '../core/formats/registry'
import { selectSeed, selectTrack } from '../store/derived'
import { withPhotoLook } from '../utils/photoLook'
import { ensureFontLoaded } from '../utils/fonts'
import { RECEIPT_MONO } from '../utils/receipt'
import { projectTextFont } from '../utils/fontPairs'
import { useDayBreaks, useRangeStats, useTrackDays } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { isDaysSlide, isMoodSlide, isMountainSlide, projectLook, seriesRoute } from '../utils/series'
import { useSceneryAccent, useSceneryData } from '../features/scenery/useScenery'
import type { SlideScene } from '../components/drawSlide'
import { BOARD_FONT } from '../features/days/board'
import { STAMP_FONTS } from '../features/days/stamps'
import { POSTER_FONT, smallFont } from '../features/days/type'
import { NOTE_FONT } from '../features/mood/layout'
import useTripSource from '../features/days/useTripSource'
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
  const trackDays = useTrackDays()
  const fontsVersion = useAppStore((s) => s.fontsVersion)
  const statsContent = useAppStore((s) => s.statsContent)
  const receiptHead = useReceiptHead()
  // The mono receipt font loads on first use; the bump redraws the slides when it is ready.
  const monoReceipt = useAppStore((s) => s.slides.some((sl) => sl.kind === 'summary' && sl.summaryStyle === 'receipt' && sl.receiptFont !== 'project'))
  useEffect(() => {
    if (monoReceipt) void ensureFontLoaded(RECEIPT_MONO).then(() => useAppStore.getState().bumpFontsVersion())
  }, [monoReceipt])
  // No text element may use the body-text font yet; the hero's, the mountains' and the mood's captions do.
  const textFont = projectTextFont({ titleStyle, statsStyle })
  const ownText = useAppStore((s) => s.slides.some((sl) => (sl.kind === 'summary' && sl.summaryStyle === 'hero') || isDaysSlide(sl) || isMountainSlide(sl) || isMoodSlide(sl)))
  useEffect(() => {
    if (ownText) void ensureFontLoaded(textFont).then(() => useAppStore.getState().bumpFontsVersion())
  }, [ownText, textFont])
  const daysFont = useAppStore((s) => (s.slides.some((sl) => isDaysSlide(sl)) ? smallFont({ title: '', text: textFont, data: s.statsStyle.fontFamily }) : null))
  const headFonts = useAppStore((s) => [...new Set(s.slides.filter((sl) => isDaysSlide(sl) || isMoodSlide(sl)).map((sl) => sl.ownLook?.font ?? s.titleStyle.fontFamily))].join('|'))
  const poster = useAppStore((s) => s.slides.some((sl) => isDaysSlide(sl) && sl.days?.fonts === 'poster'))
  const board = useAppStore((s) => s.slides.some((sl) => isDaysSlide(sl) && sl.days?.layout === 'board'))
  const stamps = useAppStore((s) => s.slides.some((sl) => isDaysSlide(sl) && sl.days?.layout === 'stamps'))
  const notes = useAppStore((s) => s.slides.some(isMoodSlide))
  useEffect(() => {
    const bump = () => useAppStore.getState().bumpFontsVersion()
    if (headFonts) void Promise.all(headFonts.split('|').map(ensureFontLoaded)).then(bump)
    if (daysFont) void ensureFontLoaded(daysFont).then(bump)
    if (stamps) void Promise.all(STAMP_FONTS.map(ensureFontLoaded)).then(bump)
    if (notes) void ensureFontLoaded(NOTE_FONT).then(bump)
    if (board) void ensureFontLoaded(BOARD_FONT).then(bump)
    // Part of the interface already, but its Polish letters load only when some text needs them.
    if (poster) void document.fonts.load(`900 40px "${POSTER_FONT}"`, 'AaĄąŁłŚśŻż0123').then(bump)
  }, [headFonts, daysFont, poster, board, stamps, notes])
  const trip = useTripSource()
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
    days: trackDays.length,
    dataFont: statsStyle.fontFamily,
    titleUppercase: titleStyle.uppercase,
    gradient: collage.bgKind === 'gradient' ? collage.gradient : null,
    trip,
    fontsVersion,
    projectLook: projectLook({ collage, titleStyle, routeStyle, statsStyle }),
  }
}
