import { Group, Rect } from 'react-konva'
import { CAST_SHADOW } from '../../../core/canvas/shadows'
import CoverPicture from './CoverPicture'
import { inCornerFrame, tiltPlacement } from './tilt'
import { DEFAULT_TILT } from '../../../utils/pointLook'
import type { MarkerProps } from '.'

export const PRINT = '#fbf8f1'
const TILT = DEFAULT_TILT.polaroid

const margin = (w: number) => w * 0.05
const pictureHeight = (w: number) => ((w - margin(w) * 2) * 3) / 4
const stripHeight = (w: number) => w * 0.15

export default function Polaroid({ photo, width: w, crop, onCrop, tilt }: MarkerProps) {
  return (
    <Group {...tiltPlacement(Polaroid.size(w), tilt, TILT)}>
      <Rect width={w} height={Polaroid.size(w).h} fill={PRINT} {...CAST_SHADOW} />
      <CoverPicture photo={photo} crop={crop} onCrop={onCrop} {...Polaroid.picture(w)} />
    </Group>
  )
}

Polaroid.size = (w: number) => ({ w, h: margin(w) + pictureHeight(w) + stripHeight(w) })

Polaroid.picture = (w: number) => ({ x: margin(w), y: margin(w), w: w - margin(w) * 2, h: pictureHeight(w) })

Polaroid.defaultTilt = TILT

// The name is written on the strip, turned with the print.
Polaroid.nameArea = (w: number, tilt: number) => {
  const corner = inCornerFrame({ x: margin(w), y: margin(w) + pictureHeight(w) }, Polaroid.size(w), tilt, TILT)
  return { ...corner, w: w - margin(w) * 2, h: stripHeight(w), rotation: tilt }
}
