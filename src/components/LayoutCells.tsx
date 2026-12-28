import { computeSlots, type LayoutDef } from '../utils/layouts'
import type { Photo, Slide } from '../types'

interface Props {
  def: LayoutDef
  slide: Slide
  photos: Map<number, Photo>
  width: number
  height: number
  margin: number
}

export default function LayoutCells({ def, slide, photos, width, height, margin }: Props) {
  return computeSlots(def, width, height, 2, margin).map((cell) => {
    const photo = photos.get(slide.slots[cell.index]?.photoId ?? -1)
    return (
      <span
        key={cell.index}
        className="layout-thumb-cell"
        style={{
          left: cell.x,
          top: cell.y,
          width: cell.w,
          height: cell.h,
          clipPath: def.key === 't2' ? 'polygon(0 0, 100% 0, 100% 25%, 0 30%, 0 87%, 100% 82%, 100% 100%, 0 100%)' : undefined,
          transform: cell.rotation ? `rotate(${cell.rotation}deg)` : undefined,
          backgroundImage: photo ? `url(${photo.thumb})` : undefined,
        }}
      />
    )
  })
}
