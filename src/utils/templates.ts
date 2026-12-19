import { DEFAULT_COLLAGE, DEFAULT_ROUTE_STYLE, DEFAULT_STATS_STYLE } from '../store/defaults'
import { STICKER_COLORS, STICKER_INK } from './sticker'
import { DEFAULT_MAP_STICKER, withLook, type MapStickerLookFields } from '../features/map-sticker/model'
import i18n, { type TKey } from '../i18n'

const { size: _size, margin: _margin, rotation: _rotation, zoom: _zoom, pan: _pan, scope: _scope, ...DEFAULT_MAP_STICKER_LOOK } = DEFAULT_MAP_STICKER
const LEGACY_NOTES_STICKER: MapStickerLookFields = { ...DEFAULT_MAP_STICKER_LOOK, routeOutside: false, labels: false, shape: 'hull' }
const JOURNAL_STICKER: MapStickerLookFields = { ...DEFAULT_MAP_STICKER_LOOK, ...withLook('journal', null), shape: 'country', edge: 'none', shadow: 'soft', labels: true, routeOutside: false }
import type { BackgroundPattern, HardShadow, PhotoMarker, RouteCasing, RouteStyle, StyleTemplate } from '../types'

const { shape: _shape, schematicSimplify: _simplify, ...DEFAULT_ROUTE_LOOK } = DEFAULT_ROUTE_STYLE

const PRINT = '#fbf8f1'

const columns = (fontSize: number) => ({ arrangement: 'columns' as const, stretch: true, labels: true, dividers: true, fontSize })

const flat = (color: string, pattern: BackgroundPattern = 'none', grain = 0) => ({ from: color, to: color, angle: 180, grain, smooth: true, pattern })

// outline: [colour, width, opacity, blur]
function line(color: string, coreWidth: number, outline?: [string, number, number, number?], extra: Partial<RouteStyle> = {}): Partial<RouteStyle> {
  const under = outline && { glowEnabled: true, glowColor: outline[0], glowWidth: outline[1], glowOpacity: outline[2], glowBlur: outline[3] ?? 0 }
  return { ...DEFAULT_ROUTE_LOOK, color, coreWidth, remainingVisible: false, ...under, ...extra }
}

const gradient = (from: string, to: string, angle = 180, pattern: BackgroundPattern = 'none') => ({ from, to, angle, grain: 0, smooth: true, pattern })
const FONTS = { title: 'Cormorant Garamond', data: 'Lora', note: 'Lora' }
const CINZEL = { title: 'Cinzel', data: 'Lora', note: 'Lora' }
const MONO = { title: 'Cormorant Garamond', data: 'JetBrains Mono', note: 'JetBrains Mono' }

// Board values are for a post about 370 px wide; here they are scaled to the 1080 px frame (×2.9).
// The style board's photo stand-in: warm brown, darker at the foot.
const BROWN = { from: '#6e5638', to: '#3a2e20', angle: 170, grain: 0, smooth: true, pattern: 'none' as const }
const shadow = (d: number, color = STICKER_INK): HardShadow => ({ dx: d, dy: d, color })
const casing = (width: number, color = STICKER_INK, d = 12): RouteCasing => ({ width, color, dx: d, dy: d })
const PINK = STICKER_COLORS[0].hex
const YELLOW = '#ffd23f'
const RED = '#d7261e'

const NO_FRAME = { ...DEFAULT_COLLAGE.frame, enabled: false }
const POLAROID = { enabled: true, color: PRINT, thickness: 24, style: 'polaroid' as const }
const FRAMED_ONLY_THIN_WHITE = { enabled: false, color: '#ffffff', thickness: 14, style: 'equal' as const }
const points = (marker: PhotoMarker) => ({ marker, size: 'M' as const })

// Each style's body-text font, chosen against its heading: a quiet sans under a loud or classical heading,
// handwriting where the style is a keepsake. A style left out sets its body text in its figures' font.
const TEXT_FONTS: Record<string, string> = {
  papier: 'Lora', topo: 'Lora', atlas: 'Lora', las: 'Lora',
  granat: 'Raleway', plakat: 'Raleway', film: 'Raleway', minimal: 'Raleway', pustynia: 'Raleway', lod: 'Raleway', wegiel: 'Raleway',
  akwarela: 'Great Vibes', pocztowka: 'Great Vibes', zachod: 'Great Vibes',
  szkic: 'Caveat', lata70: 'Caveat', pastel: 'Caveat', retro70: 'Caveat',
}

type TemplateDefaults = 'fonts' | 'titleUppercase' | 'statsStyle' | 'frame' | 'layoutKey'
const template = (t: Omit<StyleTemplate, TemplateDefaults> & Partial<StyleTemplate>): StyleTemplate => {
  const fonts: StyleTemplate['fonts'] = t.fonts ?? FONTS
  return { titleUppercase: true, statsStyle: columns(32), frame: NO_FRAME, layoutKey: 'g1', ...t, fonts: { ...fonts, text: fonts.text ?? TEXT_FONTS[t.id] ?? fonts.data } }
}

// The font a style gives body text, for styles saved before it named one too.
export const templateTextFont = (template: StyleTemplate) => template.fonts.text ?? template.fonts.data

export function templateName(template: StyleTemplate): string {
  const key = `templateNames.${template.id}`
  return i18n.exists(key) ? i18n.t(key as TKey) : template.name
}

export const BUILT_IN_TEMPLATES: StyleTemplate[] = [
  template({ id: 'papier', name: 'Papier', desc: 'templates.papier', fonts: CINZEL, statsStyle: columns(DEFAULT_STATS_STYLE.fontSize - 6), textColor: '#3a2a1c',
    route: line('#8a3b24', 5, ['#8a3b24', 10, 0.18]), frame: POLAROID, gradient: flat('#ede6d6', 'none', 6), layoutKey: 'c1', pointStyle: points('polaroid') }),
  template({ id: 'blueprint', name: 'Blueprint', desc: 'templates.blueprint', fonts: { title: 'Cormorant Garamond', data: 'DM Mono', note: 'DM Mono' }, statsStyle: columns(30), textColor: '#e4f0ff',
    route: line('#e4f0ff', 4, ['#cfe6ff', 12, 0.12], { dashed: true }), gradient: flat('#123a63', 'grid'), pointStyle: points('square'), map: { labels: false, scaleBar: 'ticks' } }),
  template({ id: 'topo', name: 'Topo', desc: 'templates.topo', fonts: CINZEL, textColor: '#24351f',
    route: line('#2f5d3a', 6, ['#2f5d3a', 12, 0.15]), gradient: flat('#e9e4d3', 'contours'), pointStyle: points('circle'), map: { hillshade: true, scaleBar: 'checker' } }),
  template({ id: 'granat', name: 'Granat', desc: 'templates.granat', fonts: CINZEL, textColor: '#f1e6cf',
    route: line('#f4c47a', 5, ['#e8a64a', 14, 0.35, 12]), gradient: flat('#0f1a2b'), pointStyle: points('square') }),
  template({ id: 'neon', name: 'Neon', desc: 'templates.neon', fonts: MONO, statsStyle: columns(30), textColor: '#e6fff8',
    route: line('#d8fff3', 1.5, ['#5af0c8', 6, 0.44, 15]), gradient: flat('#0b0b0f'), pointStyle: points('circle'), map: { scaleBar: 'ticks' } }),
  template({ id: 'plakat', name: 'Plakat', desc: 'templates.plakat', fonts: CINZEL, statsStyle: columns(44), textColor: '#1c1b1a',
    route: line('#1c1b1a', 9, ['#1c1b1a', 16, 0.12]), frame: POLAROID, gradient: flat('#e8a64a'), pointStyle: points('polaroid') }),
  template({ id: 'minimal', name: 'Minimal', desc: 'templates.minimal', titleUppercase: false, statsStyle: columns(28), textColor: '#201f1d',
    route: line('#201f1d', 4), gradient: flat('#f3f2f2'), pointStyle: points('label'), map: { labels: false, scaleBar: 'ticks' } }),
  template({ id: 'film', name: 'Film', desc: 'templates.film', fonts: CINZEL, textColor: '#f3efe6',
    route: line('#17251f', 6, ['#e8a64a', 16, 1]), gradient: flat('#17251f'), pointStyle: points('film') }),

  template({ id: 'akwarela', name: 'Akwarela', desc: 'templates.akwarela', group: 'natural', textColor: '#4a3b3b',
    route: line('#b84a3a', 5, ['#d77a61', 20, 0.35, 8]), frame: POLAROID, gradient: { ...gradient('#f6e3d3', '#d6e6ea', 150), grain: 6 }, layoutKey: 'c1', pointStyle: points('polaroid') }),
  template({ id: 'las', name: 'Las', desc: 'templates.las', group: 'natural', textColor: '#e8efd9',
    route: line('#d6e8b4', 5, ['#9fc37a', 14, 0.3]), gradient: flat('#1f3326'), pointStyle: points('circle'), map: { hillshade: true } }),
  template({ id: 'pustynia', name: 'Pustynia', desc: 'templates.pustynia', group: 'natural', textColor: '#4a2a14',
    route: line('#7a3416', 6, ['#7a3416', 12, 0.2]), gradient: gradient('#f0d6a8', '#e3b97a'), pointStyle: points('square') }),
  template({ id: 'lod', name: 'Lód', desc: 'templates.lod', group: 'natural', textColor: '#16384d',
    route: line('#16384d', 5, ['#2c7aa6', 14, 0.2]), gradient: gradient('#eaf3f8', '#cfe3ee'), pointStyle: points('circle') }),
  template({ id: 'lata70', name: 'Lata 70.', desc: 'templates.lata70', group: 'retro', statsStyle: columns(40), textColor: '#5a2a12',
    route: line('#8a2f12', 8, ['#c4511e', 18, 0.3]), frame: POLAROID, gradient: flat('#e9d3a4', 'none', 8), pointStyle: points('polaroid') }),
  template({ id: 'atlas', name: 'Atlas', desc: 'templates.atlas', group: 'retro', fonts: CINZEL, statsStyle: columns(30), textColor: '#3b2a14',
    route: line('#4b2f12', 5, ['#6b4a22', 10, 0.25], { dotted: true }), gradient: gradient('#efe0bd', '#e3cf9f', 180, 'contours'), pointStyle: points('square'), map: { hillshade: true, scaleBar: 'checker' } }),
  template({ id: 'pocztowka', name: 'Pocztówka', desc: 'templates.pocztowka', group: 'retro', textColor: '#b3392b',
    route: line('#1f4e79', 6, ['#b3392b', 10, 0.15], { dashed: true }), frame: { enabled: true, color: '#ffffff', thickness: 12, style: 'equal' }, gradient: flat('#faf6ea'), pointStyle: points('square') }),
  template({ id: 'szkic', name: 'Szkic', desc: 'templates.szkic', group: 'retro', fonts: CINZEL, statsStyle: columns(28), textColor: '#2b2b2b',
    route: line('#2b2b2b', 3, ['#2b2b2b', 8, 0.12], { dashed: true }), gradient: flat('#f4f1e8', 'none', 10), pointStyle: points('label'), map: { labels: false } }),

  template({ id: 'cyberpunk', name: 'Cyberpunk', desc: 'templates.cyberpunk', group: 'dark', fonts: MONO, statsStyle: columns(30), textColor: '#f6e9ff',
    route: line('#3df2ff', 3, ['#ff3dac', 14, 0.5, 18]), gradient: gradient('#1a0b2e', '#0b1a33', 160), pointStyle: points('square') }),
  template({ id: 'wegiel', name: 'Węgiel', desc: 'templates.wegiel', group: 'dark', textColor: '#f2f2f2',
    route: line('#ffffff', 5, ['#ffffff', 14, 0.12]), gradient: flat('#1b1b1b'), pointStyle: points('circle'), map: { labels: false } }),
  template({ id: 'zachod', name: 'Zachód słońca', desc: 'templates.zachod', group: 'dark', textColor: '#fff4e3',
    route: line('#fff4e3', 5, ['#ffd9a0', 16, 0.35, 12]), gradient: gradient('#2b1a4a', '#e8875f'), pointStyle: points('square') }),
  template({ id: 'pastel', name: 'Pastel', desc: 'templates.pastel', group: 'dark', textColor: '#4b3f6b',
    route: line('#6a5bc4', 6, ['#9b8de0', 16, 0.2]), gradient: gradient('#fde8ea', '#e6eefb'), pointStyle: points('circle') }),

  template({ id: 'naklejka', name: 'Naklejka', desc: 'templates.naklejka', group: 'sticker', fonts: { title: 'Sedgwick Ave Display', data: 'Rubik', note: 'Rubik' },
    titleUppercase: true, statsStyle: columns(52), textColor: PINK, route: line(PINK, 19, undefined, { casing: casing(15) }), gradient: BROWN, pointStyle: points('circle'),
    titleEffect: { outline: { color: STICKER_INK, width: 7 }, hardShadow: shadow(15) }, statsEffect: { outline: { color: STICKER_INK, width: 4 }, hardShadow: shadow(9) },
    iconFinish: 'sticker', sticker: { mode: 'manual', color: PINK } }),
  // Kalam, not the board's Permanent Marker: that one has no Polish letters.
  template({ id: 'notes', name: 'Notes z trasy', desc: 'templates.notes', group: 'sticker', fonts: { title: 'Kalam', data: 'Kalam', note: 'Kalam' },
    titleUppercase: false, textColor: '#ffffff', statsStyle: columns(46), route: line('#e9572b', 15, undefined, { casing: casing(20, '#ffffff', 0) }), mapSticker: LEGACY_NOTES_STICKER, gradient: BROWN, pointStyle: points('label'), iconFinish: 'line' }),
  template({ id: 'dziennik', name: 'Dziennik podróży', desc: 'templates.dziennik', group: 'sticker', fonts: { title: 'Patrick Hand', data: 'Patrick Hand', note: 'Patrick Hand' },
    titleUppercase: true, textColor: '#ffffff', statsStyle: columns(40), route: line('#ea5a1c', 12), mapSticker: JOURNAL_STICKER, mapStickerUnderPhoto: true, frame: FRAMED_ONLY_THIN_WHITE,
    gradient: BROWN, layoutKey: 'c1', pointStyle: points('label'), iconFinish: 'line' }),
  template({ id: 'szkicownik', name: 'Szkicownik', desc: 'templates.szkicownik', group: 'sticker', fonts: { title: 'Caveat', data: 'Caveat', note: 'Caveat' },
    titleUppercase: false, statsStyle: columns(30), textColor: '#3a2a1c', route: line('#3a2a1c', 8, undefined, { pen: 1, echo: { width: 0.45, opacity: 0.5, dx: 3, dy: 6 } }), frame: POLAROID,
    gradient: flat('#efe6d2', 'none', 6), layoutKey: 'c5', pointStyle: points('polaroid'), iconFinish: 'ink' }),

  template({ id: 'retro70', name: 'Retro 70.', desc: 'templates.retro70', group: 'poster', fonts: { title: 'Shrikhand', data: 'Rubik', note: 'Rubik' },
    titleUppercase: false, textColor: YELLOW, statsStyle: columns(32), route: line(YELLOW, 16, undefined, { casing: casing(12, RED) }), gradient: { ...BROWN, from: '#8b6f4a', to: '#4a3b28', grain: 28 }, photoLook: { grade: 'warm', fade: 0, grain: 28 },
    pointStyle: points('polaroid'), titleEffect: { outline: { color: RED, width: 6 }, hardShadow: shadow(15, RED) }, iconFinish: 'sticker' }),
  template({ id: 'dokument', name: 'Dokument', desc: 'templates.dokument', group: 'poster', fonts: { title: 'Special Elite', data: 'Special Elite', note: 'Special Elite' },
    titleUppercase: false, statsStyle: columns(28), textColor: '#f3ef8a', route: line('#f3ef8a', 6), gradient: { ...BROWN, from: '#8a8378', to: '#4d4840', grain: 22 }, photoLook: { grade: 'cool', fade: 25, grain: 22 },
    pointStyle: points('label'), iconFinish: 'line', titleEffect: { typing: { cps: 12 } }, stamp: true }),
  template({ id: 'gravel', name: 'Plakat gravel', desc: 'templates.gravel', group: 'poster', fonts: { title: 'Bagel Fat One', data: 'Rubik', note: 'Rubik' },
    titleUppercase: true, statsStyle: columns(36), textColor: '#ffffff', titleColor: YELLOW, route: line(YELLOW, 22), gradient: { ...BROWN, from: '#9a7a52', to: '#5c4930' }, photoLook: { grade: 'vivid', fade: 0, grain: 0 },
    pointStyle: points('square'), titleEffect: { hardShadow: { dx: 0, dy: 9, color: 'rgba(120,80,0,0.45)' }, warp: { kind: 'wave', amount: 15, length: 3.4 } }, iconFinish: 'sticker' }),
  // Bikepacking zine (white on photo): sporty slanted grotesque for the title, plain grotesque for the numbers.
  template({ id: 'zin-sport', name: 'Zin sportowy', desc: 'templates.zin-sport', group: 'poster', fonts: { title: 'Archivo', data: 'Inter', note: 'Rubik' },
    titleUppercase: true, titleItalic: true, textColor: '#ffffff', route: line('#ffffff', 4), gradient: flat('#1d2a1f'), pointStyle: points('label'), iconFinish: 'line',
    titleEffect: { hardShadow: shadow(4, 'rgba(0,0,0,0.45)') } }),
  // Marker zine: fat rounded marker title, hand-written place labels, white route drawn freehand.
  template({ id: 'zin-flamaster', name: 'Zin flamaster', desc: 'templates.zin-flamaster', group: 'poster', fonts: { title: 'Gluten', data: 'Inter', note: 'Kalam' },
    titleUppercase: true, textColor: '#ffffff', route: line('#ffffff', 7, undefined, { pen: 1 }), gradient: flat('#14261a'), pointStyle: points('circle'), iconFinish: 'line' }),
]
