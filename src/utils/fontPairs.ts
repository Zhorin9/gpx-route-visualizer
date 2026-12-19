import { fontGroup, type FontGroup } from './fonts'
import type { StatsStyle, TextNode, TitleStyle } from '../types'

export type TextLevel = 'heading' | 'text'

export const textLevel = (t: Pick<TextNode, 'role' | 'level'>): TextLevel => (t.role !== 'title' && t.level === 'text' ? 'text' : 'heading')

// The project's font for body texts: its own, or the stats header's when none was picked.
export const projectTextFont = (s: { titleStyle: TitleStyle; statsStyle: Pick<StatsStyle, 'fontFamily'> }) => s.titleStyle.textFont ?? s.statsStyle.fontFamily

export const fontForLevel = (s: { titleStyle: TitleStyle; statsStyle: Pick<StatsStyle, 'fontFamily'> }, level: TextLevel) =>
  level === 'text' ? projectTextFont(s) : s.titleStyle.fontFamily

// Pairs worth suggesting: the free stand-ins for Syne + Hopeless Romantic, Magari + Raleway and
// Pirata One + Bootzy Condensed first, then pairs of the built-in styles' own fonts.
const PAIRS: [heading: string, text: string][] = [
  ['Syne', 'Great Vibes'],
  ['Syne', 'Raleway'],
  ['DM Serif Display', 'Raleway'],
  ['DM Serif Display', 'Great Vibes'],
  ['Pirata One', 'Anton'],
  ['Bebas Neue', 'Caveat'],
  ['Anton', 'Raleway'],
  ['Archivo', 'Inter'],
  ['Cinzel', 'Lora'],
  ['Cinzel', 'Great Vibes'],
  ['Shrikhand', 'Caveat'],
]

// Contrast first: a loud or classical heading takes a quiet or handwritten text, handwriting takes a plain one.
const BY_GROUP: Partial<Record<FontGroup, string[]>> = {
  display: ['Raleway', 'Great Vibes', 'Caveat'],
  sans: ['Great Vibes', 'Raleway', 'Lora'],
  tech: ['Raleway', 'Inter', 'Caveat'],
  serif: ['Raleway', 'Great Vibes', 'Lora'],
  script: ['Raleway', 'Inter', 'Lora'],
  handwritten: ['Raleway', 'Inter', 'Lora'],
  data: ['Raleway', 'Inter', 'Caveat'],
}
const ANY_HEADING = ['Raleway', 'Great Vibes', 'Caveat']

// Up to `count` text fonts that go with the heading font, never the heading's own font or the one in use.
export function textSuggestions(heading: string, current: string, count = 3): string[] {
  const paired = PAIRS.filter(([h]) => h === heading).map(([, text]) => text)
  const picks = [...paired, ...(BY_GROUP[fontGroup(heading)] ?? ANY_HEADING)]
  return [...new Set(picks)].filter((f) => f !== heading && f !== current).slice(0, count)
}
