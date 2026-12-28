import { describe, expect, it } from 'vitest'
import { bareGround } from './mist'

const GROUND = '#c8b490'
const picture = (at: (x: number, y: number) => number[]) => Array.from({ length: 200 }, (_, i) => [...at(i % 10, Math.floor(i / 10)), 255]).flat()

describe('the colour of the mist', () => {
  it('follows the light on the bare ground, past what stands on it', () => {
    const light = (x: number, y: number) => 0.9 + y * 0.005 + x * 0.004
    const data = picture((x, y) => (x > 2 && x < 7 && y > 8 && y < 13 ? [40, 90, 40] : [200, 180, 144].map((c) => Math.round(c * light(x, y)))))
    const bare = bareGround(data, 10, 20, GROUND)
    for (let i = 0; i < 200; i++) expect(Math.abs(bare[i * 3] - 200 * light(i % 10, Math.floor(i / 10)))).toBeLessThan(2.5)
  })

  it('is the ground\'s own colour where none of it is seen', () => {
    expect([...bareGround(picture(() => [40, 90, 40]), 10, 20, GROUND).slice(30, 33)]).toEqual([200, 180, 144])
  })
})
