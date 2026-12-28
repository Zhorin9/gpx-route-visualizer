import { Group, Rect, Shape, Text } from 'react-konva'
import { placeLayout } from '../../../components/place/placeLayout'
import { pointLook } from '../../../utils/pointLook'
import { PRINT } from '../../../components/place/markers/Polaroid'
import SlideBox from '../../../core/canvas/SlideBox'
import { useModelHead } from '../../../core/route/providers'
import { useViewTransform } from '../../../core/route/view'
import { FORMATS, bottomInset } from '../../../core/formats/registry'
import { usePointAnimation } from '../../../core/animation/layers'
import { distanceIn, formatDistance } from '../../../core/units'
import useSettled from '../../../hooks/useSettled'
import { DEFAULT_SLOT_CROP } from '../../../store/defaults'
import { selectSeed } from '../../../store/derived'
import { useProjectedTrack, useTrackCumKm } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import type { Photo, Waypoint } from '../../../types'
import { INK, PAPER, channels, contrastRatio, toneOf } from '../../../utils/color'
import { projectTextFont } from '../../../utils/fontPairs'
import { konvaFontStyle } from '../../../utils/fonts'
import { applyTransform, distanceAt, pointAt } from '../../../utils/geometry'
import { coverLayout, sizedFor } from '../../../utils/image'
import { clamp } from '../../../utils/math'
import { measureTextWidth } from '../../../utils/measureText'
import { withPhotoLook } from '../../../utils/photoLook'
import { projectLook } from '../../../utils/series'
import { useTranslation } from 'react-i18next'
import { landingOf, usePhotoStop } from '../hooks'
import { captionName, captionOpacity, cardAt, dotCard, fullCard, landingOpacity, markerCard, printCard, type PhotoCard } from '../model/photoCard'

const KM_SIZE = 54
const SIDE = 70
const PAD = 34
const LINE = 1.08
const GAP = 12
// How far above the caption the shade of a whole-frame photo starts.
const SHADE = 300

const fade = (hex: string, alpha: number) => `rgba(${channels(hex).join()},${alpha})`

function Card({ card, image, opacity }: { card: PhotoCard; image: HTMLCanvasElement; opacity: number }) {
  const w = card.left + card.w + card.right
  const h = card.top + card.h + card.bottom
  const edged = card.left + card.top + card.right + card.bottom > 0.5
  const at = coverLayout(image.width, image.height, card.w, card.h, card.zoom, card.offsetX * card.w, card.offsetY * card.h)
  return (
    <Group x={card.x} y={card.y} offsetX={w / 2} offsetY={h / 2} rotation={card.rotation} opacity={opacity}>
      {edged && <Rect width={w} height={h} cornerRadius={card.corner} fill={PRINT} shadowColor="#000000" shadowBlur={card.shadowBlur} shadowOffsetY={card.shadowY} shadowOpacity={0.35} />}
      <Shape
        sceneFunc={(context) => {
          const ctx = context._context
          ctx.save()
          ctx.beginPath()
          ctx.roundRect(card.left, card.top, card.w, card.h, card.corner)
          ctx.clip()
          const { a, b } = ctx.getTransform()
          ctx.drawImage(sizedFor(image, at.width * Math.hypot(a, b)), card.left + at.x, card.top + at.y, at.width, at.height)
          ctx.restore()
        }}
      />
    </Group>
  )
}

function useCaption(waypoint: Waypoint) {
  const { t } = useTranslation()
  const { w, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  const collage = useAppStore((s) => s.collage)
  const titleStyle = useAppStore((s) => s.titleStyle)
  const routeStyle = useAppStore((s) => s.routeStyle)
  const statsStyle = useAppStore((s) => s.statsStyle)
  const units = useAppStore((s) => s.statsContent.units)
  const cumKm = useTrackCumKm()
  useAppStore((s) => s.fontsVersion)
  const look = projectLook({ collage, titleStyle, routeStyle, statsStyle })
  const textFont = projectTextFont({ titleStyle, statsStyle })

  const band = [look.ink, look.paper].find((c) => toneOf(c) === 'dark') ?? INK
  const readable = (...colors: string[]) => colors.find((c) => contrastRatio(c, band) >= 4.5) ?? PAPER
  const letters = readable(look.paper, look.ink)
  const nameStyle = konvaFontStyle(look.font, { bold: true })
  const name = captionName(waypoint.text, clamp(h * 0.055, 60, 104), w - SIDE * 2, (line, size) => measureTextWidth(line, look.font, size, nameStyle))
  const nameHeight = name.lines.length ? name.lines.length * name.size * LINE + GAP : 0
  const km = distanceAt(cumKm ?? [], waypoint.trackPos)
  return {
    name,
    nameStyle,
    nameHeight,
    height: nameHeight + KM_SIZE,
    font: look.font,
    textFont,
    // A short walk has places a few hundred metres apart.
    distance: t('photoStops.distance', { distance: formatDistance(km, units, distanceIn(km, units) < 10 ? 1 : 0) }),
    band,
    letters,
    accent: readable(routeStyle.color, letters),
  }
}

function Caption({ caption, y, plain }: { caption: ReturnType<typeof useCaption>; y: number; plain: boolean }) {
  const { name, nameStyle, nameHeight, font, textFont, distance, letters, accent } = caption
  return (
    <Group x={SIDE} y={y}>
      {name.lines.length > 0 && <Text text={name.lines.join('\n')} fontFamily={font} fontStyle={nameStyle} fontSize={name.size} lineHeight={LINE} fill={letters} wrap="none" />}
      <Text y={nameHeight} text={distance} fontFamily={textFont} fontStyle={konvaFontStyle(textFont)} fontSize={KM_SIZE} fill={plain ? letters : accent} wrap="none" />
    </Group>
  )
}

function Stop({ waypoint, photo, index, dt, seconds }: { waypoint: Waypoint; photo: Photo; index: number; dt: number; seconds: number }) {
  const aspectKey = useAppStore((s) => s.aspectKey)
  const pointStyle = useAppStore((s) => s.pointStyle)
  const full = useAppStore((s) => s.animation.photoStops === 'full')
  const photoLook = useSettled(useAppStore((s) => s.photoLook))
  const seed = useAppStore(selectSeed)
  const transform = useViewTransform()
  const projected = useProjectedTrack()
  const { offsetY } = usePointAnimation(waypoint.trackPos)
  const caption = useCaption(waypoint)
  const head = useModelHead()
  if (!projected) return null

  const { w, h, safeZone } = FORMATS[aspectKey]
  const image = withPhotoLook(photo.image, photoLook, seed)
  const at = head ? { x: head.x * w, y: head.y * h } : applyTransform(pointAt(projected, waypoint.trackPos), transform)
  const look = pointLook(waypoint, pointStyle)
  const crop = waypoint.photoCrop ?? DEFAULT_SLOT_CROP
  const from = dotCard(at, image)
  const home = (head ? null : markerCard({ x: at.x, y: at.y + offsetY }, waypoint, placeLayout(waypoint, photo, look).marker, crop)) ?? from
  const bandHeight = caption.height + PAD * 2
  const bandTop = h - bottomInset(aspectKey) - bandHeight
  const shown = full ? fullCard({ w, h }, crop) : printCard({ w, h, top: safeZone?.top ?? 0, floor: bandTop }, image, index)
  const shownCaption = captionOpacity(dt, seconds)

  return (
    <>
      <Card card={cardAt(dt, seconds, { from, shown, home })} image={image} opacity={landingOpacity(dt, seconds, head ? 'dot' : landingOf(waypoint, look.marker)).card} />
      {shownCaption > 0 && (
        <Group y={(1 - shownCaption) * 24} opacity={shownCaption}>
          {full ? (
            <Rect
              y={bandTop - SHADE}
              width={w}
              height={h - bandTop + SHADE}
              fillLinearGradientStartPoint={{ x: 0, y: 0 }}
              fillLinearGradientEndPoint={{ x: 0, y: SHADE + PAD }}
              fillLinearGradientColorStops={[0, fade(caption.band, 0), 1, fade(caption.band, 0.82)]}
            />
          ) : (
            <Rect y={bandTop} width={w} height={bandHeight} fill={caption.band} />
          )}
          <Caption caption={caption} y={bandTop + PAD} plain={full} />
        </Group>
      )}
    </>
  )
}

export default function PhotoStopLayer() {
  const live = usePhotoStop()
  const waypoint = useAppStore((s) => (live ? s.waypoints.find((w) => w.id === live.waypointId) : undefined))
  const photo = useAppStore((s) => (waypoint ? s.photos.find((p) => p.id === waypoint.photoId) : undefined))
  if (!live || !waypoint || !photo) return null
  return (
    <SlideBox slide={0}>
      <Group listening={false}>
        <Stop waypoint={waypoint} photo={photo} index={live.index} dt={live.dt} seconds={live.seconds} />
      </Group>
    </SlideBox>
  )
}
