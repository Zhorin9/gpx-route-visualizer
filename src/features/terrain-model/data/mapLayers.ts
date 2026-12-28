import type { TileLayers } from '../../map/sketch/tiles'

export interface Paper {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  perUnit: number
  at: (x: number, z: number) => [number, number]
}

const BUILT_UP = new Set(['residential', 'industrial', 'commercial', 'retail', 'railway', 'suburb', 'neighbourhood', 'quarter'])
const ROAD_WIDTH = 0.0058
const RIVER_WIDTH = 0.0135
const STREAM_WIDTH = 0.0048
// Narrower water than this is a stream, whatever the map calls it.
const RIVER_FROM_METRES = 25
// On a wide block only the greatest roads stay, or they would cover it like a net.
const ROADS_BY_SIZE: [maxMetresPerUnit: number, classes: string[]][] = [
  [20_000, ['motorway', 'trunk', 'primary', 'secondary']],
  [60_000, ['motorway', 'trunk', 'primary']],
  [Infinity, ['motorway', 'trunk']],
]

// Past this only the greatest rivers belong on the block; tiles of a lower zoom hold just those.
export const WIDE_BLOCK = 25_000

type Place = (px: number, py: number) => [number, number]
type Wanted = (p: Record<string, unknown>) => boolean

const above = (p: Record<string, unknown>) => p.brunnel !== 'tunnel'

function drawer(tile: TileLayers, place: Place) {
  return (paper: Paper, name: string, colour: string, wanted: Wanted, width?: number) => {
    const layer = tile.layers[name]
    if (!layer) return
    const { ctx } = paper
    const at = (x: number, y: number) => paper.at(...place(x / layer.extent, y / layer.extent))
    const [left, top] = at(0, 0)
    const [right, bottom] = at(layer.extent, layer.extent)
    ctx.save()
    // Tiles overlap a little, and colours here add up.
    ctx.beginPath()
    ctx.rect(left, top, right - left, bottom - top)
    ctx.clip()
    ctx.strokeStyle = ctx.fillStyle = colour
    if (width) ctx.lineWidth = Math.max(1.5, width * paper.perUnit)
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      if (!wanted(feature.properties)) continue
      ctx.beginPath()
      for (const ring of feature.loadGeometry()) ring.forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](...at(p.x, p.y)))
      if (width) ctx.stroke()
      else ctx.fill('evenodd')
    }
    ctx.restore()
  }
}

const isRiver = (p: Record<string, unknown>) => p.class === 'river' && above(p)

type Ring = readonly { x: number; y: number }[]

export function inside(rings: readonly Ring[], x: number, y: number) {
  let odd = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = [ring[i], ring[j]]
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd
    }
  }
  return odd
}

// The names of rivers that are truly wide for most of their length. The map calls a brook and the Vistula alike,
// but only wide water also has its banks drawn. Nameless ones never count.
export function wideRivers(tiles: readonly TileLayers[], metresPerTile: number): Set<string> {
  const lengths = new Map<string, { all: number; wide: number }>()
  for (const { layers } of tiles) {
    const { waterway, water } = layers
    if (!waterway || !water) continue
    const banks = Array.from({ length: water.length }, (_, i) => water.feature(i))
      .filter((f) => above(f.properties))
      .map((f) => f.loadGeometry())
    const half = ((RIVER_FROM_METRES / 2) * water.extent) / metresPerTile
    const scale = water.extent / waterway.extent
    const wet = (x: number, y: number) => banks.some((rings) => inside(rings, x, y))
    for (let i = 0; i < waterway.length; i++) {
      const feature = waterway.feature(i)
      const name = feature.properties.name
      if (!isRiver(feature.properties) || typeof name !== 'string') continue
      const sum = lengths.get(name) ?? { all: 0, wide: 0 }
      lengths.set(name, sum)
      for (const ring of feature.loadGeometry()) {
        for (let k = 1; k < ring.length; k++) {
          const [a, b] = [ring[k - 1], ring[k]]
          const length = Math.hypot(b.x - a.x, b.y - a.y)
          if (!length) continue
          const [x, y] = [((a.x + b.x) / 2) * scale, ((a.y + b.y) / 2) * scale]
          const [dx, dy] = [(-(b.y - a.y) / length) * half, ((b.x - a.x) / length) * half]
          sum.all += length
          if (wet(x + dx, y + dy) && wet(x - dx, y - dy)) sum.wide += length
        }
      }
    }
  }
  return new Set([...lengths].filter(([, { all, wide }]) => wide > all / 2).map(([name]) => name))
}

export function drawRivers(tile: TileLayers, place: Place, to: { main: Paper; streams: Paper }, wide: (p: Record<string, unknown>) => boolean) {
  const draw = drawer(tile, place)
  draw(to.main, 'waterway', '#0f0', (p) => isRiver(p) && wide(p), RIVER_WIDTH)
  draw(to.streams, 'waterway', '#f00', (p) => isRiver(p) && !wide(p), STREAM_WIDTH)
}

export function drawTile(tile: TileLayers, place: Place, to: { main: Paper; bare: Paper; ways: Paper }, metresPerUnit: number) {
  const roads = ROADS_BY_SIZE.find(([max]) => metresPerUnit <= max)![1]
  const draw = drawer(tile, place)
  draw(to.main, 'landcover', '#f00', (p) => p.class === 'wood' || p.class === 'forest')
  draw(to.main, 'landuse', '#00f', (p) => BUILT_UP.has(String(p.class)))
  draw(to.main, 'water', '#0f0', (p) => p.class !== 'swimming_pool' && above(p))
  draw(to.bare, 'landcover', '#f00', (p) => p.class === 'rock' || p.class === 'sand' || p.class === 'ice')
  draw(to.ways, 'landcover', '#00f', (p) => p.class === 'ice')
  draw(to.ways, 'transportation', '#f00', (p) => roads.includes(String(p.class)) && !p.ramp && above(p), ROAD_WIDTH)
}
