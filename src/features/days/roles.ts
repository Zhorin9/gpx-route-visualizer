import { INK, PAPER, contrastRatio, gradientLine, mixHex, toneOf } from '../../utils/color'
import { clamp01 } from '../../utils/math'
import type { DaysInks, GradientStyle, OwnLook } from '../../types'

export interface DayRoles {
  // Two ends of the ground; the same colour when it is flat.
  from: string
  to: string
  angle: number
  pattern: GradientStyle['pattern']
  // The ground is a colour the user picked, so no layout may shade it.
  picked?: true
  on: string
  echo: string
  paper: string
  ink: string
  deep: string
  onDeep: string
  accent: string
  profile: string
  // Drawn exactly as picked; only the board shifts what lies off its dark tiles, where one colour can't always read.
  inks?: DaysInks
}

type Preset = Omit<DayRoles, 'from' | 'to' | 'angle' | 'pattern' | 'inks'> & { ground: string }

export const DAY_PRESETS = {
  brick: { ground: '#9a3a2d', on: '#fff6ec', echo: '#d98a78', paper: '#f7f2ea', ink: '#241313', deep: '#511827', onDeep: '#fff1e4', accent: '#8d1f33', profile: '#eadfd3' },
  forest: { ground: '#24513d', on: '#f3f0dc', echo: '#6f9a7f', paper: '#f1eedb', ink: '#14251c', deep: '#10291f', onDeep: '#f4c65a', accent: '#2c6a4b', profile: '#dcdfc3' },
  sea: { ground: '#1f6f9c', on: '#f4fbff', echo: '#7fb8d6', paper: '#f3f8f9', ink: '#0e2738', deep: '#0d3350', onDeep: '#ffffff', accent: '#d2452f', profile: '#d6e6ec' },
  sun: { ground: '#f4b81d', on: '#1c1814', echo: '#b98200', paper: '#fffaf0', ink: '#1c1814', deep: '#1c1814', onDeep: '#f4b81d', accent: '#c43a16', profile: '#f6e6bd' },
  night: { ground: '#11131d', on: '#f3efe6', echo: '#4d5270', paper: '#232739', ink: '#f3efe6', deep: '#ff7a3a', onDeep: '#160d08', accent: '#ff9258', profile: '#333955' },
  raspberry: { ground: '#f0a9b8', on: '#4c1437', echo: '#c96c88', paper: '#fff6f4', ink: '#3a0f2a', deep: '#5a1741', onDeep: '#ffd7dc', accent: '#b3224f', profile: '#f8dcdf' },
} satisfies Record<string, Preset>

export type DayPresetId = keyof typeof DAY_PRESETS

export const presetLook = (id: DayPresetId, font?: string): OwnLook => {
  const p = DAY_PRESETS[id]
  return { paper: p.ground, ink: p.on, accent: p.accent, font, preset: id }
}

const worst = (color: string, grounds: string[]) => Math.min(...grounds.map((g) => contrastRatio(color, g)))

// Moves a colour toward white or black only as far as it takes to read on every ground given, so its hue stays.
export function readable(color: string, grounds: string | string[], min = 4.5): string {
  const list = Array.isArray(grounds) ? grounds : [grounds]
  if (worst(color, list) >= min) return color
  const to = worst('#ffffff', list) > worst('#000000', list) ? '#ffffff' : '#000000'
  for (let t = 0.05; t < 1; t += 0.05) {
    const mixed = mixHex(color, to, t)
    if (worst(mixed, list) >= min) return mixed
  }
  return to
}

const mostReadable = (ground: string, colors: string[]) => colors.map((c) => readable(c, ground)).sort((a, b) => contrastRatio(b, ground) - contrastRatio(a, ground))[0]

// The ground's colour at a point of the frame, for text to be checked against what it stands on.
export function groundAt(roles: Pick<DayRoles, 'from' | 'to' | 'angle'>, x: number, y: number, w: number, h: number): string {
  if (roles.from === roles.to) return roles.from
  const { start, end } = gradientLine(roles.angle, w, h)
  const dx = end.x - start.x
  const dy = end.y - start.y
  return mixHex(roles.from, roles.to, clamp01(((x - start.x) * dx + (y - start.y) * dy) / (dx * dx + dy * dy)))
}

// A ready-made set keeps its cards on a ground of another colour; only what lies straight on the ground adjusts.
export function rolesOn(look: OwnLook, ground: string): DayRoles {
  const flat = { from: ground, to: ground, angle: 180, pattern: 'none', picked: true } as const
  const ink = toneOf(ground) === 'dark' ? PAPER : INK
  if (!look.preset || !(look.preset in DAY_PRESETS)) return { ...rolesOf({ ...look, paper: ground, ink, preset: undefined }), ...flat }
  const set = rolesOf(look)
  const on = contrastRatio(set.on, ground) >= 4.5 ? set.on : readable(ink, ground)
  return { ...set, ...flat, on, echo: mixHex(ground, on, 0.38) }
}

export function withInks(roles: DayRoles, inks: DaysInks | undefined): DayRoles {
  if (!inks) return roles
  const { title, text, dates } = inks
  return { ...roles, inks, ink: text ?? roles.ink, onDeep: dates ?? roles.onDeep, echo: title ? mixHex(mixHex(roles.from, roles.to), title, 0.38) : roles.echo }
}

// The colour roles of the slide from the project's (or the slide's own) few colours; a ready-made set brings all of its own.
export function rolesOf(look: OwnLook, gradient: GradientStyle | null = null): DayRoles {
  const preset = look.preset && look.preset in DAY_PRESETS ? DAY_PRESETS[look.preset as DayPresetId] : null
  if (preset) {
    const { ground, ...rest } = preset
    return { ...rest, from: ground, to: ground, angle: 180, pattern: 'none' }
  }
  const from = gradient?.from ?? look.paper
  const to = gradient?.to ?? look.paper
  const ground = mixHex(from, to)
  const on = readable(look.ink, ground)
  // From the darker end of a gradient: its middle would give a card neither light nor dark, where no ink reads well.
  const darker = contrastRatio(from, '#000000') < contrastRatio(to, '#000000') ? from : to
  const paper = toneOf(ground) === 'dark' ? mixHex(darker, on, 0.13) : mixHex(ground, '#ffffff', 0.6)
  // A route in the paper's own colour would leave the date blocks without an edge.
  const deep = contrastRatio(look.accent, paper) < 1.8 ? on : look.accent
  let shade = 0.16
  while (shade > 0.02 && worst(readable(look.ink, [paper, mixHex(paper, deep, shade)]), [paper, mixHex(paper, deep, shade)]) < 4.5) shade /= 2
  const profile = mixHex(paper, deep, shade)
  return {
    from,
    to,
    angle: gradient?.angle ?? 180,
    pattern: gradient?.pattern ?? 'none',
    on,
    echo: mixHex(ground, on, 0.38),
    paper,
    ink: readable(look.ink, [paper, profile]),
    deep,
    onDeep: mostReadable(deep, [from, '#ffffff', '#111111']),
    accent: readable(deep, paper),
    profile,
  }
}
