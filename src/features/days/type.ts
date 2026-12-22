import { canvasFont, fontGroup } from '../../utils/fonts'

type Ctx = CanvasRenderingContext2D
export type Face = (size: number) => string

export const POSTER_FONT = 'Archivo Variable'

// The canvas takes a width only as a keyword; these are the ones the font's axis covers.
const STRETCHES = ['extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded'] as const

const archivo = (weight: number, stretch: (typeof STRETCHES)[number]): Face => (size) => `${weight} ${stretch} ${size.toFixed(1)}px "${POSTER_FONT}"`

export interface DayFaces {
  // From the narrowest: a short title takes a wider one to fill its line.
  title: Face[]
  date: Face
  name: Face
  // Small text.
  text: Face
  strong: Face
  year: Face
}

export function measure(ctx: Ctx, text: string, font: string) {
  ctx.font = font
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const m = ctx.measureText(text)
  return { width: m.width, left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent }
}

// Cap height of the poster's font, in ems: other fonts are scaled to it, so one size looks the same in each.
export const CAP = 0.69

function evened(ctx: Ctx, family: string, bold: boolean): Face {
  const ascent = measure(ctx, 'H', canvasFont(family, 100, { bold })).ascent
  const k = Math.min(1.7, Math.max(0.8, (CAP * 100) / (ascent || CAP * 100)))
  return (size) => canvasFont(family, size * k, { bold })
}

// Figures that dip and rise like small letters (Cormorant, Playfair) look too small in a date.
function oldStyle(ctx: Ctx, family: string): boolean {
  const font = canvasFont(family, 100, { bold: true })
  return measure(ctx, '1', font).ascent < measure(ctx, 'H', font).ascent * 0.85
}

const isHand = (family: string) => ['handwritten', 'script'].includes(fontGroup(family))
const PLAIN = 'Inter'

export interface ProjectFonts {
  title: string
  text: string
  data: string
}

export const smallFont = ({ text, data }: ProjectFonts) => (!isHand(data) ? data : !isHand(text) ? text : PLAIN)

// The faces last until the fonts change: `version` rises with each font that finishes loading.
const faces = new Map<string, DayFaces>()

export function dayFaces(ctx: Ctx, fonts: ProjectFonts, poster: boolean, version: number): DayFaces {
  if (poster)
    return {
      title: STRETCHES.map((s) => archivo(900, s)),
      date: archivo(900, 'condensed'),
      name: archivo(850, 'condensed'),
      text: archivo(550, 'normal'),
      strong: archivo(800, 'semi-expanded'),
      year: archivo(900, 'expanded'),
    }
  const key = [fonts.title, fonts.text, fonts.data, version].join('|')
  const known = faces.get(key)
  if (known) return known
  const small = smallFont(fonts)
  const title = evened(ctx, fonts.title, true)
  const made: DayFaces = {
    title: [title],
    date: oldStyle(ctx, fonts.title) ? evened(ctx, small, true) : title,
    name: evened(ctx, fonts.text, true),
    text: evened(ctx, small, false),
    strong: evened(ctx, small, true),
    year: oldStyle(ctx, fonts.title) ? evened(ctx, small, true) : title,
  }
  if (faces.size > 20) faces.clear()
  faces.set(key, made)
  return made
}

export interface FittedLine {
  text: string
  size: number
  width: number
}

// Smaller down to `min`, then cut with an ellipsis.
export function fitLine(ctx: Ctx, text: string, face: Face, size: number, min: number, maxW: number): FittedLine {
  const width = (s: number, value = text) => measure(ctx, value, face(s)).width
  let s = size
  const full = width(size)
  if (full > maxW) s = Math.max(Math.min(size, min), (size * maxW) / full)
  while (s > min && width(s) > maxW) s -= 0.5
  if (width(s) <= maxW + 0.5) return { text, size: s, width: width(s) }
  let cut = text
  while (cut.length > 1 && width(s, `${cut}…`) > maxW) cut = cut.slice(0, -1)
  const shown = `${cut.trimEnd()}…`
  return { text: shown, size: s, width: width(s, shown) }
}
