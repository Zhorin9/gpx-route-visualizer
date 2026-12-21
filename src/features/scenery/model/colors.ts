import { contrastRatio, mixHex, toneOf } from '../../../utils/color'
import type { CollageStyle } from '../../../types'
import { isWild, sceneryOf, type SceneryPalette, type WildStyle } from '../types'

export interface SceneryColors {
  // From the top of the frame to the horizon.
  sky: string[]
  // From the farthest band to the nearest.
  bands: string[]
  // Lines: the ground, and the strokes from the farthest to the nearest.
  ground: string
  lines: string[]
  fog: string
  // 0-1: how much fog the farthest band stands in; 0 also means flat colours, like a screen print.
  fogginess: number
  disc: string
  lineDisc: string
  glow: string | null
  stars: boolean
}

const READY: Record<Exclude<SceneryPalette, 'project' | 'custom'>, SceneryColors> = {
  dusk: {
    sky: ['#1d1745', '#4f2a63', '#a8466d', '#ee7f5a', '#ffc58a'],
    bands: ['#e08a72', '#a64f6c', '#653157', '#371f45', '#140d26'],
    ground: '#1b1437',
    lines: ['#ffd3a0', '#ff9f6e', '#f07370', '#c4649a', '#9a78c4'],
    fog: '#ffb27f',
    fogginess: 0.55,
    disc: '#ffe6bd',
    lineDisc: '#ffd3a0',
    glow: '#ffc27a',
    stars: false,
  },
  dawn: {
    sky: ['#86b3cf', '#b4d0db', '#dfe3da', '#fbe3c8', '#ffd6b2'],
    bands: ['#b7c1cc', '#8fa7b9', '#628299', '#39607a', '#17364a'],
    ground: '#f7e3d0',
    lines: ['#d5805a', '#a87c80', '#6f8297', '#41647d', '#17364a'],
    fog: '#fdeedd',
    fogginess: 0.8,
    disc: '#fffaf0',
    lineDisc: '#d5805a',
    glow: '#fff2dc',
    stars: false,
  },
  night: {
    sky: ['#040817', '#081229', '#10264a', '#234574', '#3f6699'],
    bands: ['#4a6f9e', '#2f5180', '#1b3560', '#0e1d3b', '#030712'],
    ground: '#060b1a',
    lines: ['#5f7fae', '#86a3cd', '#a9c1e3', '#cfdef3', '#ffffff'],
    fog: '#5e86b6',
    fogginess: 0.45,
    disc: '#f6f0da',
    lineDisc: '#f6f0da',
    glow: '#a9c6ea',
    stars: true,
  },
}

const DARKEST = '#14161c'
const LIGHTEST = '#fff6e4'

// The colour at `t` (0-1) along a run of colours.
export function ramp(colors: string[], t: number): string {
  const at = t * (colors.length - 1)
  const i = Math.min(Math.floor(at), colors.length - 2)
  return mixHex(colors[i], colors[i + 1], at - i)
}

function printed(sky: string, accent: string, near: string): SceneryColors {
  const dark = toneOf(sky) === 'dark'
  const disc = dark ? mixHex(accent, LIGHTEST, 0.7) : accent
  return {
    sky: [sky, sky],
    bands: [mixHex(sky, accent, 0.45), accent, mixHex(accent, near, 0.4), mixHex(accent, near, 0.75), near],
    ground: sky,
    lines: dark ? [accent, mixHex(accent, LIGHTEST, 0.35), LIGHTEST] : [accent, mixHex(accent, near, 0.5), near],
    fog: sky,
    fogginess: 0,
    disc,
    lineDisc: disc,
    glow: null,
    stars: false,
  }
}

const tellsApart = (a: string, b: string) => contrastRatio(a, b) >= 1.35

export type Look = Pick<CollageStyle, 'gradient' | 'scenery'>

export interface PlanetColors {
  // From the outside in; the last is the route's own ring.
  rings: string[]
}

export interface CupColors {
  shadow: string
  saucer: string
  trim: string
  cup: string
  cupShadow: string
  coffee: string
  foam: string[]
}

export interface BeastColors {
  beasts: string[]
  hair: string[]
}

const WILD_GROUND: Record<WildStyle, string> = { planet: '#ffd0e6', cup: '#0f5a57', beasts: '#d6f24a' }
const PORCELAIN = '#fffaf0'
const HAIR = '#120c24'

const hairOn = (color: string) => (contrastRatio(color, HAIR) < 2 ? '#ffffff40' : `${HAIR}40`)

// Three colours to build a wild picture from, or null for its own.
function wildBase(collage: Look, accent: string): { sky: string; mid: string; near: string } | null {
  const { palette } = sceneryOf(collage)
  if (palette !== 'project' && palette !== 'custom') return null
  const { sky, bands } = sceneryColors(collage, accent)
  return { sky: sky[0], mid: bands[1], near: bands[4] }
}

export function planetColors(collage: Look, accent: string): PlanetColors {
  const base = wildBase(collage, accent)
  if (!base) return { rings: ['#ffa6d4', '#ff5fa8', '#ff4a2e', '#ffb400', '#fff1d6', '#1a27c9'] }
  const { sky, mid, near } = base
  return { rings: [mixHex(sky, mid, 0.35), mixHex(sky, mid, 0.7), mid, mixHex(mid, near, 0.5), mixHex(mid, LIGHTEST, 0.85), near] }
}

export function cupColors(collage: Look, accent: string): CupColors {
  const base = wildBase(collage, accent)
  if (!base) return { shadow: '#083c3a', saucer: '#ff7a4d', trim: '#ffd9c4', cup: PORCELAIN, cupShadow: '#a93e1c', coffee: '#3a1c0e', foam: ['#6d3a1c', '#a5682f', '#d6a162', '#fff0d8'] }
  const { sky, mid, near } = base
  return {
    shadow: mixHex(sky, DARKEST, 0.35),
    saucer: mid,
    trim: mixHex(mid, PORCELAIN, 0.65),
    cup: PORCELAIN,
    cupShadow: mixHex(mid, DARKEST, 0.4),
    coffee: near,
    foam: [0.25, 0.5, 0.75, 1].map((t) => ramp([near, mid, LIGHTEST], t)),
  }
}

export function beastColors(collage: Look, accent: string): BeastColors {
  const base = wildBase(collage, accent)
  const beasts = base
    ? [base.mid, base.near, mixHex(base.mid, LIGHTEST, 0.45), mixHex(base.mid, base.near, 0.5), mixHex(base.sky, base.mid, 0.5)]
    : ['#7a48ff', '#ff6430', '#00a88f', '#ff5fae', '#ffb400', '#1d1636', '#2f7bff', '#e0263f']
  return { beasts, hair: beasts.map(hairOn) }
}

// `accent`: the style's own route colour, for the palette taken from the style.
export function sceneryColors(collage: Look, accent: string): SceneryColors {
  const { palette, sky, near } = sceneryOf(collage)
  if (palette === 'custom') return printed(sky, mixHex(sky, near, 0.45), near)
  if (palette !== 'project') return READY[palette]
  const { from, to } = collage.gradient
  const base = [accent, to].find((c) => tellsApart(c, from)) ?? mixHex(from, toneOf(from) === 'dark' ? LIGHTEST : DARKEST, 0.4)
  return printed(from, base, mixHex(base, DARKEST, 0.82))
}

// The one colour the picture starts from at the top: what the texts are read against, and the ground of the other slides.
export function sceneryGround(collage: Look): string {
  const scenery = sceneryOf(collage)
  if (scenery.palette === 'custom') return scenery.sky
  if (scenery.palette === 'project') return collage.gradient.from
  if (isWild(scenery.style)) return WILD_GROUND[scenery.style]
  const colors = READY[scenery.palette]
  return scenery.style === 'lines' ? colors.ground : colors.sky[0]
}
