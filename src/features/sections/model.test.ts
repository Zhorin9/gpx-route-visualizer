import { describe, expect, it } from 'vitest'
import { climbCategory, detectClimbs } from '../elevation-profile/model/climbs'
import { clipToBreaks, clipToRange, gradeBand, nextSectionColor, sectionStats, shiftSections, SECTION_COLORS, type TrackSection } from './model'
import type { GpxPoint } from '../../types'

// 0.1 km steps: flat for 1 km, then 2 km at 8%, then flat again.
const cumKm = Float64Array.from({ length: 41 }, (_, i) => i * 0.1)
const ele = Float32Array.from(cumKm, (km) => (km <= 1 ? 500 : km <= 3 ? 500 + (km - 1) * 80 : 660))
const points: GpxPoint[] = Array.from(cumKm, (_, i) => ({ lat: 0, lon: 0, ele: ele[i], time: 1_000_000 + i * 60_000 }))

const section = (id: number, startIdx: number, endIdx: number): TrackSection => ({
  id,
  startIdx,
  endIdx,
  name: '',
  nameSource: 'auto',
  color: SECTION_COLORS[0],
  style: 'color',
  label: true,
  labelVariant: 'legend',
  labelFields: [],
})

describe('sectionStats', () => {
  it('gives a detected climb the same figures detectClimbs does', () => {
    const [climb] = detectClimbs(ele, cumKm, 0, 40)
    const stats = sectionStats(ele, cumKm, points, climb.startIdx, climb.endIdx)!
    expect(stats.lengthKm).toBeCloseTo(climb.lengthKm)
    expect(stats.gainM).toBeCloseTo(climb.gainM)
    expect(stats.avgGrade).toBeCloseTo(climb.avgGrade)
  })

  it('reads time and climbing rate from the clock', () => {
    const stats = sectionStats(ele, cumKm, points, 10, 30)!
    expect(stats.gainM).toBeCloseTo(160)
    expect(stats.timeS).toBe(20 * 60)
    expect(stats.vam).toBeCloseTo(480)
    expect(stats.summitIdx).toBe(30)
  })

  it('leaves time and climbing rate out without a clock', () => {
    const untimed = points.map((p) => ({ ...p, time: null }))
    const stats = sectionStats(ele, cumKm, untimed, 10, 30)!
    expect(stats.timeS).toBeNull()
    expect(stats.vam).toBeNull()
  })

  it('refuses an empty range', () => {
    expect(sectionStats(ele, cumKm, points, 12, 12)).toBeNull()
  })
})

describe('climbCategory', () => {
  it('rates a long pass road and a steep footpath on one scale', () => {
    // Passo Giau: 9.9 km at 9.3%.
    expect(climbCategory({ lengthKm: 9.9, avgGrade: 9.3 })).toBe('HC')
    // A trekking ascent: 3 km and 500 m up.
    expect(climbCategory({ lengthKm: 3, avgGrade: 500 / 30 })).toBe('2')
    expect(climbCategory({ lengthKm: 2, avgGrade: 4 })).toBe('4')
    expect(climbCategory({ lengthKm: 0.5, avgGrade: 5 })).toBeNull()
    expect(climbCategory({ lengthKm: 3, avgGrade: -6 })).toBeNull()
  })
})

describe('clipping', () => {
  it('keeps a section inside the day it starts in', () => {
    expect(clipToBreaks(5, 30, [20, 35])).toEqual([5, 19])
    expect(clipToBreaks(22, 30, [20, 35])).toEqual([22, 30])
  })

  it('trims a section to the visible range', () => {
    expect(clipToRange(5, 30, { start: 10, end: 40 })).toEqual([10, 30])
    expect(clipToRange(5, 9, { start: 10, end: 40 })).toBeNull()
  })

  it('drops sections of a removed day and moves the later ones back', () => {
    const shifted = shiftSections([section(1, 2, 8), section(2, 12, 18), section(3, 25, 30)], { startIdx: 10, endIdx: 19 })
    expect(shifted.map((s) => [s.id, s.startIdx, s.endIdx])).toEqual([
      [1, 2, 8],
      [3, 15, 20],
    ])
  })
})

describe('colours', () => {
  it('bands gradients as a map tints height', () => {
    expect([0, 3, 5.9, 6, 9, 12, 20].map(gradeBand)).toEqual([0, 1, 1, 2, 3, 4, 4])
  })

  it('skips taken colours and the route colour', () => {
    expect(nextSectionColor([], '#c8352b')).toBe(SECTION_COLORS[0])
    expect(nextSectionColor([SECTION_COLORS[0]], '#c8352b')).toBe(SECTION_COLORS[1])
    expect(nextSectionColor([], SECTION_COLORS[0])).toBe(SECTION_COLORS[1])
  })
})
