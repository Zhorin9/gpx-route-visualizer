import type { TextNode } from '../types'

export type TextKind = 'text' | 'icon'

// What a new element of each kind starts as, over a plain text placed at `at`; `ink` is the design's text colour.
// An icon's x is its centre, so it moves over and doesn't land on a text added before it.
// A shape under the letters or a bend is a setting of any text, not a kind of its own.
export const TEXT_KINDS: Record<TextKind, (ink: string, at: { x: number; y: number }) => Partial<TextNode>> = {
  // A new text is body text; the heading is the title, and any text can be made one in its editor.
  text: () => ({ level: 'text' }),
  icon: (ink, at) => ({ icon: 'star', text: '', fontSize: 120, x: at.x + 120, color: ink }),
}
