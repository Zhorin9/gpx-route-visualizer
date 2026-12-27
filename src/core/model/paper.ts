import type { Tone } from '../../utils/color'

export type PaperPalette = 'forest' | 'dusk' | 'card'

export interface PaperSettings {
  palette: PaperPalette
  // Sheets on top of the bottom one; flat country gets fewer.
  layers: number
  // The highest summits on strips of paper.
  names: boolean
}

export const DEFAULT_PAPER: PaperSettings = { palette: 'forest', layers: 11, names: true }
export const MIN_LAYERS = 4
export const MAX_LAYERS = 16

export interface PaperLook {
  // Sheet colours from the lowest to the highest.
  stops: string[]
  water: string
  // The route's thread, unless a colour was picked for it.
  thread: string
  ink: string
  shade: string
  tone: Tone
}

export const PAPER_LOOKS: Record<PaperPalette, PaperLook> = {
  forest: { stops: ['#173a36', '#2b5a49', '#6f8f5f', '#c9b67c', '#ecdcb4', '#fffaf0'], water: '#4fa3b8', thread: '#d5381f', ink: '#173a36', shade: 'rgba(8,22,20,.55)', tone: 'dark' },
  dusk: { stops: ['#1d2145', '#47315f', '#8c4168', '#d8685c', '#f3a869', '#fde6b8'], water: '#7fc6d6', thread: '#ffffff', ink: '#1d2145', shade: 'rgba(14,8,36,.55)', tone: 'dark' },
  card: { stops: ['#c9c5bb', '#d8d4ca', '#e4e1d8', '#eeebe3', '#f6f4ee', '#ffffff'], water: '#9fb8bf', thread: '#d5381f', ink: '#2b2a27', shade: 'rgba(50,42,30,.42)', tone: 'light' },
}
