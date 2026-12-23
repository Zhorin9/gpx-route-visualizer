import type { Point2D } from '../../utils/geometry'
import type { Country, Crossing, LonLat } from './geo'
import { inCountry } from './geo'
import { borderColors, haloColor, parkColors, type BorderSettings } from '../../core/model/borders'

// What is drawn over the map, in frame pixels: country names on both sides of a border, a stroke where the
// route crosses one, and the names of the parks it passes through.

export interface Park {
  name: string
  rings: LonLat[][]
}

export interface MarkLabel {
  // Steady across renders, for the offsets set by hand: `AA|BB:AA` by a border, `park:<name>` in a park.
  id: string
  text: string
  // The country across the border, for a name by one: two names of one country tell apart by it.
  beside?: string
  x: number
  y: number
  // Degrees, kept between -90 and 90 so the text never reads upside down.
  angle: number
  size: number
}

export interface MarkTick {
  x: number
  y: number
  angle: number
  length: number
}

export interface BorderMarks {
  labels: MarkLabel[]
  ticks: MarkTick[]
  parks: MarkLabel[]
}

export interface MarksInput {
  settings: BorderSettings
  // The countries in view.
  countries: Country[]
  visited: Set<string>
  crossings: Crossing[]
  route: LonLat[]
  parks: Park[]
  project: (p: LonLat) => Point2D
  width: number
  height: number
  // The slide's width: sizes are shares of it.
  unit: number
}

export const NO_MARKS: BorderMarks = { labels: [], ticks: [], parks: [] }

const LABEL_SHARE = 0.024
const TICK_SHARE = 0.04

const readable = (deg: number) => {
  let a = ((deg % 180) + 180) % 180
  if (a > 90) a -= 180
  return a
}

export function borderMarks(input: MarksInput): BorderMarks {
  const { settings, project, unit } = input
  const size = unit * LABEL_SHARE * (settings.nameLook.size / 100)
  const parkSize = unit * LABEL_SHARE * 0.85 * (settings.parkLabel.size / 100)
  const routePx = sampledRoute(input.route, 200).map(project)
  const centre = routePx.length ? mean(routePx) : { x: input.width / 2, y: input.height / 2 }
  const showsBorders = settings.level !== 'none'
  const moved = (l: MarkLabel): MarkLabel => {
    const o = settings.offsets[l.id]
    return o ? { ...l, x: l.x + o[0], y: l.y + o[1] } : l
  }
  return {
    labels: showsBorders && settings.names ? countryLabels(input, size, centre).map(moved) : [],
    ticks: showsBorders && settings.crossings ? crossingTicks(input) : [],
    parks: settings.parks && settings.parkNames ? parkLabels(input, parkSize, centre).map(moved) : [],
  }
}

function sampledRoute(route: LonLat[], most: number): LonLat[] {
  const step = Math.max(1, Math.ceil(route.length / most))
  return route.filter((_, i) => i % step === 0)
}

const mean = (pts: Point2D[]): Point2D => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length })

interface Projected {
  pts: Point2D[]
  // The border's direction at each point, as a unit vector.
  dirs: Point2D[]
}

// The rings' points on the frame, with points added along long edges so a straight border still has places
// for a name; only those within `box`.
function projectCountry(c: Country | Park, project: MarksInput['project'], box: { x0: number; y0: number; x1: number; y1: number }, step = Infinity): Projected {
  const out: Projected = { pts: [], dirs: [] }
  const inBox = (q: Point2D) => q.x >= box.x0 && q.x <= box.x1 && q.y >= box.y0 && q.y <= box.y1
  for (const ring of c.rings) {
    let prev: Point2D | null = null
    for (const p of ring) {
      const q = project(p)
      if (prev) {
        const dx = q.x - prev.x
        const dy = q.y - prev.y
        const len = Math.hypot(dx, dy)
        const dir = { x: dx / (len || 1), y: dy / (len || 1) }
        const n = Number.isFinite(step) ? Math.max(1, Math.ceil(len / step)) : 1
        for (let k = 0; k < n; k++) {
          const at = { x: prev.x + (dx * k) / n, y: prev.y + (dy * k) / n }
          if (inBox(at)) {
            out.pts.push(at)
            out.dirs.push(dir)
          }
        }
      }
      prev = q
    }
  }
  return out
}

function grid(pts: Point2D[], cell: number) {
  const cells = new Map<string, Point2D[]>()
  for (const p of pts) {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`
    const list = cells.get(key)
    if (list) list.push(p)
    else cells.set(key, [p])
  }
  return (q: Point2D) => {
    const cx = Math.floor(q.x / cell)
    const cy = Math.floor(q.y / cell)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of cells.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(p.x - q.x, p.y - q.y) < cell) return true
    return false
  }
}

// One pair of names per border between a visited country and a neighbour in view, at the point of that border
// nearest the route.
function countryLabels(input: MarksInput, size: number, centre: Point2D): MarkLabel[] {
  const { countries, visited, project, width, height, unit } = input
  const margin = size * 3
  const box = { x0: margin, y0: margin, x1: width - margin, y1: height - margin }
  const near = unit * 0.02
  const wide = { x0: -unit, y0: -unit, x1: width + unit, y1: height + unit }
  const projected = new Map(countries.map((c) => [c.code, projectCountry(c, project, wide, near / 2)]))
  const labels: MarkLabel[] = []
  const done = new Set<string>()
  // The names keep clear of the route and of its crossings.
  const routePx = sampledRoute(input.route, 300).map(project)
  const offRoute = (p: Point2D) => routePx.reduce((m, q) => Math.min(m, Math.hypot(q.x - p.x, q.y - p.y)), Infinity)
  const clear = size * 4
  for (const a of countries) {
    if (!visited.has(a.code)) continue
    const nearA = grid(projected.get(a.code)!.pts, near)
    const routeInA = sampledRoute(input.route, 80).find((p) => inCountry(a, p))
    if (!routeInA) continue
    const inside = project(routeInA)
    for (const b of countries) {
      const pair = [a.code, b.code].sort().join('|')
      if (b.code === a.code || done.has(pair)) continue
      const pb = projected.get(b.code)!
      let best = -1
      let bestDistance = Infinity
      pb.pts.forEach((p, k) => {
        if (p.x < box.x0 || p.x > box.x1 || p.y < box.y0 || p.y > box.y1 || !nearA(p) || offRoute(p) < clear) return
        const d = Math.hypot(p.x - centre.x, p.y - centre.y)
        if (d < bestDistance) {
          bestDistance = d
          best = k
        }
      })
      if (best < 0) continue
      done.add(pair)
      const v = pb.pts[best]
      const dx = pb.dirs[best].x
      const dy = pb.dirs[best].y
      // The normal points into the visited country.
      const side = Math.sign(dx * (inside.y - v.y) - dy * (inside.x - v.x)) || 1
      const nx = -dy * side
      const ny = dx * side
      const off = size * 1.3
      const angle = readable((Math.atan2(dy, dx) * 180) / Math.PI)
      labels.push({ id: `${pair}:${a.code}`, text: a.name, beside: b.name, x: v.x + nx * off, y: v.y + ny * off, angle, size })
      if (input.settings.nameWhich === 'neighbours' || visited.has(b.code)) labels.push({ id: `${pair}:${b.code}`, text: b.name, beside: a.name, x: v.x - nx * off, y: v.y - ny * off, angle, size })
    }
  }
  return labels
}

function crossingTicks(input: MarksInput): MarkTick[] {
  const { route, project, unit } = input
  return input.crossings.map((c) => {
    const p = project(c.at)
    const a = project(route[Math.max(0, c.index - 6)])
    const b = project(route[Math.min(route.length - 1, c.index + 5)])
    const along = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
    return { x: p.x, y: p.y, angle: along + 90, length: unit * TICK_SHARE }
  })
}

// The name inside the park, by its edge nearest the route.
function parkLabels(input: MarksInput, size: number, centre: Point2D): MarkLabel[] {
  const { parks, project, width, height } = input
  const margin = size * 4
  return parks.flatMap((park) => {
    const pts = projectCountry(park, project, { x0: margin, y0: margin, x1: width - margin, y1: height - margin }, size).pts
    if (!pts.length) return []
    const v = pts.reduce((a, b) => (Math.hypot(b.x - centre.x, b.y - centre.y) < Math.hypot(a.x - centre.x, a.y - centre.y) ? b : a))
    const dx = centre.x - v.x
    const dy = centre.y - v.y
    const len = Math.hypot(dx, dy) || 1
    return [{ id: `park:${park.name}`, text: park.name, x: v.x + (dx / len) * size * 1.4, y: v.y + (dy / len) * size * 1.4, angle: 0, size }]
  })
}

export interface TextLook {
  family: string
  weight: number
  italic: boolean
  upper: boolean
  fill: string
  halo: string | null
  // Letter spacing, as a share of the size.
  spacing: number
}

export interface MarksLook {
  line: string
  casing: string
  names: TextLook
  parks: TextLook
}

export const labelText = (l: MarkLabel, look: TextLook) => (look.upper ? l.text.toLocaleUpperCase() : l.text)
export const labelFont = (l: MarkLabel, look: TextLook, scale: number) => `${look.italic ? 'italic ' : ''}${look.weight} ${l.size * scale}px "${look.family}", sans-serif`

let measuring: CanvasRenderingContext2D | null = null

// The label's width and height in frame pixels, before its turn: the handle the hand drags it by.
export function labelBox(l: MarkLabel, look: TextLook): { w: number; h: number } {
  measuring ??= document.createElement('canvas').getContext('2d')
  if (!measuring) return { w: l.size * l.text.length * 0.6, h: l.size }
  measuring.font = labelFont(l, look, 1)
  const text = labelText(l, look)
  return { w: measuring.measureText(text).width + l.size * look.spacing * text.length, h: l.size * 1.2 }
}

// Drawn at `scale` device pixels per frame pixel.
export function drawBorderMarks(ctx: CanvasRenderingContext2D, marks: BorderMarks, look: MarksLook, scale: number) {
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const text = (l: MarkLabel, t: TextLook) => {
    ctx.save()
    ctx.translate(l.x * scale, l.y * scale)
    ctx.rotate((l.angle * Math.PI) / 180)
    ctx.font = labelFont(l, t, scale)
    ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${l.size * t.spacing * scale}px`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const s = labelText(l, t)
    if (t.halo) {
      ctx.strokeStyle = t.halo
      ctx.lineWidth = l.size * 0.24 * scale
      ctx.strokeText(s, 0, 0)
    }
    ctx.fillStyle = t.fill
    ctx.fillText(s, 0, 0)
    ctx.restore()
  }
  for (const l of marks.labels) text(l, look.names)
  for (const l of marks.parks) text(l, look.parks)
  for (const t of marks.ticks) {
    const rad = (t.angle * Math.PI) / 180
    const dx = (Math.cos(rad) * t.length * scale) / 2
    const dy = (Math.sin(rad) * t.length * scale) / 2
    for (const [color, width] of [
      [look.casing, t.length * 0.32],
      [look.line, t.length * 0.13],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width * scale
      ctx.beginPath()
      ctx.moveTo(t.x * scale - dx, t.y * scale - dy)
      ctx.lineTo(t.x * scale + dx, t.y * scale + dy)
      ctx.stroke()
    }
  }
  ctx.restore()
}

// The looks of the names from the settings, the ground and the card style's fonts.
export function marksLook(b: BorderSettings, lightGround: boolean, fonts: { data: string; title: string }): MarksLook {
  const { line, casing } = borderColors(b, lightGround)
  const park = parkColors(b, lightGround).line
  const textLook = (l: BorderSettings['nameLook'], auto: string, family: string, weight: number, spacing: number): TextLook => {
    const fill = l.color ?? auto
    return { family: l.font ?? family, weight, italic: l.italic, upper: l.case === 'upper', fill, halo: haloColor(l.halo, fill), spacing: l.case === 'upper' ? spacing : 0.02 }
  }
  return {
    line,
    casing,
    names: textLook(b.nameLook, line, fonts.data, 600, 0.22),
    parks: textLook(b.parkLabel, park, fonts.title, 500, 0.08),
  }
}
