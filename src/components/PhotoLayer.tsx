import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Circle, Group, Image as KonvaImage, Layer, Line, Rect, Text } from 'react-konva'
import type Konva from 'konva'
import { useActiveSlide, usePanorama, useSlideDrawn } from '../store/selectors'
import { CHROME_ACCENT as ACCENT } from '../core/canvas/chrome'
import { terrainInSight } from '../store/sceneryData'
import { useAppStore } from '../store/useAppStore'
import { FORMATS } from '../core/formats/registry'
import { UI_ONLY } from '../utils/exportImage'
import { usePhotoAnimation } from '../core/animation/layers'
import { blurredBackdrop, containLayout, coverLayout } from '../utils/image'
import PannableCover from './PannableCover'
import useSettled from '../hooks/useSettled'
import { selectSeed } from '../store/derived'
import { withPhotoLook } from '../utils/photoLook'
import { frameInsets, hasVisiblePhotos, layoutDef, ribbonSlot, slideCollage, showsBareBackground, slideSlots, slotCount, type SlotRect } from '../utils/layouts'
import SlideBox from '../core/canvas/SlideBox'
import type { CollageStyle, Photo, SlotAssignment } from '../types'
import { useDraggedSlot } from '../features/torn/drag'
import TornPaper, { tornClip } from '../features/torn/canvas/TornPaper'
import { clamp } from '../utils/math'
import type { Box } from '../utils/geometry'

const MISSING = '#b3261e'

interface SlotViewProps {
  slot: SlotRect
  slide: number
  collage: CollageStyle
  assignment?: SlotAssignment
  photo?: Photo
  selected: boolean
  emptyLabel?: string
  // What is behind the empty slot is worth seeing: a small button instead of a veil.
  clear?: boolean
  order: number
  count: number
  dim?: number
}

// How far a seamless cell's backing copy reaches past its box, in frame pixels: more than half a screen pixel at any preview scale.
const BACKING_BLEED = 24

// Clips to the box with its edges moved to the nearest whole device pixel. Two cells that share an edge round it the same way,
// so neither is drawn half see-through there and the background can't show between them.
function pixelSnappedClip(box: Box) {
  return (ctx: Konva.Context) => {
    const t = ctx._context.getTransform()
    if (t.b || t.c || !t.a || !t.d) return ctx.rect(box.x, box.y, box.w, box.h)
    // Settled to a thousandth first: an edge on a half pixel, reached by two cells' own transforms, must round the same way for both.
    const round = (v: number) => Math.round(Math.round(v * 1000) / 1000)
    const snapX = (x: number) => (round(t.a * x + t.e) - t.e) / t.a
    const snapY = (y: number) => (round(t.d * y + t.f) - t.f) / t.d
    const x0 = snapX(box.x)
    const y0 = snapY(box.y)
    ctx.rect(x0, y0, snapX(box.x + box.w) - x0, snapY(box.y + box.h) - y0)
  }
}

// A slightly larger copy under the photo: it fills the sliver a snapped clip can add past the photo's own edge.
function Backing({ image, at }: { image: CanvasImageSource; at: { x: number; y: number; width: number; height: number } }) {
  const b = BACKING_BLEED
  return <KonvaImage image={image} x={at.x - b} y={at.y - b} width={at.width + b * 2} height={at.height + b * 2} listening={false} />
}

function PhotoImage({ photo, assignment, inner, fit, slide, index, seamless }: { photo: Photo; assignment: SlotAssignment; inner: Box; fit: 'cover' | 'contain'; slide: number; index: number; seamless: boolean }) {
  const updateSlot = useAppStore((s) => s.updateSlot)
  const look = useSettled(useAppStore((s) => s.photoLook))
  const seed = useAppStore(selectSeed)
  const img = withPhotoLook(photo.image, look, seed)
  const crop = assignment.crop ?? (fit === 'contain' ? 'fit' : 'manual')

  if (crop === 'fit') {
    const back = coverLayout(img.width, img.height, inner.w, inner.h, 1, 0, 0)
    const front = containLayout(img.width, img.height, inner.w, inner.h)
    return (
      <>
        {seamless && <Backing image={blurredBackdrop(img)} at={{ ...back, x: inner.x + back.x, y: inner.y + back.y }} />}
        <KonvaImage image={blurredBackdrop(img)} x={inner.x + back.x} y={inner.y + back.y} width={back.width} height={back.height} listening={false} />
        <KonvaImage image={img} x={inner.x + front.x} y={inner.y + front.y} width={front.width} height={front.height} />
      </>
    )
  }

  if (crop === 'fill') {
    const layout = coverLayout(img.width, img.height, inner.w, inner.h, assignment.zoom, assignment.offsetX, assignment.offsetY)
    return (
      <>
        {seamless && <Backing image={img} at={{ ...layout, x: inner.x + layout.x, y: inner.y + layout.y }} />}
        <KonvaImage image={img} x={inner.x + layout.x} y={inner.y + layout.y} width={layout.width} height={layout.height} />
      </>
    )
  }

  const manual = coverLayout(photo.image.width, photo.image.height, inner.w, inner.h, assignment.zoom, assignment.offsetX, assignment.offsetY)
  return (
    <>
      {seamless && <Backing image={img} at={{ ...manual, x: inner.x + manual.x, y: inner.y + manual.y }} />}
      <PannableCover
        image={photo.image}
        box={inner}
        zoom={assignment.zoom}
        offsetX={assignment.offsetX}
        offsetY={assignment.offsetY}
        onPan={(offsetX, offsetY) => updateSlot(slide, index, { offsetX, offsetY })}
        onZoom={(zoom) => updateSlot(slide, index, { zoom })}
      />
    </>
  )
}

function usePick(onPick: () => void) {
  const [hover, setHover] = useState(false)
  const point = (over: boolean) => (e: Konva.KonvaEventObject<MouseEvent>) => {
    setHover(over)
    e.target.getStage()!.container().style.cursor = over ? 'pointer' : ''
  }
  return { hover, pick: { onClick: onPick, onTap: onPick, onMouseEnter: point(true), onMouseLeave: point(false) } }
}

// Large, high-contrast target: it has to read on a checkerboard and on any frame colour.
function EmptySlot({ inner, label, onPick }: { inner: Box; label: string; onPick: () => void }) {
  const { hover, pick } = usePick(onPick)
  const short = Math.min(inner.w, inner.h)
  const radius = clamp(short * 0.14, 22, 56)
  const cx = inner.x + inner.w / 2
  const cy = inner.y + inner.h / 2 - radius * 0.5
  const arm = radius * 0.5
  const stroke = Math.max(3, radius * 0.1)

  return (
    <>
      <Rect
        name={UI_ONLY}
        x={inner.x}
        y={inner.y}
        width={inner.w}
        height={inner.h}
        fill={hover ? '#f6e9d0' : 'rgba(255, 255, 255, 0.82)'}
        {...pick}
      />
      <Rect
        name={UI_ONLY}
        x={inner.x + 6}
        y={inner.y + 6}
        width={inner.w - 12}
        height={inner.h - 12}
        stroke={ACCENT}
        strokeWidth={hover ? 4 : 3}
        strokeScaleEnabled={false}
        dash={[14, 9]}
        listening={false}
      />
      <Circle name={UI_ONLY} x={cx} y={cy} radius={radius} fill={hover ? ACCENT : '#ffffff'} stroke={ACCENT} strokeWidth={stroke} listening={false} />
      <Line name={UI_ONLY} points={[cx - arm, cy, cx + arm, cy]} stroke={hover ? '#ffffff' : ACCENT} strokeWidth={stroke * 1.4} lineCap="round" listening={false} />
      <Line name={UI_ONLY} points={[cx, cy - arm, cx, cy + arm]} stroke={hover ? '#ffffff' : ACCENT} strokeWidth={stroke * 1.4} lineCap="round" listening={false} />
      <Text
        name={UI_ONLY}
        x={inner.x}
        y={cy + radius + 14}
        width={inner.w}
        text={label}
        align="center"
        fontFamily="Lora"
        fontStyle="600"
        fontSize={clamp(inner.w / 9, 18, 34)}
        fill="#7a5920"
        listening={false}
      />
    </>
  )
}

// An empty background photo is optional: the slide's own background (a map, a colour) shows through,
// with only a small button in the corner instead of a veil over the whole slide.
function EmptyBackdrop({ inner, label, onPick }: { inner: Box; label: string; onPick: () => void }) {
  const { hover, pick } = usePick(onPick)
  const h = clamp(inner.h * 0.045, 34, 60)
  const fontSize = h * 0.42
  const width = h * 0.9 + label.length * fontSize * 0.56 + h * 0.5
  const x = inner.x + inner.w * 0.04
  const y = inner.y + inner.h - h - inner.h * 0.025
  const cx = x + h * 0.55
  const cy = y + h / 2
  const arm = h * 0.18
  const ink = hover ? '#ffffff' : ACCENT

  return (
    <>
      <Rect
        name={UI_ONLY}
        x={inner.x + 6}
        y={inner.y + 6}
        width={inner.w - 12}
        height={inner.h - 12}
        stroke={ACCENT}
        strokeWidth={2}
        strokeScaleEnabled={false}
        dash={[14, 9]}
        opacity={0.6}
        listening={false}
      />
      <Rect
        name={UI_ONLY}
        x={x}
        y={y}
        width={width}
        height={h}
        cornerRadius={h / 2}
        fill={hover ? ACCENT : 'rgba(255, 255, 255, 0.92)'}
        stroke={ACCENT}
        strokeWidth={2}
        strokeScaleEnabled={false}
        shadowColor="#2d2b2b"
        shadowBlur={8}
        shadowOffsetY={2}
        shadowOpacity={0.2}
        {...pick}
      />
      <Line name={UI_ONLY} points={[cx - arm, cy, cx + arm, cy]} stroke={ink} strokeWidth={h * 0.08} lineCap="round" listening={false} />
      <Line name={UI_ONLY} points={[cx, cy - arm, cx, cy + arm]} stroke={ink} strokeWidth={h * 0.08} lineCap="round" listening={false} />
      <Text
        name={UI_ONLY}
        x={x + h * 0.9}
        y={y}
        height={h}
        verticalAlign="middle"
        text={label}
        fontFamily="Lora"
        fontStyle="600"
        fontSize={fontSize}
        fill={ink}
        listening={false}
      />
    </>
  )
}

// A photo whose file wasn't kept with the saved project: its thumbnail stands in, with a chip that asks for the file.
function MissingChip({ inner, label, onPick }: { inner: Box; label: string; onPick: () => void }) {
  const { hover, pick } = usePick(onPick)
  // Centred and sized like the empty slot's label, so it reads at the editor's zoom.
  const h = clamp(Math.min(inner.w, inner.h) * 0.1, 48, 96)
  const fontSize = h * 0.42
  const width = Math.min(inner.w - 24, h * 0.8 + label.length * fontSize * 0.6)
  const x = inner.x + (inner.w - width) / 2
  const y = inner.y + (inner.h - h) / 2

  return (
    <>
      <Rect
        name={UI_ONLY}
        x={inner.x + 3}
        y={inner.y + 3}
        width={inner.w - 6}
        height={inner.h - 6}
        stroke={MISSING}
        strokeWidth={3}
        strokeScaleEnabled={false}
        dash={[12, 8]}
        listening={false}
      />
      <Rect
        name={UI_ONLY}
        x={x}
        y={y}
        width={width}
        height={h}
        cornerRadius={h / 2}
        fill={hover ? '#8f1d16' : MISSING}
        {...pick}
      />
      <Text
        name={UI_ONLY}
        x={x + h * 0.4}
        y={y}
        width={width - h * 0.8}
        height={h}
        align="center"
        verticalAlign="middle"
        text={label}
        wrap="none"
        ellipsis
        fontFamily="Lora"
        fontStyle="600"
        fontSize={fontSize}
        fill="#ffffff"
        listening={false}
      />
    </>
  )
}

function SlotView({ slot, slide, collage, assignment, photo, selected, emptyLabel, clear = slot.kind === 'backdrop' && !emptyLabel, order, count, dim = 0 }: SlotViewProps) {
  const { t } = useTranslation()
  const animation = usePhotoAnimation(order, count)
  const select = useAppStore((s) => s.select)
  const requestPhoto = useAppStore((s) => s.requestPhoto)
  const { frame } = collage
  const framed = frame.thickness > 0 && (slot.kind === 'framed' || (slot.kind === 'cell' && frame.enabled))
  const insets = frameInsets(slot, frame.thickness, frame.style, framed)
  const inner: Box = {
    x: insets.left,
    y: insets.top,
    w: slot.w - insets.left - insets.right,
    h: slot.h - insets.top - insets.bottom,
  }
  const handleSelect = () => select({ kind: 'slot', slide, index: slot.index })
  const { w: W, h: H } = FORMATS[useAppStore((s) => s.aspectKey)]
  // Cells that touch with no gap: their shared edges must meet on a whole pixel.
  const seamless = !framed && !slot.edges && !slot.rotation && collage.gap === 0 && (slot.w < W - 0.5 || slot.h < H - 0.5)
  const bleed = seamless ? BACKING_BLEED : 0

  return (
    <Group
      x={slot.x + slot.w / 2}
      y={slot.y + slot.h / 2 + animation.offsetY}
      opacity={animation.opacity}
      offsetX={slot.w / 2}
      offsetY={slot.h / 2}
      rotation={slot.rotation}
      onMouseDown={handleSelect}
      onTouchStart={handleSelect}
    >
      {framed && (
        <Rect
          width={slot.w}
          height={slot.h}
          fill={frame.color}
          shadowColor="#2d2b2b"
          shadowBlur={18}
          shadowOffsetY={6}
          shadowOpacity={0.35}
        />
      )}
      {slot.edges && <TornPaper edges={slot.edges} top={slot.y} w={W} h={H} part="paper" />}
      <Group {...(slot.edges?.length ? { clipFunc: tornClip(slot.edges, slot.y, W) } : seamless ? { clipFunc: pixelSnappedClip(inner) } : { clipX: inner.x, clipY: inner.y, clipWidth: inner.w, clipHeight: inner.h })}>
        {slot.edges && <Rect width={slot.w} height={slot.h} fill="#f9f7f1" listening={false} />}
        {photo && assignment ? (
          <PhotoImage photo={photo} assignment={assignment} inner={inner} fit={collage.fit} slide={slide} index={slot.index} seamless={seamless} />
        ) : clear ? (
          <EmptyBackdrop inner={inner} label={emptyLabel ?? t('photoLayer.addBackdropPhoto')} onPick={() => requestPhoto({ slide, index: slot.index })} />
        ) : (
          <EmptySlot inner={inner} label={emptyLabel ?? t('photoLayer.addPhoto')} onPick={() => requestPhoto({ slide, index: slot.index })} />
        )}
        {dim > 0 && photo && assignment && (
          // Past the box too where the clip may reach a sliver beyond it.
          <Rect x={inner.x - bleed} y={inner.y - bleed} width={inner.w + bleed * 2} height={inner.h + bleed * 2} fill="#000000" opacity={dim} listening={false} />
        )}
      </Group>
      {slot.edges && <TornPaper edges={slot.edges} top={slot.y} w={W} h={H} part="light" />}
      {photo?.missing && assignment && <MissingChip inner={inner} label={t('photoLayer.missingPhoto')} onPick={() => requestPhoto({ slide, index: slot.index })} />}
      {selected && (
        <Rect
          name={UI_ONLY}
          width={slot.w}
          height={slot.h}
          stroke={ACCENT}
          strokeWidth={2}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
    </Group>
  )
}

export function useShownSlots(): SlotRect[][] | null {
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slides = useAppStore((s) => s.slides)
  const collage = useAppStore((s) => s.collage)
  const previewLayoutKey = useAppStore((s) => s.previewLayoutKey)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const mode = useAppStore((s) => s.mode)
  const panorama = usePanorama()
  const activeSlide = useActiveSlide()
  const { w, h } = FORMATS[aspectKey]
  const { cells, group } = layoutDef(previewLayoutKey ?? slides[0].layoutKey)
  // A lone empty slot is the plain "no photo" state: the transparent canvas stays visible.
  if (!hasVisiblePhotos(slides, carouselKind) && slides.length === 1 && cells.length <= 1 && group !== 'torn') return null
  if (panorama) return [[ribbonSlot(w, h, slides.length)]]
  const scope = { slides, carouselKind, mode }
  return slides.map((slide, slideIndex) => {
    const key = slideIndex === activeSlide && previewLayoutKey ? previewLayoutKey : slide.layoutKey
    return slotCount(slide) && !showsBareBackground(scope, slideIndex, key) ? slideSlots(collage, scope, slideIndex, w, h, key) : []
  })
}

function useSlotProps(slideIndex: number, slot: SlotRect, order: number, count: number) {
  const slides = useAppStore((s) => s.slides)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const mode = useAppStore((s) => s.mode)
  const slide = slides[slideIndex]
  // This slide's own frame, where it has one; worked out after the selector, which has to return a stable value.
  const collage = slideCollage(useAppStore((s) => s.collage), { slides, carouselKind, mode }, slideIndex)
  const photos = useAppStore((s) => s.photos)
  const selected = useAppStore((s) => s.selection?.kind === 'slot' && s.selection.slide === slideIndex && s.selection.index === slot.index)
  const assignment = slide?.slots[slot.index]
  return {
    slot,
    slide: slideIndex,
    collage,
    assignment,
    photo: assignment ? photos.find((p) => p.id === assignment.photoId) : undefined,
    selected,
    order,
    count,
  }
}

function SlotInLayer({ slideIndex, slot, order, count, dim }: { slideIndex: number; slot: SlotRect; order: number; count: number; dim?: number }) {
  return <SlotView {...useSlotProps(slideIndex, useDraggedSlot(slideIndex, slot), order, count)} dim={dim} />
}

// Drawn in the order of the elements, not with the rest of the photos.
export const isLoose = (slot: SlotRect) => slot.kind === 'framed' || slot.kind === 'torn'

export function FramedPhoto({ slide, index }: { slide: number; index: number }) {
  const slots = useShownSlots()?.[slide] ?? []
  const slot = slots.find((s) => s.index === index)
  const dim = useAppStore((s) => s.dimOpacity)
  const drawn = useSlideDrawn()
  if (!slot || !drawn(slide)) return null
  return (
    <SlideBox slide={slide}>
      <SlotInLayer slideIndex={slide} slot={slot} order={slots.indexOf(slot)} count={slots.length} dim={dim} />
    </SlideBox>
  )
}

function PhotoLayer() {
  const { t } = useTranslation()
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slides = useAppStore((s) => s.slides)
  const collage = useAppStore((s) => s.collage)
  const photos = useAppStore((s) => s.photos)
  const selection = useAppStore((s) => s.selection)
  const dimOpacity = useAppStore((s) => s.dimOpacity)
  const panorama = usePanorama()
  const shown = useShownSlots()
  const drawn = useSlideDrawn()
  const land = useAppStore(terrainInSight)
  const { w, h } = FORMATS[aspectKey]
  if (!shown) return null

  if (panorama) {
    const assignment = slides[0].slots[0]
    const unframed = { ...collage, frame: { ...collage.frame, enabled: false } }
    return (
      <Layer>
        <SlotView
          slot={shown[0][0]}
          slide={0}
          collage={unframed}
          assignment={assignment}
          photo={assignment ? photos.find((p) => p.id === assignment.photoId) : undefined}
          selected={selection?.kind === 'slot'}
          emptyLabel={t('photoLayer.addPanoramaPhoto')}
          clear={land}
          order={0}
          count={1}
        />
        {dimOpacity > 0 && <Rect width={w * slides.length} height={h} fill="#000000" opacity={dimOpacity} listening={false} />}
      </Layer>
    )
  }

  return (
    <Layer>
      {shown.map((slots, slideIndex) =>
        drawn(slideIndex) ? (
          <SlideBox key={slideIndex} slide={slideIndex}>
            {slots.map((slot, order) => (isLoose(slot) ? null : <SlotInLayer key={slot.index} slideIndex={slideIndex} slot={slot} order={order} count={slots.length} />))}
          </SlideBox>
        ) : null,
      )}
      {dimOpacity > 0 && <Rect width={w * slides.length} height={h} fill="#000000" opacity={dimOpacity} listening={false} />}
    </Layer>
  )
}

export default memo(PhotoLayer)
