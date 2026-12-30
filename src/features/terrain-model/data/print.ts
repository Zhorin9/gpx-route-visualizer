import { newCanvas } from '../../../utils/image'
import { ensureFontLoaded } from '../../../utils/fonts'
import { tilesOf } from '../../map/terrain/heights'
import type { TileLayers } from '../../map/sketch/tiles'
import { TerrainModelError } from '../types'
import { beltOf } from './belt'
import { toModel } from './block'
import { MAP_TILES, tileRect, tileZoom, vectorTile, type Land } from './land'

const FONT = 'Lora'
const INK = '#5d4230'
// Of the sheet's height, kept free of names for the title.
const TITLE_PART = 0.145
const MOST_NAMES = 26
// In units of the model.
const SIZES: Record<string, number> = { city: 0.033, town: 0.025, village: 0.0168, suburb: 0.0168 }
const FRAME = 0.033
const SCALE = 0.0095
const PIECE = 0.082
const TITLE = 0.13
// Ends of a ride this close, next to its own size, make it a loop.
const LOOP = 0.3
const OFF_LAND = 0.07

type Ctx = CanvasRenderingContext2D

interface Name {
  x: number
  y: number
  text: string
  kind: string
  rank: number
}

// The sheet's ink on white, as it goes over the paper: whatever a printer would print.
async function draw(land: Land, longer: number): Promise<HTMLCanvasElement> {
  const { block } = land
  const belt = beltOf(land)
  const [w, h] = [Math.round(longer * block.hx), Math.round(longer * block.hz)]
  const { canvas, ctx } = newCanvas(w, h)
  if (!ctx) throw new Error('no canvas')
  const unit = longer / 2
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.lineCap = ctx.lineJoin = 'round'
  const zoom = tileZoom(block, ...MAP_TILES)
  const n = 2 ** zoom
  const [tiles] = await Promise.all([Promise.all(tilesOf(tileRect(block, zoom)).map(async (at) => ({ at, tile: await vectorTile(at) }))), ensureFontLoaded(FONT)]).catch((cause) => {
    throw new TerrainModelError('network', { cause })
  })
  const names: Name[] = []
  for (const { at, tile } of tiles) {
    const place = (px: number, py: number): [number, number] => {
      const [x, z] = toModel(block, (at.x + px) / n, (at.y + py) / n)
      return [(x + block.hx) * unit, (z + block.hz) * unit]
    }
    drawTile(ctx, tile, place, unit)
    names.push(...namesOf(tile, place))
  }
  const written = new Set(land.towns.map((t) => t.name))
  const free = (box: Box) =>
    box[0] > unit * 0.08 && box[2] < w - unit * 0.08 && box[1] > unit * 0.08 && box[3] < h * (1 - TITLE_PART) && [0, 0.5, 1].every((k) => belt.depth((box[0] + (box[2] - box[0]) * k) / unit - block.hx, (box[1] + box[3]) / 2 / unit - block.hz) < -OFF_LAND)
  writeNames(ctx, names, unit, written, free)
  drawFrame(ctx, w, h, unit)
  return canvas
}

function drawTile(ctx: Ctx, tile: TileLayers, place: (px: number, py: number) => [number, number], unit: number) {
  ctx.save()
  const [[left, top], [right, bottom]] = [place(0, 0), place(1, 1)]
  ctx.beginPath()
  ctx.rect(left, top, right - left, bottom - top)
  ctx.clip()
  const each = (name: string, wanted: (kind: string, p: Record<string, unknown>) => boolean, paint: (kind: string) => void) => {
    const layer = tile.layers[name]
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const feature = layer.feature(i)
      const kind = String(feature.properties.class)
      if (!wanted(kind, feature.properties)) continue
      ctx.beginPath()
      for (const ring of feature.loadGeometry()) ring.forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](...place(p.x / layer.extent, p.y / layer.extent)))
      paint(kind)
    }
  }
  const stroke = (colour: string, width: number) => {
    ctx.strokeStyle = colour
    ctx.lineWidth = width * unit
    ctx.stroke()
  }
  const fill = (colour: string) => () => {
    ctx.fillStyle = colour
    ctx.fill('evenodd')
  }
  const above = (p: Record<string, unknown>) => p.brunnel !== 'tunnel'
  each('landcover', (kind) => kind === 'wood' || kind === 'forest', fill('rgba(112, 118, 64, 0.17)'))
  each('landuse', (kind) => ['residential', 'suburb', 'commercial'].includes(kind), fill('rgba(150, 92, 62, 0.14)'))
  each('waterway', (_, p) => above(p), (kind) => stroke('rgba(74, 116, 124, 0.75)', kind === 'river' ? 0.0021 : 0.0011))
  each('transportation', (kind, p) => ['rail', 'motorway', 'trunk', 'primary', 'secondary', 'tertiary'].includes(kind) && above(p), (kind) => {
    if (kind === 'rail') {
      stroke('rgba(70, 50, 38, 0.55)', 0.0009)
      ctx.setLineDash([0.0011 * unit, 0.0054 * unit])
      stroke('rgba(70, 50, 38, 0.55)', 0.0036)
      return ctx.setLineDash([])
    }
    const [great, middle] = [kind === 'motorway' || kind === 'trunk', kind === 'primary' || kind === 'secondary']
    stroke('rgba(93, 66, 48, 0.72)', great ? 0.0032 : middle ? 0.0021 : 0.0009)
    if (great || middle) stroke(great ? '#efc79e' : '#fff6e6', great ? 0.0018 : 0.0011)
  })
  ctx.restore()
}

function namesOf(tile: TileLayers, place: (px: number, py: number) => [number, number]): Name[] {
  const layer = tile.layers.place
  return Array.from({ length: layer?.length ?? 0 }, (_, i) => layer.feature(i)).flatMap((feature) => {
    const p = feature.properties
    const at = feature.loadGeometry()[0]?.[0]
    const text = p['name:pl'] ?? p.name
    // A tile also holds the names just over its border.
    if (!at || typeof text !== 'string' || !text || !(String(p.class) in SIZES) || at.x < 0 || at.y < 0 || at.x >= layer.extent || at.y >= layer.extent) return []
    const [x, y] = place(at.x / layer.extent, at.y / layer.extent)
    return [{ x, y, text, kind: String(p.class), rank: Number(p.rank) || 99 }]
  })
}

type Box = [left: number, top: number, right: number, bottom: number]

function writeNames(ctx: Ctx, names: Name[], unit: number, written: Set<string>, free: (box: Box) => boolean) {
  const kinds = Object.keys(SIZES)
  names.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.rank - b.rank || a.text.localeCompare(b.text))
  const boxes: Box[] = []
  const gap = 0.013 * unit
  for (const { x, y, text, kind } of names) {
    if (boxes.length >= MOST_NAMES) return
    if (written.has(text)) continue
    const size = SIZES[kind] * unit
    ctx.font = `${kind === 'city' || kind === 'town' ? '' : 'italic '}600 ${size}px "${FONT}"`
    const box: Box = [x - size * 0.2, y - size * 0.8, x + size * 0.4 + ctx.measureText(text).width, y + size * 0.55]
    if (!free(box) || boxes.some((b) => box[0] < b[2] + gap && box[2] > b[0] - gap && box[1] < b[3] + gap && box[3] > b[1] - gap)) continue
    boxes.push(box)
    written.add(text)
    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.arc(x, y, size / 8, 0, 7)
    ctx.fill()
    halo(ctx, text, x + size * 0.34, y + size * 0.3, size * 0.22)
  }
}

// The lines of the map stop short of the letters.
function halo(ctx: Ctx, text: string, x: number, y: number, wide: number) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
  ctx.lineWidth = wide
  ctx.strokeText(text, x, y)
  ctx.fillStyle = INK
  ctx.fillText(text, x, y)
}

function drawFrame(ctx: Ctx, w: number, h: number, unit: number) {
  const [out, wide] = [FRAME * unit, SCALE * unit]
  ctx.strokeStyle = ctx.fillStyle = INK
  ctx.globalAlpha = 0.85
  ctx.lineJoin = 'miter'
  const box = (off: number, line: number) => {
    ctx.lineWidth = line * unit
    ctx.strokeRect(off, off, w - 2 * off, h - 2 * off)
  }
  box(out, 0.0018)
  box(out + wide, 0.0018)
  box(out - 0.0086 * unit, 0.004)
  const pieces = (length: number, at: (from: number, long: number) => void) => {
    const count = 2 * Math.round((length - 2 * out) / (PIECE * unit) / 2) + 1
    const long = (length - 2 * out) / count
    for (let i = 1; i < count; i += 2) at(out + i * long, long)
  }
  pieces(w, (x, long) => [out, h - out - wide].forEach((y) => ctx.fillRect(x, y, long, wide)))
  pieces(h, (y, long) => [out, w - out - wide].forEach((x) => ctx.fillRect(x, y, wide, long)))
  ctx.globalAlpha = 1
}

const jobs = new WeakMap<Land, Promise<void>>()

// Prints the land's sheet, once; one that didn't come is asked for again next time.
export function addPrint(land: Land, longer: number): Promise<void> {
  const known = jobs.get(land)
  if (known) return known
  const job = draw(land, longer).then((canvas) => void (land.print = canvas))
  jobs.set(land, job)
  job.catch(() => jobs.delete(land))
  return job
}

// Where a ride leads: from one place to another, or for a loop the greatest place on it.
export function rideTitle({ towns, ends, line }: Pick<Land, 'towns' | 'ends' | 'line'>): string {
  if (!ends) return ''
  const [first, last] = ends
  const size = [0, 1].map((from) => {
    const all = line.filter((_, i) => i % 2 === from)
    return all.reduce((a, b) => Math.max(a, b)) - all.reduce((a, b) => Math.min(a, b))
  })
  if (Math.hypot(line[0] - line[line.length - 2], line[1] - line[line.length - 1]) < LOOP * Math.max(...size)) return towns.length ? towns.reduce((a, b) => (b.order < a.order ? b : a)).name : first
  return first === last ? first : `${first} – ${last}`
}

export function withTitle(print: HTMLCanvasElement, title: string, unit: number): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas(print.width, print.height)
  if (!ctx) throw new Error('no canvas')
  ctx.drawImage(print, 0, 0)
  const text = title.replace(/\s+/g, ' ').trim().toLocaleUpperCase()
  if (!text) return canvas
  const [left, most] = [0.09 * unit, print.width - 0.36 * unit]
  const font = (size: number) => {
    ctx.font = `600 ${size}px "${FONT}"`
    ctx.letterSpacing = `${size * 0.08}px`
  }
  font(TITLE * unit)
  font(TITLE * unit * Math.min(1, most / ctx.measureText(text).width))
  ctx.lineJoin = 'round'
  halo(ctx, text, left, print.height - 0.1 * unit, 0.03 * unit)
  return canvas
}
