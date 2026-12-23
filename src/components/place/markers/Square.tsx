import { Group, Rect } from 'react-konva'
import CoverPicture from './CoverPicture'
import { tiltPlacement } from './tilt'
import { DEFAULT_TILT } from '../../../utils/pointLook'
import type { MarkerProps } from '.'

const INSET = 6

export default function Square({ photo, width, color, crop, onCrop, tilt }: MarkerProps) {
  const { w, h } = Square.size(width)
  return (
    <Group {...tiltPlacement({ w, h }, tilt, 0)}>
      <Rect width={w} height={h} stroke={color} strokeWidth={2} />
      <CoverPicture photo={photo} crop={crop} onCrop={onCrop} {...Square.picture(width)} />
    </Group>
  )
}

Square.size = (w: number) => ({ w, h: w * 0.78 })

Square.picture = (w: number) => ({ x: INSET, y: INSET, w: w - INSET * 2, h: Square.size(w).h - INSET * 2 })

Square.defaultTilt = DEFAULT_TILT.square
