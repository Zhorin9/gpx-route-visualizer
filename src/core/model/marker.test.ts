import { describe, expect, it } from 'vitest'
import { closeLoop, defaultFontForSlide, lacksPolish, markerIdOf, markerKind, MAX_POINTS, profileFor, simplify, steady, strokeOptions, type MarkerPoint } from './marker'
import { outlinePoints } from '../../features/marker/outline'

const ring = (cx: number, cy: number, r: number, turns: number, n = 64): MarkerPoint[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / (n - 1)) * Math.PI * 2 * turns
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.5]
  })

describe('pen profile', () => {
  it('follows the known fonts: a heavy font is blunt and thick, a thin one sharp', () => {
    expect(profileFor('Permanent Marker').base).toBe(20)
    expect(profileFor('Kalam').base).toBe(13)
    expect(profileFor('Caveat').base).toBe(9)
    expect(profileFor('Caveat').taper).toBeGreaterThan(profileFor('Permanent Marker').taper)
  })

  it("takes the group's profile for other fonts, and Kalam's for anything else", () => {
    expect(profileFor('Dancing Script')).toEqual(profileFor('Caveat'))
    expect(profileFor('Indie Flower')).toEqual(profileFor('Kalam'))
    expect(profileFor('Inter')).toEqual(profileFor('Kalam'))
    expect(profileFor(null)).toEqual(profileFor('Kalam'))
  })

  it('scales the width with the size, and a highlighter is wide with flat ends', () => {
    const felt = strokeOptions({ pen: 'felt', size: 2 }, 'Kalam')
    expect(felt.size).toBe(26)
    const hl = strokeOptions({ pen: 'highlighter', size: 1 }, 'Kalam')
    expect(hl.size).toBeGreaterThan(felt.size!)
    expect(hl.thinning).toBe(0)
    expect(strokeOptions({ pen: 'felt', size: 1, pressure: true }, 'Kalam').simulatePressure).toBe(false)
  })

  it('makes the same outline from the same points', () => {
    const stroke = { pen: 'felt' as const, size: 1, points: ring(200, 200, 80, 0.8) }
    expect(outlinePoints(stroke, 'Caveat')).toEqual(outlinePoints({ ...stroke, points: [...stroke.points] }, 'Caveat'))
    expect(outlinePoints(stroke, 'Caveat').length).toBeGreaterThan(10)
  })
})

describe('closing rings', () => {
  it('closes a ring drawn almost to its start', () => {
    const points = ring(300, 300, 100, 0.94)
    const closed = closeLoop(points)
    expect(closed.length).toBeGreaterThan(points.length)
    // The bridge reaches the start, then runs a little past it.
    const [sx, sy] = closed[points.length + 5]
    expect(Math.hypot(sx - points[0][0], sy - points[0][1])).toBeLessThan(0.001)
    expect(closed.slice(-5)).toEqual(points.slice(1, 6))
  })

  it('leaves a half circle and a straight line alone', () => {
    const half = ring(300, 300, 100, 0.5)
    expect(closeLoop(half)).toBe(half)
    const line: MarkerPoint[] = Array.from({ length: 30 }, (_, i) => [i * 10, 50, 0.5])
    expect(closeLoop(line)).toBe(line)
  })
})

describe('simplifying', () => {
  it('keeps fewer points, both ends, and rounds them', () => {
    const line: MarkerPoint[] = Array.from({ length: 200 }, (_, i) => [i * 2 + 0.123, 100 + Math.sin(i / 30) * 0.1, 0.512])
    const out = simplify(line)
    expect(out.length).toBeLessThan(20)
    expect(out[0]).toEqual([0.1, 100, 0.51])
    expect(out[out.length - 1][0]).toBeCloseTo(398.1, 1)
  })

  it('keeps the corners of a shape', () => {
    const out = simplify([
      [0, 0, 0.5],
      [50, 0, 0.5],
      [100, 0, 0.5],
      [100, 50, 0.5],
      [100, 100, 0.5],
    ])
    expect(out).toEqual([
      [0, 0, 0.5],
      [100, 0, 0.5],
      [100, 100, 0.5],
    ])
  })

  it('caps the number of points', () => {
    const zigzag: MarkerPoint[] = Array.from({ length: MAX_POINTS * 2 }, (_, i) => [i, i % 2 ? 0 : 40, 0.5])
    expect(simplify(zigzag)).toHaveLength(MAX_POINTS)
  })

  it('steadies a shaky line but keeps its ends', () => {
    const shaky: MarkerPoint[] = Array.from({ length: 20 }, (_, i) => [i * 10, i % 2 ? 6 : -6, 0.5])
    const out = steady(shaky)
    expect(out[0]).toEqual(shaky[0])
    expect(out[out.length - 1]).toEqual(shaky[shaky.length - 1])
    expect(Math.max(...out.slice(2, -2).map((p) => Math.abs(p[1])))).toBeLessThan(6)
  })
})

describe('font for a new drawing', () => {
  const text = (slide: string, fontFamily: string) => ({ slide, fontFamily })

  it("takes the slide's most common handwritten font", () => {
    const texts = [text('a', 'Caveat'), text('a', 'Caveat'), text('a', 'Permanent Marker'), text('a', 'Inter'), text('a', 'Inter'), text('a', 'Inter'), text('b', 'Permanent Marker'), text('b', 'Permanent Marker')]
    expect(defaultFontForSlide(texts, 'a')).toBe('Caveat')
    expect(defaultFontForSlide(texts, 'b')).toBe('Permanent Marker')
  })

  it('falls back to Kalam', () => {
    expect(defaultFontForSlide([text('a', 'Inter')], 'a')).toBe('Kalam')
    expect(defaultFontForSlide([], 'a')).toBe('Kalam')
  })

  it('tells when a font lacks the Polish letters the texts use', () => {
    expect(lacksPolish('Permanent Marker', ['to ja!', 'Łomnica'])).toBe(true)
    expect(lacksPolish('Permanent Marker', ['to ja!'])).toBe(false)
    expect(lacksPolish('Kalam', ['Łomnica'])).toBe(false)
  })
})

describe('marker kinds', () => {
  it('round-trips an id', () => {
    expect(markerIdOf(markerKind(7))).toBe(7)
    expect(markerIdOf('annotationArrow:7')).toBeNull()
  })
})
