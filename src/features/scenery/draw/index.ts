import { mixHex } from '../../../utils/color'
import { noiseTile } from '../../../utils/image'
import { seededRandom } from '../../../utils/math'
import { SAMPLES, type SceneryData } from '../../../core/model/sceneryBands'
import { beastColors, cupColors, planetColors, ramp, sceneryColors, sceneryGround, type Look, type SceneryColors } from '../../../core/model/sceneryColors'
import { placeBands, type PlacedBands } from '../model/layout'
import { isWild, sceneryOf, type Scenery, type WildStyle } from '../../../core/model/scenery'
import { drawBeasts, drawCup, drawPlanet, type Circle } from './wild'

export interface SceneryFrame {
  w: number
  h: number
  // Kept clear by Instagram's own interface.
  safeZone: { top: number; bottom: number } | null
  // The title stands in a column beside the picture, not over it (a landscape frame).
  titleAside: boolean
  seed: number
  // The part of the free height kept for the title over the picture.
  titleRoom?: number
}

type Ctx = CanvasRenderingContext2D

interface Sun {
  x: number
  y: number
  r: number
}

const withAlpha = (hex: string, alpha: number) => hex + Math.round(alpha * 255).toString(16).padStart(2, '0')

// Fractions of the frame, so the picture is the same at every size; the top is left to the title and the stats.
function areaOf({ w, h, safeZone, titleRoom = 0.27 }: SceneryFrame, style: Scenery['style']) {
  const unit = Math.min(w, h)
  const free = h - (safeZone?.top ?? 0) - (safeZone?.bottom ?? 0)
  const titleEnd = (safeZone?.top ?? 0) + free * titleRoom
  const r = unit * 0.09
  const foot = h - (safeZone?.bottom ?? 0) - free * (style === 'lines' ? 0.17 : 0.13)
  return { unit, titleEnd, r, top: titleEnd + r * 1.5, foot }
}

function sunOver(data: SceneryData, placed: PlacedBands, w: number, { titleEnd, r, unit }: ReturnType<typeof areaOf>): Sun {
  const at = Math.round(data.peak.at * (SAMPLES - 1))
  let skyline = Infinity
  for (const ridge of placed.ridges) for (let i = Math.max(0, at - 12); i <= Math.min(SAMPLES - 1, at + 12); i++) skyline = Math.min(skyline, ridge[i])
  // Half behind the ridge at most, and never cut by the frame's edge.
  return { x: Math.min(w - r * 1.3, Math.max(r * 1.3, data.peak.at * w)), y: Math.max(skyline - r * 0.3, titleEnd + r + unit * 0.02), r }
}

function ridgePath(ctx: Ctx, ridge: number[], w: number) {
  ctx.beginPath()
  ridge.forEach((y, i) => ctx.lineTo((i / (SAMPLES - 1)) * w, y))
}

function fillUnder(ctx: Ctx, ridge: number[], w: number, h: number) {
  ridgePath(ctx, ridge, w)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()
}

function radial(ctx: Ctx, sun: Sun, reach: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, reach)
  for (const [at, color] of stops) g.addColorStop(at, color)
  return g
}

const glowOf = (ctx: Ctx, color: string, sun: Sun, unit: number, strength: number) =>
  radial(ctx, sun, unit * 0.42, [
    [0, withAlpha(color, 0.75 * strength)],
    [0.3, withAlpha(color, 0.28 * strength)],
    [1, withAlpha(color, 0)],
  ])

function drawStars(ctx: Ctx, w: number, horizon: number, unit: number, seed: number) {
  const random = seededRandom(seed + 31)
  ctx.fillStyle = '#eef4fd'
  const count = Math.round((150 * w) / unit)
  for (let i = 0; i < count; i++) {
    const x = random() * w
    const y = random() * horizon
    ctx.globalAlpha = (0.25 + random() * 0.65) * (1 - (0.7 * y) / horizon)
    ctx.beginPath()
    ctx.arc(x, y, unit * (0.0011 + random() * 0.0014), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function disc(ctx: Ctx, sun: Sun, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2)
  ctx.fill()
}

function drawRidges(ctx: Ctx, colors: SceneryColors, placed: PlacedBands, sun: Sun | null, { w, h, seed }: SceneryFrame, unit: number) {
  const { ridges, bases, amp } = placed
  const last = ridges.length - 1
  const horizon = (Math.min(...ridges.map((r) => Math.min(...r))) + bases[0]) / 2
  if (colors.fogginess) {
    const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.05)
    colors.sky.forEach((color, i) => sky.addColorStop(i / (colors.sky.length - 1), color))
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
  }
  if (colors.stars) drawStars(ctx, w, horizon, unit, seed)
  if (sun) {
    if (colors.glow) {
      ctx.fillStyle = glowOf(ctx, colors.glow, sun, unit, colors.stars ? 0.45 : 0.8)
      ctx.fillRect(0, 0, w, h)
    }
    disc(ctx, sun, colors.disc)
  }
  ridges.forEach((ridge, i) => {
    const color = ramp(colors.bands, last ? i / last : 1)
    ctx.fillStyle = color
    if (colors.fogginess && i < last) {
      const mist = ctx.createLinearGradient(0, Math.min(...ridge), 0, bases[i] + amp * 0.12)
      mist.addColorStop(0.1, color)
      mist.addColorStop(1, mixHex(color, colors.fog, colors.fogginess * (1 - i / (last + 1)) ** 0.8))
      ctx.fillStyle = mist
    }
    fillUnder(ctx, ridge, w, h)
    if (!colors.fogginess) return
    if (sun) {
      const rim = mixHex(color, colors.disc, 0.75)
      ctx.strokeStyle = radial(ctx, sun, unit * (0.5 + 0.06 * i), [
        [0, withAlpha(rim, Math.max(0.2, 0.95 - 0.14 * i))],
        [1, withAlpha(rim, 0)],
      ])
      ctx.lineWidth = unit * 0.0028
      ridgePath(ctx, ridge, w)
      ctx.stroke()
      // Light spilling over the farthest range.
      if (i === 0 && colors.glow) {
        ctx.fillStyle = glowOf(ctx, colors.glow, sun, unit, 0.3)
        ctx.fillRect(0, 0, w, h)
      }
    }
  })
}

const ECHOES = 9

function drawLines(ctx: Ctx, colors: SceneryColors, placed: PlacedBands, sun: Sun | null, { w, h }: SceneryFrame, unit: number) {
  const { ridges, bases } = placed
  const last = ridges.length - 1
  if (sun) disc(ctx, sun, colors.lineDisc)
  ridges.forEach((ridge, i) => {
    const color = ramp(colors.lines, last ? i / last : 1)
    const gap = Math.max(i < last ? bases[i + 1] - bases[i] : 0, h * 0.045)
    ctx.fillStyle = colors.ground
    fillUnder(ctx, ridge, w, h)
    for (let k = 0; k < ECHOES; k++) {
      const flatten = (1 - k / ECHOES) ** 1.25
      ridgePath(ctx, ridge.map((y) => bases[i] + ((k * gap) / ECHOES) * 1.25 - (bases[i] - y) * flatten), w)
      ctx.strokeStyle = k ? mixHex(color, colors.ground, 0.18 + 0.07 * k) : color
      ctx.lineWidth = unit * (k ? 0.002 : 0.0051)
      ctx.stroke()
    }
  })
}

function circleOf({ w, h, safeZone, titleAside }: SceneryFrame, titleEnd: number, wide: number): Circle {
  if (titleAside) return { x: w * 0.3, y: h / 2, r: h * 0.41 }
  const bottom = h - (safeZone?.bottom ?? h * 0.03)
  return { x: w / 2, y: (titleEnd + bottom) / 2, r: Math.min(w * wide, (bottom - titleEnd) / 2) }
}

function drawWild(ctx: Ctx, style: WildStyle, look: Look, accent: string, data: SceneryData, frame: SceneryFrame, { titleEnd, unit }: ReturnType<typeof areaOf>) {
  if (style === 'planet') return drawPlanet(ctx, data, planetColors(look, accent), circleOf(frame, titleEnd, 0.45))
  if (style === 'cup') return drawCup(ctx, data, cupColors(look, accent), circleOf(frame, titleEnd, 0.41))
  const { w, h, safeZone, seed } = frame
  const bottom = h - (safeZone?.bottom ?? 0)
  const free = bottom - (safeZone?.top ?? 0)
  drawBeasts(ctx, data, beastColors(look, accent), { w, top: titleEnd + free * 0.07, foot: bottom - free * 0.19, bottom, unit, seed }, h)
}

// In frame pixels; the caller scales the context. `accent`: the style's own route colour. Without `data` only the ground is painted, never made-up mountains.
export function drawScenery(ctx: Ctx, look: Look, accent: string, data: SceneryData | null, frame: SceneryFrame) {
  const scenery = sceneryOf(look)
  const { w, h, seed } = frame
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  ctx.fillStyle = sceneryGround(look)
  ctx.fillRect(0, 0, w, h)
  const area = areaOf(frame, scenery.style)
  if (data && isWild(scenery.style)) drawWild(ctx, scenery.style, look, accent, data, frame, area)
  else if (data) {
    const colors = sceneryColors(look, accent)
    const placed = placeBands(data, area)
    const sun = scenery.disc ? sunOver(data, placed, w, area) : null
    ctx.lineJoin = 'round'
    if (scenery.style === 'lines') drawLines(ctx, colors, placed, sun, frame, area.unit)
    else {
      drawRidges(ctx, colors, placed, sun, frame, area.unit)
      const grain = ctx.createPattern(noiseTile(seed), 'repeat')
      if (grain) {
        ctx.globalAlpha = colors.fogginess ? 0.05 : 0.08
        ctx.fillStyle = grain
        ctx.fillRect(0, 0, w, h)
      }
    }
  }
  ctx.restore()
}
