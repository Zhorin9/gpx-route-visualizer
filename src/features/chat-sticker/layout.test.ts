import { describe, expect, it } from 'vitest'
import { layoutChat, wrapLines } from './layout'
import type { ChatSticker } from './model'

// Fixed-width stand-in: 0.5 em per character.
const measure = (fontSize: number) => (s: string) => s.length * fontSize * 0.5
const sticker = (over: Partial<ChatSticker> = {}): Pick<ChatSticker, 'width' | 'fontSize' | 'messages' | 'replyLabel'> => ({
  width: 600,
  fontSize: 34,
  replyLabel: null,
  messages: [],
  ...over,
})
const msg = (id: number, text: string, from: 'me' | 'them' | 'quote') => ({ id, text, from })

describe('wrapLines', () => {
  it('keeps a short text on one line', () => {
    expect(wrapLines('ok', 100, (s) => s.length)).toEqual(['ok'])
  })

  it('wraps words and never makes a line wider than the limit', () => {
    const lines = wrapLines('one two three four five six', 9, (s) => s.length)
    expect(lines).toEqual(['one two', 'three', 'four five', 'six'])
    expect(lines.every((l) => l.length <= 9)).toBe(true)
  })

  it('breaks a word longer than a line into characters', () => {
    const lines = wrapLines('zażółćgęśląjaźń', 5, (s) => s.length)
    expect(lines.every((l) => l.length <= 5)).toBe(true)
    expect(lines.join('')).toBe('zażółćgęśląjaźń')
  })
})

describe('layoutChat', () => {
  it('makes a short message a pill: one line, radius half the height', () => {
    const { bubbles } = layoutChat(sticker({ messages: [msg(1, 'hej', 'them')] }), measure(34))
    expect(bubbles).toHaveLength(1)
    expect(bubbles[0].lines).toEqual(['hej'])
    expect(bubbles[0].r).toBeCloseTo(bubbles[0].h / 2)
  })

  it('wraps a long message and keeps every line within the width', () => {
    const long = 'to jest bardzo długa wiadomość która musi się zawinąć w kilku liniach'
    const { bubbles } = layoutChat(sticker({ width: 300, messages: [msg(1, long, 'them')] }), measure(34))
    expect(bubbles[0].lines.length).toBeGreaterThan(1)
    expect(bubbles[0].lines.every((l) => l.length * 17 <= 300 - 2 * 0.9 * 34 + 1e-9)).toBe(true)
    expect(bubbles[0].lines.join(' ')).toBe(long)
  })

  it('puts my messages on the right and the others on the left', () => {
    const { bubbles } = layoutChat(sticker({ messages: [msg(1, 'a', 'them'), msg(2, 'b', 'me')] }), measure(34))
    expect(bubbles[0].x).toBe(0)
    expect(bubbles[1].x + bubbles[1].w).toBeCloseTo(600)
  })

  it('spaces a change of sender more than a run of the same sender', () => {
    const same = layoutChat(sticker({ messages: [msg(1, 'a', 'them'), msg(2, 'b', 'them')] }), measure(34)).bubbles
    const change = layoutChat(sticker({ messages: [msg(1, 'a', 'them'), msg(2, 'b', 'me')] }), measure(34)).bubbles
    const gapSame = same[1].y - (same[0].y + same[0].h)
    const gapChange = change[1].y - (change[0].y + change[0].h)
    expect(gapSame).toBeCloseTo(0.25 * 34)
    expect(gapChange).toBeCloseTo(0.6 * 34)
  })

  it('starts the stack below the reply label when it is on', () => {
    const off = layoutChat(sticker({ messages: [msg(1, 'a', 'quote')] }), measure(34))
    const on = layoutChat(sticker({ replyLabel: 'Odpowiedział(a) Ci', messages: [msg(1, 'a', 'quote')] }), measure(34))
    expect(off.label).toBeNull()
    expect(on.label).not.toBeNull()
    expect(on.bubbles[0].y).toBeGreaterThan(off.bubbles[0].y)
    expect(on.height).toBeGreaterThan(off.height)
  })
})
