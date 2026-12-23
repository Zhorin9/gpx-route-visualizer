import type { ChatMessage, ChatSticker } from '../../core/model/chat'

export interface Bubble {
  x: number
  y: number
  w: number
  h: number
  r: number
  lines: string[]
  from: ChatMessage['from']
}

export interface ChatLayout {
  bubbles: Bubble[]
  // Where the grey reply label sits, when it is on.
  label: { y: number } | null
  height: number
}

// Metrics in em, so the stack scales with the font size.
export const METRICS = { padX: 0.9, padY: 0.55, line: 1.25 }
const PAD_X = METRICS.padX
const PAD_Y = METRICS.padY
const LINE = METRICS.line
const LABEL = 1.1
const GAP_SAME = 0.25
const GAP_CHANGE = 0.6
const SMALL_R = 1.1

// Splits text into lines no wider than max. A word too long for a line is broken into characters.
export function wrapLines(text: string, max: number, measure: (s: string) => number): string[] {
  const out: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word
      if (measure(candidate) <= max) {
        line = candidate
        continue
      }
      if (line) out.push(line)
      line = ''
      let chunk = ''
      for (const ch of word) {
        if (measure(chunk + ch) > max && chunk) {
          out.push(chunk)
          chunk = ch
        } else {
          chunk += ch
        }
      }
      line = chunk
    }
    out.push(line)
  }
  return out.length ? out : ['']
}

// Positions bubbles for a sticker. measure gives the width of a string at the sticker's font, injected so tests need no canvas.
export function layoutChat(sticker: Pick<ChatSticker, 'width' | 'fontSize' | 'messages' | 'replyLabel'>, measure: (s: string) => number): ChatLayout {
  const f = sticker.fontSize
  const padX = PAD_X * f
  const padY = PAD_Y * f
  const maxText = Math.max(f, sticker.width - padX * 2)
  let y = 0
  let label: ChatLayout['label'] = null
  if (sticker.replyLabel) {
    label = { y: 0 }
    y = LABEL * f
  }
  const bubbles: Bubble[] = []
  let prev: ChatMessage['from'] | null = null
  for (const message of sticker.messages) {
    if (prev != null) y += (prev === message.from ? GAP_SAME : GAP_CHANGE) * f
    const lines = wrapLines(message.text, maxText, measure)
    const widest = Math.max(...lines.map(measure))
    const h = lines.length * LINE * f + padY * 2
    const w = Math.min(sticker.width, widest + padX * 2)
    bubbles.push({
      x: message.from === 'me' ? sticker.width - w : 0,
      y,
      w,
      h,
      r: lines.length === 1 ? h / 2 : Math.min(SMALL_R * f, h / 2),
      lines,
      from: message.from,
    })
    y += h
    prev = message.from
  }
  return { bubbles, label, height: y }
}
