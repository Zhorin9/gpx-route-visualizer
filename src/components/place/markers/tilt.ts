import type { Point2D } from '../../../utils/geometry'
import type { Size } from '.'

// Konva group props that turn a marker by `tilt` about its middle.
export interface TiltPlacement {
  x: number
  y: number
  offsetX: number
  offsetY: number
  rotation: number
}

// Clockwise on screen (y down), as Konva turns.
export function turn(p: Point2D, degrees: number): Point2D {
  const a = (degrees * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }
}

// The middle stays where the marker's own lean (turned about its corner, as it always was) puts it,
// so a marker at its default lean is drawn exactly as before, and any other lean turns it about that middle.
export function tiltPlacement(size: Size, tilt: number, defaultTilt: number): TiltPlacement {
  const middle = { x: size.w / 2, y: size.h / 2 }
  const pivot = turn(middle, defaultTilt)
  return { x: pivot.x, y: pivot.y, offsetX: middle.x, offsetY: middle.y, rotation: tilt }
}

export function placeTilted(t: TiltPlacement, p: Point2D): Point2D {
  const turned = turn({ x: p.x - t.offsetX, y: p.y - t.offsetY }, t.rotation)
  return { x: turned.x + t.x, y: turned.y + t.y }
}

// Where to put a point in a frame turned by `tilt` about the marker's corner, so it lands on the tilted marker.
export function inCornerFrame(p: Point2D, size: Size, tilt: number, defaultTilt: number): Point2D {
  return turn(placeTilted(tiltPlacement(size, tilt, defaultTilt), p), -tilt)
}
