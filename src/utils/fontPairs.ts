import type { StatsStyle, TextNode, TitleStyle } from '../types'

export type TextLevel = 'heading' | 'text'

export const textLevel = (t: Pick<TextNode, 'role' | 'level'>): TextLevel => (t.role !== 'title' && t.level === 'text' ? 'text' : 'heading')

// The project's font for body texts: its own, or the stats header's when none was picked.
export const projectTextFont = (s: { titleStyle: TitleStyle; statsStyle: Pick<StatsStyle, 'fontFamily'> }) => s.titleStyle.textFont ?? s.statsStyle.fontFamily

export const fontForLevel = (s: { titleStyle: TitleStyle; statsStyle: Pick<StatsStyle, 'fontFamily'> }, level: TextLevel) =>
  level === 'text' ? projectTextFont(s) : s.titleStyle.fontFamily

export interface FontPair {
  heading: string
  text: string
  // Set when the pair stands in for paid typefaces, so the panel can say what it imitates.
  after?: string
}

// Contrast first: a loud heading over a quiet or handwritten text, never two of a kind.
export const FONT_PAIRS: FontPair[] = [
  { heading: 'Syne', text: 'Great Vibes', after: 'Syne + Hopeless Romantic' },
  { heading: 'DM Serif Display', text: 'Raleway', after: 'Magari + Raleway' },
  { heading: 'Pirata One', text: 'Anton', after: 'Pirata One + Bootzy Condensed' },
  { heading: 'Bebas Neue', text: 'Caveat' },
  { heading: 'Archivo', text: 'Inter' },
  { heading: 'Cinzel', text: 'Lora' },
]
