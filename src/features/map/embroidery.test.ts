// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { cellSize, coveredCells } from '../../core/canvas/crossStitch'
import { FORMATS } from '../../core/formats/registry'
import { DEFAULT_EMBROIDERY, EMBROIDERY_LOOKS, flowerRadius, hoopClearance, RING, SCREW } from '../../core/model/embroidery'
import { DEFAULT_MAP, embroideryOf } from '../../core/model/map'
import { mapColors } from '../../core/model/mapColors'
import { finishColor, styleColoring } from '../../core/route/coloring'
import { chainLoops } from '../../core/route/chain'
import { IDENTITY_TRANSFORM } from '../../store/defaults'
import { projectTrack, routeCircle, trackFit } from '../../store/derived'
import { INITIAL_DOCUMENT } from '../../store/document'
import { useAppStore } from '../../store/useAppStore'
import type { GpxTrack, RoutePart } from '../../types'
import type { Pt } from '../../utils/pen'
import { hoopOf } from './embroidery/frame'
import { fetchInTime } from './fetchInTime'
import { embroideryLayout, walk, type LayoutInput } from './embroidery/layout'
import { creditFor } from './model/styles'
import type { SketchScene } from './sketch/scatter'

const { linen, navy } = EMBROIDERY_LOOKS
const get = useAppStore.getState

describe('the colours of an embroidery', () => {
  const colors = () => ({ route: get().routeStyle.color, title: get().texts.find((t) => t.role === 'title')?.color })
  const start = () => {
    useAppStore.setState({ ...structuredClone(INITIAL_DOCUMENT), past: [], future: [] })
    get().showMapBackground()
    const id = get().addText('text')
    useAppStore.setState((s) => ({ texts: s.texts.map((t) => (t.id === id ? { ...t, role: 'title', color: '#345678' } : t)) }))
    get().updateRouteStyle({ color: '#228844' })
    return id
  }
  const own = { route: '#228844', title: '#345678' }

  it('come with it and go with it, leaving nothing behind', () => {
    start()
    get().updateMap({ kind: 'embroidery' })
    expect(colors()).toEqual({ route: linen.route, title: linen.title })
    get().updateMap({ embroidery: { ...embroideryOf(get().map), palette: 'navy' } })
    expect(colors()).toEqual({ route: navy.route, title: navy.title })
    get().updateMap({ embroidery: { ...embroideryOf(get().map), palette: 'linen' } })
    get().updateMap({ kind: 'tiles' })
    expect(colors()).toEqual(own)
    expect(embroideryOf(get().map).kept).toBeUndefined()
  })

  it('go also when the map gives way to another background', () => {
    start()
    get().updateMap({ kind: 'embroidery' })
    get().updateBackground({ bgKind: 'color' })
    expect(colors()).not.toMatchObject({ route: linen.route })
    expect(colors().title).not.toBe(linen.title)
  })

  it('are undone in one step with the map', () => {
    start()
    get().updateMap({ kind: 'embroidery' })
    get().undo()
    expect(get().map.kind).not.toBe('embroidery')
    expect(colors()).toEqual(own)
    get().redo()
    expect(colors()).toEqual({ route: linen.route, title: linen.title })
  })

  it('leave alone what was picked on the embroidery', () => {
    const id = start()
    get().updateMap({ kind: 'embroidery' })
    get().updateRouteStyle({ color: '#112233' })
    get().updateText(id, { color: '#445566' })
    get().updateMap({ embroidery: { ...embroideryOf(get().map), palette: 'redwork' } })
    get().updateMap({ kind: 'tiles' })
    expect(colors()).toEqual({ route: '#112233', title: '#445566' })
  })

  it('give way to the thread of the paper mountains, and take over from it', () => {
    start()
    get().updateMap({ kind: 'paper' })
    const onPaper = colors()
    get().updateMap({ kind: 'embroidery' })
    expect(colors().route).toBe(linen.route)
    get().updateMap({ kind: 'paper' })
    expect(colors()).toEqual(onPaper)
  })

  it('are taken by the title of a route loaded meanwhile, whose ink returns afterwards', async () => {
    start()
    get().updateMap({ kind: 'embroidery' })
    const gpx = '<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Nowa</name><trkseg><trkpt lat="49" lon="20"></trkpt><trkpt lat="49.1" lon="20.1"></trkpt></trkseg></trk></gpx>'
    await get().loadGpxFile(new File([gpx], 'nowa.gpx'))
    expect(get().texts.find((t) => t.role === 'title')).toMatchObject({ text: 'Nowa', color: linen.title })
    get().updateMap({ kind: 'tiles' })
    expect(colors().title).not.toBe(linen.title)
  })

  it('a document without one opens with the defaults', () => {
    expect(embroideryOf(DEFAULT_MAP)).toEqual(DEFAULT_EMBROIDERY)
    expect(DEFAULT_MAP).not.toHaveProperty('embroidery')
    expect(creditFor({ ...DEFAULT_MAP, kind: 'embroidery' })).toMatch(/OpenStreetMap.*Terrarium/)
    expect(mapColors({ ...DEFAULT_MAP, kind: 'embroidery' })?.land).toBeDefined()
  })
})

describe('the hoop', () => {
  const track = (dLat: number, dLon: number) =>
    ({ points: Array.from({ length: 80 }, (_, i) => ({ lat: 49.2 + dLat * (i / 80), lon: 20 + dLon * Math.sin(i / 9), ele: 0, time: null })) }) as unknown as GpxTrack

  it('holds the whole route with its flowers, and stays on the card, in every format', () => {
    for (const { w, h } of Object.values(FORMATS))
      for (const t of [track(0.1, 0.1), track(0.3, 0.01), track(0.01, 0.4)]) {
        const box = [w, h, h * 0.25, 0, hoopClearance(5)] as const
        const fit = trackFit(t, ...box)!
        const flat = projectTrack(t, ...box, 0)!
        const hoop = hoopOf(routeCircle(t.points, fit), IDENTITY_TRANSFORM, 5)
        for (let i = 0; i < flat.length; i += 2) expect(Math.hypot(flat[i] - hoop.x, flat[i + 1] - hoop.y) + flowerRadius(5)).toBeLessThan(hoop.r)
        expect(hoop.x - hoop.r - RING).toBeGreaterThanOrEqual(0)
        expect(hoop.x + hoop.r + RING).toBeLessThanOrEqual(w)
        expect(hoop.y - hoop.r - RING - SCREW).toBeGreaterThanOrEqual(h * 0.25 - 1)
        expect(hoop.y + hoop.r + RING).toBeLessThanOrEqual(h)
      }
  })

  it('fills most of an upright card and stands in its middle', () => {
    for (const key of ['4:5', '9:16'] as const) {
      const { w, h, safeZone } = FORMATS[key]
      for (const t of [track(0.1, 0.1), track(0.3, 0.01), track(0.01, 0.4)]) {
        const fit = trackFit(t, w, h, 380, safeZone?.bottom ?? 0, hoopClearance(5))!
        const hoop = hoopOf(routeCircle(t.points, fit), IDENTITY_TRANSFORM, 5)
        expect(hoop.x).toBeCloseTo(w / 2, 3)
        expect((hoop.r + RING) * 2).toBeGreaterThan(w * 0.8)
      }
    }
  })

  it('goes with the route when it is moved and scaled', () => {
    const at = hoopOf({ x: 100, y: 50, r: 200 }, { x: 30, y: 40, scaleX: 2, scaleY: 2, rotation: 0 }, 5)
    expect(at).toEqual({ x: 230, y: 140, r: 400 + hoopClearance(5) })
  })
})

describe('the sewn country', () => {
  const square: Pt[] = [[0, 0], [900, 0], [900, 900], [0, 900], [0, 0]]
  const lake: Pt[] = [[600, 600], [700, 600], [700, 680], [600, 680], [600, 600]]
  const peak = (x: number, y: number, size: number) => ({ at: [x, y], size, seed: x }) as unknown as SketchScene['peaks'][number]
  const scene: SketchScene = {
    area: { x0: 0, y0: 0, x1: 900, y1: 900 },
    peaks: [peak(600, 200, 90), peak(630, 210, 60), peak(200, 210, 60), peak(450, 450, 90)],
    trees: [],
    wood: [[square]],
    lakes: [{ rings: [lake], shores: [lake] }],
    sea: { water: [], shores: [] },
    streams: [[[50, 700], [500, 800]]],
    summits: [],
    tint: null,
  }
  const route: Pt[] = [[0, 0], [900, 900]]
  const input: LayoutInput = { scene, rivers: [], route, turn: { scaleX: 1, scaleY: 1, rotation: 0 }, area: { x0: 0, y0: 0, x1: 960, y1: 960 }, routeHalf: 8, seed: 5 }
  const layout = embroideryLayout(input)
  const of = (thread: string) => layout.filter((m) => m.stitches.some((s) => s.thread === thread))

  it('is the same every time, and sewn otherwise for another route', () => {
    expect(embroideryLayout(input)).toEqual(layout)
    expect(embroideryLayout({ ...input, seed: 6 })).not.toEqual(layout)
  })

  it('has forest, water, streams and mountains, all clear of the route', () => {
    expect(of('tree').length).toBeGreaterThan(200)
    expect(of('lake').length).toBeGreaterThan(20)
    expect(of('stream').length).toBeGreaterThan(10)
    // Of the four one is too close to a higher one, and two stand on the route.
    expect(of('snow')).toHaveLength(1)
    for (const { at } of of('tree')) expect(Math.abs(at[0] - at[1]) / Math.SQRT2).toBeGreaterThan(12)
  })

  it('keeps every tree where it was when more of the card comes into view', () => {
    const wider = new Set(embroideryLayout({ ...input, area: { x0: -480, y0: -480, x1: 1440, y1: 1440 } }).map((m) => JSON.stringify(m)))
    for (const m of of('tree')) expect(wider.has(JSON.stringify(m))).toBe(true)
  })

  it('leaves a gap after each running stitch, round corners too', () => {
    const sewn: [Pt, Pt][] = []
    walk([[0, 0], [25, 0], [25, 40]], 10, 5, (a, b) => sewn.push([a, b]))
    expect(sewn).toEqual([[[0, 0], [10, 0]], [[15, 0], [25, 0]], [[25, 5], [25, 15]], [[25, 20], [25, 30]]])
  })
})

describe('chain stitch', () => {
  const line = [0, 0, 50, 0, 50, 47]

  it('is a row of even loops, each starting where the last one ends', () => {
    const loops = chainLoops(line, 10)
    expect(loops).toHaveLength(10)
    loops.slice(1).forEach((l, i) => expect([l.ax, l.ay]).toEqual([loops[i].bx, loops[i].by]))
    expect(loops[9]).toMatchObject({ bx: 50, by: 47, at: 1 })
  })

  it('keeps the loops already sewn while the route grows', () => {
    expect(chainLoops(line, 10).slice(0, 5)).toEqual(chainLoops([0, 0, 50, 0, 50, 20], 10).slice(0, 5))
  })

  it('leaves out the loops of a dashed line that fall into its gaps', () => {
    const dashed = chainLoops(line, 5, [15, 10])
    expect(dashed.length).toBeGreaterThan(5)
    expect(dashed.length).toBeLessThan(chainLoops(line, 5).length)
  })

  it('has nothing to sew on a route of one point', () => {
    expect(chainLoops([], 10)).toEqual([])
    expect(chainLoops([1, 1], 10)).toEqual([])
    expect(chainLoops([1, 1, 1, 1], 10)).toEqual([])
  })
})

describe('the flower at the finish', () => {
  const day = (color: string, startIdx: number, visible = true) => ({ color, startIdx, visible }) as unknown as RoutePart
  const days = [day('#111111', 0), day('#222222', 10), day('#333333', 20)]
  const solid = styleColoring({ color: '#abcdef' })

  it('has the colour of the last day shown', () => {
    expect(finishColor(solid, [], 30)).toBe('#abcdef')
    expect(finishColor(solid, days, 30)).toBe('#333333')
    expect(finishColor(solid, days, 15)).toBe('#222222')
    expect(finishColor(solid, [...days.slice(0, 2), day('#333333', 20, false)], 30)).toBe('#222222')
  })

  it('has the colour of the data there', () => {
    expect(finishColor({ kind: 'perPoint', at: (pos) => `at ${pos}`, glow: { kind: 'follow' } }, days, 12)).toBe('at 12')
  })
})

describe('the ground', () => {
  it('is given up when the server takes the call and never answers', async () => {
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_, fail) => init.signal!.addEventListener('abort', () => fail(new Error('gave up')))))
    await expect(fetchInTime('https://tiles.example', 5)).rejects.toThrow('gave up')
    vi.unstubAllGlobals()
  })
})

describe('cross stitch', () => {
  it('puts a cross wherever a letter covers enough of the cell', () => {
    expect(coveredCells((x) => (x < 6 ? 255 : 0), 3, 2)).toEqual([0, 0, 1, 0, 0, 1, 1, 1])
    expect(coveredCells((x) => (x < 5 ? 255 : 0), 3, 1)).toEqual([0, 0])
  })

  it('has finer cells for smaller letters, but never too fine to see', () => {
    expect(cellSize(40)).toBeLessThan(cellSize(120))
    expect(cellSize(10)).toBe(cellSize(20))
    expect(cellSize(900)).toBe(cellSize(400))
  })
})
