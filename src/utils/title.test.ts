// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { TextNode } from '../types'
import { textBox } from './title'

const node = (over: Partial<TextNode>): TextNode =>
  ({ id: 1, x: 100, y: 200, text: 'Napis', fontSize: 40, fontFamily: 'Inter', letterSpacing: 0, ...over }) as TextNode

describe('textBox', () => {
  it('is as tall as all the lines of a caption, from its own x', () => {
    const box = textBox(node({ text: 'jeden\ndwa\ntrzy' }), 1080)
    expect(box).toMatchObject({ x: 100, y: 200, height: 120 })
  })

  it('centres a title in its column', () => {
    const box = textBox(node({ role: 'title', x: 0, text: 'Pętla' }), 1080)
    expect(box.x + box.width / 2).toBeCloseTo(540)
    expect(box.width).toBeLessThan(1080)
  })
})
