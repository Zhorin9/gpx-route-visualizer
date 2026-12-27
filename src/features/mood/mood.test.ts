// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { FACE_AT, MAX_MOOD_POINTS, MOOD_GAP, type MoodPoint } from '../../core/model/mood'
import { useAppStore } from '../../store/useAppStore'
import { isMoodSlide, kindBlocker, seriesRoute, seriesWarnings, slideLabel } from '../../utils/series'
import type { GpxPoint, ProfileSlide } from '../../types'
import { axisTicks, moodLayout, placeNotes, wrapEvenly, type NoteField, type NoteIn } from './layout'
import { addPoint, moodAt, moodProfile, moodWords, movePoint, pointsOf, removePoint, toggleFace, widestGap } from './model'

const initial = useAppStore.getState()
const get = () => useAppStore.getState()
const track = (ele: (t: number) => number, n = 200, step = 0.001) => Array.from({ length: n }, (_, i) => ({ lat: 50 + i * step, lon: 20, ele: ele(i / (n - 1)) })) as GpxPoint[]
const hill = seriesRoute(track((t) => 400 + 600 * Math.sin(t * Math.PI)), [])!
const p = (id: number, at: number, mood: number, note?: string): MoodPoint => ({ id, at, mood, face: true, note })
const line = [p(1, 0, 0.5), p(2, 0.4, 0.9), p(3, 0.6, 0.1), p(4, 1, 0.8)]

describe('the curve', () => {
  it('passes through its points and never above or below the two it joins', () => {
    for (const q of line) expect(moodAt(line, q.at)).toBeCloseTo(q.mood)
    for (let k = 0; k < line.length - 1; k++) {
      const [a, b] = [line[k], line[k + 1]]
      const low = Math.min(a.mood, b.mood) - 1e-9
      const high = Math.max(a.mood, b.mood) + 1e-9
      for (let t = 0; t <= 1; t += 0.05) {
        const v = moodAt(line, a.at + (b.at - a.at) * t)
        expect(v >= low && v <= high, `${k} ${t}`).toBe(true)
      }
    }
  })

  it('stays level before the first point and after the last', () => {
    const inner = [p(1, 0.3, 0.2), p(2, 0.7, 0.8)]
    expect([moodAt(inner, 0), moodAt(inner, 1)]).toEqual([0.2, 0.8])
  })

  it('keeps a dragged point between its neighbours and on the chart', () => {
    expect(movePoint(line, 2, 0.95, 4)[1]).toMatchObject({ at: 0.6 - MOOD_GAP, mood: 1 })
    expect(movePoint(line, 2, -1, -4)[1]).toMatchObject({ at: MOOD_GAP, mood: 0 })
    expect(movePoint(line, 1, -1, 0.5)[0].at).toBe(0)
    expect(movePoint(line, 9, 0.5, 0.5)).toBe(line)
  })

  it('takes new points up to the limit, in the order of the route, and keeps two', () => {
    let points = line
    expect(addPoint(points, 0.41, 0.5)).toBe(points)
    for (let i = 0; i < 20; i++) {
      const { at, mood } = widestGap(points)
      points = addPoint(points, at, mood)
    }
    expect(points).toHaveLength(MAX_MOOD_POINTS)
    expect(points.map((q) => q.at)).toEqual(points.map((q) => q.at).sort((a, b) => a - b))
    expect(new Set(points.map((q) => q.id)).size).toBe(MAX_MOOD_POINTS)
    for (const q of [...points]) points = removePoint(points, q.id)
    expect(points).toHaveLength(2)
  })
})

// On the slide itself, in its own pixels: how far the closest two faces are, in face widths.
function closest(points: MoodPoint[], w: number, h: number, safeZone: { top: number; bottom: number } | null = null) {
  const ctx = { font: '', measureText: (text: string) => ({ width: text.length * 40, actualBoundingBoxAscent: 80 }) } as unknown as CanvasRenderingContext2D
  const lay = moodLayout(ctx, { w, h, safeZone }, { title: 'Jak było?', caption: '22 km' }, { head: 'Anton', text: 'Lora' })
  const faces = points.filter((q) => q.face)
  const gaps = faces.flatMap((a, i) => faces.slice(i + 1).map((b) => Math.hypot(lay.x(a.at) - lay.x(b.at), lay.y(a.mood) - lay.y(b.mood))))
  return Math.min(...gaps) / (lay.face * 2)
}

describe('the faces', () => {
  const clear = (points: MoodPoint[], what: string) => {
    expect(closest(points, 1080, 1350), `4:5 ${what}`).toBeGreaterThan(1)
    expect(closest(points, 1080, 1080), `1:1 ${what}`).toBeGreaterThan(1)
    expect(closest(points, 1080, 1920, { top: 250, bottom: 340 }), `9:16 ${what}`).toBeGreaterThan(1)
  }

  it('never cover each other, wherever one is dragged', () => {
    let full = line
    while (full.length < MAX_MOOD_POINTS) {
      const { at, mood } = widestGap(full)
      full = addPoint(full, at, mood)
    }
    const row = Array.from({ length: MAX_MOOD_POINTS }, (_, i) => p(i + 1, i / 11, 0.5))
    for (const start of [line, pointsOf(undefined, hill), full, row]) {
      clear(start, 'at first')
      let points = start
      for (let k = 0; k < 600; k++) {
        const id = points[(k * 7) % points.length].id
        points = movePoint(points, id, (k * 0.377) % 1, (k * 0.619) % 1)
        clear(points, `after ${k}`)
        expect(points.every((q, i) => !i || q.at - points[i - 1].at >= MOOD_GAP - 1e-9)).toBe(true)
      }
    }
  })

  it('stop beside a neighbour of the same mood, and let one far above it closer', () => {
    expect(movePoint(line, 2, 0.59, 0.1)[1].at).toBeCloseTo(0.6 - FACE_AT)
    expect(movePoint(line, 2, 0.59, 0.9)[1].at).toBeCloseTo(0.6 - MOOD_GAP)
  })

  it('make room when one is turned back on', () => {
    const near = [p(1, 0, 0.5), p(2, 0.5, 0.5), { ...p(3, 0.54, 0.5), face: false }, p(4, 1, 0.5)]
    const next = toggleFace(near, 3)
    expect(next[2]).toMatchObject({ face: true, mood: 0.5 })
    clear(next, 'turned on')
    expect(toggleFace(next, 3)[2]).toMatchObject({ face: false, at: next[2].at })
  })
})

describe('the route under it', () => {
  it('starts with no notes, lowest before the top and highest on it', () => {
    const points = pointsOf(undefined, hill)
    expect(points.every((q) => !q.note)).toBe(true)
    const best = points.reduce((a, b) => (b.mood > a.mood ? b : a))
    expect(best.at).toBeCloseTo(0.5, 1)
    expect(points[points.indexOf(best) - 1].mood).toBe(Math.min(...points.map((q) => q.mood)))
  })

  it('draws every odd route with finite numbers', () => {
    const routes: Record<string, [GpxPoint[], number[]]> = {
      flat: [track(() => 120), []],
      'nearly flat': [track((t) => 120 + 5 * Math.sin(t * 40)), []],
      'no heights': [track(() => NaN), []],
      'two points': [track((t) => 100 + t, 2, 0.00001), []],
      'standing still': [track(() => 100, 5, 0), []],
      'many days': [track((t) => 300 + 200 * Math.sin(t * 20), 400), [100, 200, 300]],
    }
    for (const [name, [points, breaks]] of Object.entries(routes)) {
      const route = seriesRoute(points, breaks)!
      const { heights } = moodProfile(route)
      expect(heights.every((v) => v >= 0 && v <= 1), name).toBe(true)
      const start = pointsOf(undefined, route)
      expect(start.every((q, i) => Number.isFinite(q.at) && (!i || q.at - start[i - 1].at >= MOOD_GAP)), name).toBe(true)
    }
    expect(Math.max(...moodProfile(seriesRoute(routes['nearly flat'][0], [])!).heights)).toBeLessThan(0.2)
  })

  it('slopes between points recorded far apart', () => {
    const route = seriesRoute(track((t) => 100 + 1000 * t, 4, 0.05), [])!
    const { heights } = moodProfile(route)
    expect(Math.max(...heights.slice(1).map((v, i) => v - heights[i]))).toBeLessThan(0.02)
  })

  it('marks the way in round steps and leaves out what would run into the ends', () => {
    const lay = { left: 70, right: 1010, unit: 1080 }
    const ticks = (total: number) => axisTicks(total, lay, ['start', 'finish'], (v, d) => `${v.toFixed(d)} km`, (text) => text.length * 13).map((tick) => tick.text)
    expect(ticks(18.9)).toEqual(['start', '5 km', '10 km', '15 km', 'finish'])
    expect(ticks(15.2)).toEqual(['start', '5 km', '10 km', 'finish'])
    expect(ticks(0.4)).toEqual(['start', '0.1 km', '0.2 km', '0.3 km', 'finish'])
    expect(ticks(0)).toEqual(['start', 'finish'])
  })
})

describe('the notes', () => {
  const field: NoteField = { bounds: { x: 0, y: 0, w: 1000, h: 800 }, faces: [], curve: [], curveClear: 12, step: 20 }
  const size = (w: number, h = 50) => ({ size: 50, lines: ['x'], w, h })
  const note = (id: number, x: number, y: number, w = 200): NoteIn => ({ id, x, y, clear: 45, above: true, sizes: [size(w), size(w * 0.7, 35)] })
  const boxOf = (n: { x: number; y: number; w: number; h: number }) => ({ l: n.x - n.w / 2, r: n.x + n.w / 2, t: n.y - n.h / 2, b: n.y + n.h / 2 })
  const clear = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) => a.r <= b.l + 1e-6 || b.r <= a.l + 1e-6 || a.b <= b.t + 1e-6 || b.b <= a.t + 1e-6

  it('stands right over a high point and right under a low one', () => {
    const [up] = placeNotes([note(1, 500, 400)], field)
    const [down] = placeNotes([{ ...note(1, 500, 400), above: false }], field)
    expect(up).toMatchObject({ x: 500, y: 400 - 45 - 25 })
    expect(down).toMatchObject({ x: 500, y: 400 + 45 + 25 })
  })

  it('touches no face, no curve, no other note and no edge, crowded as it gets', () => {
    const points = Array.from({ length: 12 }, (_, i) => ({ x: 20 + i * 87, y: i % 2 ? 150 : 420 }))
    const faces = points.map((q) => ({ x: q.x - 35, y: q.y - 35, w: 70, h: 70 }))
    const curve = points.flatMap((q, i) => (i ? Array.from({ length: 20 }, (_, k): [number, number] => [points[i - 1].x + ((q.x - points[i - 1].x) * k) / 20, points[i - 1].y + ((q.y - points[i - 1].y) * k) / 20]) : []))
    const placed = placeNotes(points.map((q, i) => ({ ...note(i + 1, q.x, q.y, 170), above: i % 2 === 1 })), { ...field, faces, curve })
    expect(placed.map((n) => n.id)).toEqual(points.map((_, i) => i + 1))
    placed.forEach((n, i) => {
      const box = boxOf(n)
      expect(box.l >= 0 && box.r <= 1000 && box.t >= 0 && box.b <= 800, `edge ${n.id}`).toBe(true)
      faces.forEach((f) => expect(clear(box, { l: f.x, r: f.x + f.w, t: f.y, b: f.y + f.h }), `face ${n.id}`).toBe(true))
      curve.forEach(([x, y]) => expect(clear(box, { l: x - 12, r: x + 12, t: y - 12, b: y + 12 }), `curve ${n.id}`).toBe(true))
      placed.slice(i + 1).forEach((other) => expect(clear(box, boxOf(other)), `${n.id} on ${other.id}`).toBe(true))
    })
  })

  it('breaks a note into even lines and keeps a one-letter word with the next', () => {
    const wrap = (text: string, width: number) => wrapEvenly(text, width, (part) => part.length)
    expect(wrap('kiedy następny raz?', 16)).toEqual(['kiedy', 'następny raz?'])
    expect(wrap('szarlotka w schronisku', 14)).toEqual(['szarlotka', 'w schronisku'])
    expect(wrap('ała', 14)).toEqual(['ała'])
    expect(wrap('nieprawdopodobieństwo', 5)).toEqual(['nieprawdopodobieństwo'])
  })

  it('still shows a note that has no free place', () => {
    const placed = placeNotes([note(1, 100, 40)], { ...field, bounds: { x: 0, y: 0, w: 210, h: 80 }, faces: [{ x: 0, y: 0, w: 210, h: 80 }] })
    expect(placed).toHaveLength(1)
  })
})

describe('the mood slide', () => {
  beforeEach(() => {
    useAppStore.setState(initial, true)
    get().startProject('map')
    get().addSeriesSlide('mood')
  })
  const slide = () => get().slides[1] as ProfileSlide

  it('is added, named, copied and warned about', () => {
    expect(isMoodSlide(slide())).toBe(true)
    expect(slideLabel(slide(), 1, 'map')).toBe('Nastrój')
    expect(seriesWarnings(get().slides, new Map(), null)).toEqual(['Slajd 2: nastrój bez trasy'])
    get().updateMood(1, 'note:1', (m) => ({ ...m, points: line }))
    get().duplicateSlide(1)
    get().updateMood(2, 'remove:2', (m) => ({ ...m, points: removePoint(m.points!, 2) }))
    expect(slide().mood!.points).toHaveLength(4)
    expect((get().slides[2] as ProfileSlide).mood!.points).toHaveLength(3)
  })

  it('needs a route, not its heights', () => {
    const plain = seriesRoute(track(() => NaN), [])
    expect([kindBlocker('mood', null) !== null, kindBlocker('mood', plain), kindBlocker('profile', plain) !== null]).toEqual([true, null, true])
  })

  it('undoes a whole drag at once and each added point on its own', () => {
    get().updateMood(1, 'add:1', (m) => ({ ...m, points: line }))
    const steps = get().past.length
    get().startDraft()
    for (const at of [0.2, 0.3, 0.35]) get().updateMood(1, 'move', (m) => ({ ...m, points: movePoint(m.points!, 2, at, 0.3) }))
    get().endDraft(true)
    expect(get().past).toHaveLength(steps + 1)
    get().undo()
    expect(slide().mood!.points).toEqual(line)
    get().undo()
    expect(slide().mood).toBeUndefined()
  })

  it('fills the words in from the route, and hides them without losing them', () => {
    const source = { route: hill, units: 'metric' as const, movingMs: null, durationMs: null, gainM: 600, days: 1 }
    expect(moodWords(undefined, source)).toEqual({ title: 'Jak było?', caption: '22 km, 600 m w górę' })
    const mood = { title: 'Rysy', hide: ['title' as const] }
    expect(moodWords(mood, source).title).toBe('')
    expect(moodWords({ ...mood, hide: [] }, source).title).toBe('Rysy')
  })

  it('opens the note of a clicked point', () => {
    get().setActiveTab('style')
    get().showMoodPoint(1, 3)
    expect(get()).toMatchObject({ activeTab: 'media', activeSlide: 1, moodPoint: 3 })
  })
})
