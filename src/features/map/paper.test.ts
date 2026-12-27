import { describe, expect, it } from 'vitest'
import { DEFAULT_MAP } from '../../core/model/map'
import { mapColors } from '../../core/model/mapColors'
import { useAppStore } from '../../store/useAppStore'
import { IDENTITY_TRANSFORM } from '../../store/defaults'
import { INITIAL_DOCUMENT } from '../../store/document'
import { blurred, covers, readTerrarium, tileCount } from './terrain/heights'
import { paperArea } from './paper/area'
import { contourRings, ringArea } from './paper/contours'
import { thinned } from './paper/cut'
import { rampColor } from './paper/draw'
import { blurRadius, layerLevels, MIN_STEP } from './paper/levels'
import { pickPeaks } from './paper/names'
import { creditFor } from './model/styles'

const sorted = (values: number[]) => Float32Array.from(values).sort()
const mountains = sorted(Array.from({ length: 5000 }, (_, i) => 700 + 1700 * (i / 5000) ** 2))

describe('sheet levels', () => {
  it('rise by at least the smallest step, inside the range of heights', () => {
    for (const layers of [4, 11, 16]) {
      const levels = layerLevels(mountains, layers)
      expect(levels).toHaveLength(layers)
      levels.reduce((before, level) => {
        expect(level - before).toBeGreaterThanOrEqual(MIN_STEP - 1e-3)
        return level
      }, mountains[0])
      expect(levels[levels.length - 1]).toBeLessThan(mountains[mountains.length - 1])
    }
  })

  it('leave flat ground uncut and give low country fewer sheets', () => {
    expect(layerLevels([], 11)).toEqual([])
    expect(layerLevels(new Float32Array(100).fill(120), 11)).toEqual([])
    expect(layerLevels(sorted([100, 102, 103, 104]), 11)).toEqual([])
    const plain = layerLevels(sorted(Array.from({ length: 500 }, (_, i) => 90 + (i / 500) * 40)), 11)
    expect(plain.length).toBeGreaterThan(0)
    expect(plain.length).toBeLessThan(6)
    expect(plain.every(Number.isFinite)).toBe(true)
  })

  it('smooth low relief more than mountains', () => {
    expect(blurRadius(layerLevels(mountains, 11))).toBeLessThan(blurRadius([100, 106, 112]))
    expect(blurRadius([])).toBeGreaterThan(0)
  })
})

describe('contours', () => {
  // A cone with a crater: an outline and a hole.
  const at = (x: number, y: number) => {
    const d = Math.hypot(x - 20, y - 20)
    return d < 6 ? 40 : 100 - d * 4
  }
  const grid = (x0: number, y0: number, cols: number, rows: number) => Float32Array.from({ length: cols * rows }, (_, i) => at(x0 + (i % cols), y0 + Math.floor(i / cols)))

  it('close every ring and wind holes the other way', () => {
    const rings = contourRings(grid(0, 0, 40, 40), 40, 40, 50)
    expect(rings).toHaveLength(2)
    const areas = rings.map(ringArea).sort((a, b) => Math.abs(b) - Math.abs(a))
    expect(Math.abs(areas[0])).toBeCloseTo(Math.PI * 12.5 ** 2, -1.3)
    expect(Math.sign(areas[0])).toBe(-Math.sign(areas[1]))
  })

  it('are closed at the edge of the ground, and none on level ground', () => {
    const whole = contourRings(new Float32Array(100).fill(5), 10, 10, 1)
    expect(whole).toHaveLength(1)
    expect(whole[0].every(Number.isFinite)).toBe(true)
    expect(contourRings(new Float32Array(100).fill(5), 10, 10, 5)).toEqual([])
  })

  it('give the same points for the same place in a larger area', () => {
    const points = (rings: Float32Array[], x0: number, y0: number) => new Set(rings.flatMap((r) => Array.from({ length: r.length / 2 }, (_, i) => `${(r[i * 2] + x0).toFixed(3)},${(r[i * 2 + 1] + y0).toFixed(3)}`)))
    const small = points(contourRings(grid(4, 4, 32, 32), 32, 32, 50), 4, 4)
    expect(small).toEqual(points(contourRings(grid(0, 0, 40, 40), 40, 40, 50), 0, 0))
    // Areas start at whole tiles, an even number of cells apart.
    const thin = (x0: number, side: number) => points(contourRings(grid(x0, x0, side, side), side, side, 50).map(thinned), x0, x0)
    expect(thin(4, 32)).toEqual(thin(0, 40))
    expect(thin(0, 40).size).toBeLessThan(small.size * 0.7)
  })
})

describe('terrain', () => {
  it('reads Terrarium colours as metres', () => {
    expect([...readTerrarium([128, 0, 0, 255, 137, 196, 128, 255])]).toEqual([0, 2500.5])
  })

  it('blurs level ground to itself', () => {
    expect([...blurred(new Float32Array(30).fill(7), 6, 5, 2)].every((v) => Math.abs(v - 7) < 1e-4)).toBe(true)
  })
})

describe('ground area', () => {
  const fit = { scale: 2_000_000, x0: 0.555, y0: 0.34 }

  it('reaches past the frame, and a small move stays on it', () => {
    const { needed, wanted } = paperArea(fit, IDENTITY_TRANSFORM, 1080, 1350, 200)
    expect(covers(wanted, needed)).toBe(true)
    expect(covers(wanted, paperArea(fit, { ...IDENTITY_TRANSFORM, x: 100, y: -100 }, 1080, 1350, 200).needed)).toBe(true)
  })

  it('stays within the tile budget for a long carousel, a turned and an enlarged route', () => {
    const views = [
      [IDENTITY_TRANSFORM, 20],
      [{ x: 900, y: -300, scaleX: 3, scaleY: 3, rotation: 40 }, 1],
      [{ x: 500, y: 600, scaleX: 0.05, scaleY: 0.05, rotation: 0 }, 1],
    ] as const
    for (const [view, slides] of views) expect(tileCount(paperArea(fit, view, 1080 * slides, 1350, 200).wanted)).toBeLessThanOrEqual(48)
  })
})

describe('summits', () => {
  const peak = (name: string, ele: number, x: number, y: number) => ({ name, ele, x, y })

  it('takes the highest, apart from each other and off the route', () => {
    const peaks = [peak('Niski', 900, 300, 500), peak('Wysoki', 2000, 320, 520), peak('Na trasie', 1900, 700, 900), peak('Przy brzegu', 2500, 5, 600)]
    expect(pickPeaks(peaks, [{ x: 700, y: 866 }], 1080, 1, 1350, 1).map((p) => p.name)).toEqual(['Wysoki'])
  })

  it('never lays one strip over another', () => {
    const peaks = [peak('Mięguszowiecki Szczyt Wielki', 2438, 600, 900), peak('Żabi Szczyt Wyżni', 2263, 850, 890), peak('Rysy', 2501, 700, 500)]
    expect(pickPeaks(peaks, [], 1080, 1, 1350, 1).map((p) => p.name)).toEqual(['Rysy', 'Mięguszowiecki Szczyt Wielki'])
  })

  it('does not depend on the order of the tiles', () => {
    const peaks = Array.from({ length: 30 }, (_, i) => peak(`P${i}`, 1000 + (i % 5) * 100, 80 + ((i * 137) % 900), 250 + ((i * 211) % 800)))
    expect(pickPeaks([...peaks].reverse(), [], 1080, 1, 1350, 1)).toEqual(pickPeaks(peaks, [], 1080, 1, 1350, 1))
  })
})

describe('paper look', () => {
  it('runs from the first colour to the last', () => {
    expect([0, 0.5, 1, 2].map((t) => rampColor(['#000000', '#ffffff'], t))).toEqual(['#000000', '#808080', '#ffffff', '#ffffff'])
  })

  it('credits the map and the terrain, and has colours of its own', () => {
    expect(creditFor({ ...DEFAULT_MAP, kind: 'paper' })).toMatch(/OpenStreetMap.*Terrarium/)
    expect(mapColors({ ...DEFAULT_MAP, kind: 'paper', styleId: 'blueprint' })?.land).not.toBe(mapColors({ ...DEFAULT_MAP, styleId: 'blueprint' })?.land)
  })

  it('brings the red thread, keeps a colour picked on it, and gives the ink back', () => {
    const get = useAppStore.getState
    const start = () => {
      useAppStore.setState({ ...structuredClone(INITIAL_DOCUMENT), past: [], future: [] })
      get().showMapBackground()
      get().updateMap({ kind: 'paper' })
    }
    start()
    expect(get().routeStyle.color).toBe('#d5381f')
    get().updateMap({ kind: 'tiles' })
    expect(get().routeStyle.color).toBe(get().statsStyle.color)
    start()
    get().updateRouteStyle({ color: '#123456' })
    get().updateMap({ paper: { palette: 'dusk', layers: 8, names: true } })
    expect(get().routeStyle.color).toBe('#123456')
  })
})
