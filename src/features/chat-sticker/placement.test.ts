import { describe, expect, it } from 'vitest'
import { followSlides } from '../../utils/series'
import { DEFAULT_CHAT, chatKind, type ChatSticker } from './model'
import { chatsAsTexts } from './placement'

const sticker = (id: number, x: number): ChatSticker => ({ ...DEFAULT_CHAT, id, x, replyLabel: null, messages: [] })

describe('conversation stickers following their slides', () => {
  it('moves a sticker with its slide, by its hand placement when it has one, and drops one on a removed slide', () => {
    // Three 1000 px slides; the second and third swap, the first is removed.
    const out = chatsAsTexts(
      {
        chatStickers: [sticker(1, 100), sticker(2, 1200), sticker(3, 50)],
        placements: { [chatKind(1)]: { x: 150, y: 10 }, [chatKind(3)]: { x: 2300, y: 20 } },
      },
      (items) => followSlides(items, [2, 1], 1000),
    )
    expect(out.chatStickers.map((c) => [c.id, c.x])).toEqual([
      [2, 1200],
      [3, -1950],
    ])
    // Placed by hand on the third slide, it now stands on the first; its own x moved by the same shift.
    expect(out.placements[chatKind(3)]).toEqual({ x: 300, y: 20 })
    expect(out.placements[chatKind(1)]).toBeUndefined()
  })
})
