import { describe, expect, it } from 'vitest'
import { threadTwists } from './thread'

const line = [0, 0, 40, 0, 40, 0, 40, 30, 90, 30]

describe('threadTwists', () => {
  it('keeps the strands already drawn while the line grows', () => {
    const part = threadTwists(line.slice(0, 8), 5)
    const whole = threadTwists(line, 5)
    expect(whole.lines.slice(0, part.lines.length)).toEqual(part.lines)
    expect(whole.lines.length).toBeGreaterThan(part.lines.length)
    expect(whole.lines.every(Number.isFinite)).toBe(true)
    expect(whole.along).toEqual([0, 40, 40, 70, 120])
  })

  it('leaves the gaps of a dashed thread empty', () => {
    const { lines } = threadTwists([0, 0, 200, 0], 5, [30, 20])
    for (let i = 0; i < lines.length; i += 4) expect(((lines[i] + lines[i + 2]) / 2) % 50).toBeLessThanOrEqual(30)
  })

  it('draws nothing on an empty line or a line without width', () => {
    expect(threadTwists([], 5).lines).toEqual([])
    expect(threadTwists(line, 0).lines).toEqual([])
  })
})
