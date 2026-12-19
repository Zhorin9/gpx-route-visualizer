import { describe, expect, it } from 'vitest'
import { colourRuns } from './geometry'

// A straight line, 10 px between points, track index = point number.
const line = (n: number) => ({ points: Array.from({ length: n }, (_, i) => [i * 10, 0]).flat(), positions: Array.from({ length: n }, (_, i) => i) })

describe('colourRuns', () => {
  it('cuts a line into runs of one colour that share their joints', () => {
    const runs = colourRuns(line(5), (i) => (i < 2 ? 'a' : 'b'))
    expect(runs.map((r) => r.colour)).toEqual(['a', 'b'])
    expect(runs[0].points.slice(-2)).toEqual(runs[1].points.slice(0, 2))
  })

  it('folds runs shorter than the minimum into a neighbour, so a flickering gradient draws no beads', () => {
    // Long a, a 10 px flicker of b, long a again, then long c.
    const colour = (i: number) => (i === 6 ? 'b' : i < 12 ? 'a' : 'c')
    const runs = colourRuns(line(20), colour, 30)
    expect(runs.map((r) => r.colour)).toEqual(['a', 'c'])
    expect(runs[0].points.length / 2 + runs[1].points.length / 2 - 1).toBe(20)
  })

  it('gives a short first run the colour after it', () => {
    const runs = colourRuns(line(10), (i) => (i === 0 ? 'b' : 'a'), 30)
    expect(runs).toHaveLength(1)
    expect(runs[0].colour).toBe('a')
  })
})
