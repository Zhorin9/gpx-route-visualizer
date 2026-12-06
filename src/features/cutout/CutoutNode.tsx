import { Group, Image as KonvaImage } from 'react-konva'
import { FORMATS } from '../../core/formats/registry'
import { usePhotoAnimation } from '../../core/animation/layers'
import { useShownSlots } from '../../components/PhotoLayer'
import SlideBox from '../../components/SlideBox'
import useSettled from '../../hooks/useSettled'
import { selectSeed } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import { slotPhotoLayout } from '../../utils/image'
import { frameInsets, slideCollage } from '../../utils/layouts'
import { withPhotoLook } from '../../utils/photoLook'
import { cutoutImage, cutoutSide } from './mask'
import { useCutoutMask, useLivePan } from './store'

// The slot's foreground drawn again, over whatever lies between it and the photo. It sits where the photo sits
// (same crop, zoom and frame) and takes no clicks, so the slot underneath stays the thing you select.
export default function CutoutNode({ slide, index }: { slide: number; index: number }) {
  const slots = useShownSlots()?.[slide] ?? []
  const slot = slots.find((s) => s.index === index)
  const assignment = useAppStore((s) => s.slides[slide]?.slots[index])
  const photo = useAppStore((s) => s.photos.find((p) => p.id === assignment?.photoId))
  const slides = useAppStore((s) => s.slides)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const mode = useAppStore((s) => s.mode)
  const projectCollage = useAppStore((s) => s.collage)
  const look = useSettled(useAppStore((s) => s.photoLook))
  const seed = useAppStore(selectSeed)
  const { w } = FORMATS[useAppStore((s) => s.aspectKey)]
  const mask = useCutoutMask(photo?.id)
  // The photo under it is darkened by the same amount (a panorama has no cutout): the mask, which is black,
  // is laid over the cutout at that opacity, so the composited cutout doesn't depend on the dimming.
  const dim = useAppStore((s) => s.dimOpacity)
  const live = useLivePan()
  const animation = usePhotoAnimation(Math.max(0, slots.indexOf(slot!)), slots.length)
  if (!slot || !assignment?.cutout || !photo || !mask) return null

  const { frame, fit } = slideCollage(projectCollage, { slides, carouselKind, mode }, slide)
  const framed = slot.kind === 'framed' || (slot.kind === 'cell' && frame.enabled)
  const insets = frameInsets(slot, frame.thickness, frame.style, framed)
  const inner = { x: insets.left, y: insets.top, w: slot.w - insets.left - insets.right, h: slot.h - insets.top - insets.bottom }
  const source = withPhotoLook(photo.image, look, seed)
  const crop = assignment.crop ?? (fit === 'contain' ? 'fit' : 'manual')
  const pan = live?.slide === slide && live.index === index ? live : assignment
  const at = slotPhotoLayout(source.width, source.height, inner, crop === 'fit' ? 'fit' : 'fill', assignment.zoom, pan.offsetX, pan.offsetY)
  // Bleeding out: only the photo's own edge limits the cutout. Otherwise the picture area of the slot does.
  const clip = assignment.cutoutBleed ? {} : { clipX: inner.x, clipY: inner.y, clipWidth: inner.w, clipHeight: inner.h }

  return (
    <SlideBox slide={slide}>
      <Group
        x={slot.x + slot.w / 2 + slide * w}
        y={slot.y + slot.h / 2 + animation.offsetY}
        opacity={animation.opacity}
        offsetX={slot.w / 2}
        offsetY={slot.h / 2}
        rotation={slot.rotation}
        listening={false}
      >
        <Group {...clip} listening={false}>
          <KonvaImage image={cutoutImage(source, mask, cutoutSide(Math.max(at.width, at.height)))} x={at.x} y={at.y} width={at.width} height={at.height} listening={false} />
          {dim > 0 && <KonvaImage image={mask.canvas} x={at.x} y={at.y} width={at.width} height={at.height} opacity={dim} listening={false} />}
        </Group>
      </Group>
    </SlideBox>
  )
}
