import { clamp } from '../../../utils/math'

export interface Font {
  family: string
  weight: number
}

export const fontOf = ({ weight, family }: Font, size: number) => `${weight} ${size}px "${family}", sans-serif`

// A name no wider than `most`: a little smaller first, then cut.
export function fitted(ctx: CanvasRenderingContext2D, text: string, font: Font, usual: number, most: number) {
  let name = text.trim()
  if (!name) return { name, size: 0, width: 0 }
  const wide = (size: number, said = name) => {
    ctx.font = fontOf(font, size)
    return ctx.measureText(said).width
  }
  const size = usual * clamp(most / wide(usual), 0.72, 1)
  // Letters don't shrink quite evenly, so a name made to fit may come out a hair too wide.
  const room = most * 1.03
  if (wide(size) > room) {
    while (name.length > 1 && wide(size, `${name}…`) > room) name = name.slice(0, -1).trimEnd()
    name += '…'
  }
  return { name, size, width: wide(size) }
}
