import type { Tone } from '../../utils/color'

export type EmbroideryPalette = 'linen' | 'navy' | 'redwork'

export interface EmbroiderySettings {
  palette: EmbroideryPalette
  hoop: boolean
  // The title in cross stitch. Only how it is drawn: the text itself keeps its own look underneath.
  crossTitle: boolean
  // The colours the embroidery's own replaced, and the ground they were read on; put back when it goes.
  kept?: KeptColors
}

export interface KeptColors {
  tone: Tone
  // null: the colour of the texts.
  route: string | null
  title: string | null
}

export const DEFAULT_EMBROIDERY: EmbroiderySettings = { palette: 'linen', hoop: true, crossTitle: true }

export interface Threads {
  trees: string[]
  trunk: string
  lake: string[]
  stream: string
  outline: string
  // The sunny and the shaded side of a mountain, from under the snow down.
  sunny: [string, string]
  shaded: [string, string]
  snow: [string, string]
}

export interface EmbroideryLook {
  // The stretched cloth, and the same cloth lying loose around the hoop.
  cloth: string
  loose: string
  ink: string
  route: string
  start: string
  heart: string
  title: string
  threads: Threads
  tone: Tone
}

export const EMBROIDERY_LOOKS: Record<EmbroideryPalette, EmbroideryLook> = {
  linen: {
    cloth: '#ece3ce',
    loose: '#d9cdb4',
    ink: '#4a3b28',
    route: '#cf3524',
    start: '#e8a52c',
    heart: '#fff4d6',
    title: '#b42a1b',
    threads: {
      trees: ['#2f6a4b', '#3f7d55', '#5b9160', '#27573f', '#7ba05b'],
      trunk: '#7a5636',
      lake: ['#3f86a3', '#4b93ae'],
      stream: '#6fa3b8',
      outline: '#4a403c',
      sunny: ['#c3b6a6', '#b0a192'],
      shaded: ['#8b7f78', '#756a66'],
      snow: ['#ffffff', '#f7f3e8'],
    },
    tone: 'light',
  },
  navy: {
    cloth: '#24365c',
    loose: '#1b2a4a',
    ink: '#f3ecd9',
    route: '#ff7a59',
    start: '#f6c453',
    heart: '#fff4d6',
    title: '#f8ecce',
    threads: {
      trees: ['#5fa27f', '#79b48c', '#93c09a', '#4c8f73', '#a9c98f'],
      trunk: '#b98d63',
      lake: ['#6db7d6', '#83c6e0'],
      stream: '#7fb4d2',
      outline: '#efe6d2',
      sunny: ['#b9c3d6', '#a3afc7'],
      shaded: ['#7f8dab', '#6d7b9b'],
      snow: ['#ffffff', '#f1f4fa'],
    },
    tone: 'dark',
  },
  redwork: {
    cloth: '#f8f4ec',
    loose: '#ebe4d8',
    ink: '#5c1a1a',
    route: '#a8141c',
    start: '#d6424a',
    heart: '#fff4ea',
    title: '#a8141c',
    threads: {
      trees: ['#cf4a4f', '#d8666a', '#c43c43', '#e07f81'],
      trunk: '#b5343b',
      lake: ['#dd8587', '#e59c9c'],
      stream: '#df8e8f',
      outline: '#b2232b',
      sunny: ['#efc0be', '#e8adac'],
      shaded: ['#d87a7c', '#d06a6d'],
      snow: ['#ffffff', '#fbeceb'],
    },
    tone: 'light',
  },
}

// One strand of the chain the route is sewn with, for the line's width as set.
export const strandWidth = (coreWidth: number) => 2 + coreWidth * 1.1
export const flowerRadius = (coreWidth: number) => strandWidth(coreWidth) * 3.7

// The wooden ring's width and how far its screw stands over it.
export const RING = 28
export const SCREW = 26
const EDGE = 22
const MIN_RADIUS = 110

export interface Circle {
  x: number
  y: number
  r: number
}

// From the route's outermost point to the ring, so the flowers at its ends lie well inside.
export const hoopClearance = (coreWidth: number) => flowerRadius(coreWidth) + 26

// Where the route has to fit for its hoop to stay on the card, clear of what stands above and below.
export function routeRoom(boxW: number, boxH: number, top: number, bottom: number, clearance: number): Circle {
  const from = Math.max(top, EDGE) + SCREW
  const to = boxH - Math.max(bottom, EDGE)
  const outer = Math.min(boxW / 2 - EDGE, (to - from) / 2)
  return { x: boxW / 2, y: (from + to) / 2, r: Math.max(40, outer - RING - clearance) }
}

export const hoopAround = (route: Circle, clearance: number): Circle => ({ ...route, r: Math.max(MIN_RADIUS, route.r + clearance) })
