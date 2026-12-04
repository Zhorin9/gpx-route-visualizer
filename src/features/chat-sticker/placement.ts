import type { DocumentState } from '../../store/types'
import { chatKind } from './model'

type ChatState = Pick<DocumentState, 'chatStickers' | 'placements'>

// Runs a rule written for texts (which move by their x) on conversation stickers. A sticker stands where it
// was placed by hand, or at its own x; both move by the same shift so it stays put when placements are reset.
// A sticker the rule drops is dropped, with its placement.
export function chatsAsTexts(s: ChatState, rule: <T extends { x: number }>(items: T[]) => T[]): ChatState {
  const items = s.chatStickers.map((sticker) => {
    const x = s.placements[chatKind(sticker.id)]?.x ?? sticker.x
    return { x, from: x, sticker }
  })
  const kept = rule(items)
  const placements = { ...s.placements }
  for (const { sticker } of items) if (!kept.some((k) => k.sticker.id === sticker.id)) delete placements[chatKind(sticker.id)]
  const chatStickers = kept.map(({ x, from, sticker }) => {
    const dx = x - from
    if (dx === 0) return sticker
    const kind = chatKind(sticker.id)
    const placed = placements[kind]
    if (placed?.x != null) placements[kind] = { ...placed, x: placed.x + dx }
    return { ...sticker, x: sticker.x + dx }
  })
  return { chatStickers, placements }
}
