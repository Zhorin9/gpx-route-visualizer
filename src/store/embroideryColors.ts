import { EMBROIDERY_LOOKS, type EmbroiderySettings } from '../core/model/embroidery'
import { embroideryOf, type MapSettings } from '../core/model/map'
import { PAPER_LOOKS } from '../core/model/paper'
import { toneOf, type Tone } from '../utils/color'
import type { StatsStyle } from '../types'
import type { AppState } from './types'

type Ground = Pick<AppState, 'collage' | 'map'>

const on = ({ collage, map }: Ground) => collage.bgKind === 'map' && map.kind === 'embroidery'
const lookOf = (map: MapSettings) => EMBROIDERY_LOOKS[embroideryOf(map).palette]
// The ground these texts were made for.
const groundOf = (stats: StatsStyle): Tone => (toneOf(stats.color) === 'dark' ? 'light' : 'dark')

function recolored(s: AppState, patch: Partial<AppState>, route: string | null, title: string | null, embroidery?: EmbroiderySettings): Partial<AppState> {
  const texts = patch.texts ?? s.texts
  return {
    ...patch,
    ...(route && { routeStyle: { ...(patch.routeStyle ?? s.routeStyle), color: route } }),
    ...(title && { texts: texts.map((t) => (t.role === 'title' ? { ...t, color: title } : t)) }),
    ...(embroidery && { map: { ...(patch.map ?? s.map), embroidery } }),
  }
}

// What a new route's title is written in: the embroidery's own thread while it holds the others' colours, else null.
export const sewnTitleColor = (s: AppState): string | null => (on(s) && embroideryOf(s.map).kept ? lookOf(s.map).title : null)

// `patch` changes the background. An embroidery that comes brings its colours of the route and the title and keeps
// those it replaced; when it goes they return, or the texts' ink where the new ground is of the other tone.
// A colour picked on the embroidery is the user's and stays.
export function withEmbroideryColors(s: AppState, patch: Partial<AppState>): Partial<AppState> {
  const next: Ground = { collage: patch.collage ?? s.collage, map: patch.map ?? s.map }
  const [was, is] = [on(s), on(next)]
  if (!was && !is) return patch
  const title = s.texts.find((t) => t.role === 'title')?.color ?? null
  const route = s.routeStyle.color
  const settings = embroideryOf(next.map)

  if (!was) {
    if (!s.collage.autoContrast) return patch
    const look = lookOf(next.map)
    const papers = s.collage.bgKind === 'map' && s.map.kind === 'paper' && Object.values(PAPER_LOOKS).some((p) => p.thread === route)
    const ink = s.statsStyle.color
    const kept = { tone: groundOf(s.statsStyle), route: papers || route === ink ? null : route, title: title === ink ? null : title }
    return recolored(s, patch, look.route, look.title, { ...settings, kept })
  }

  const from = lookOf(s.map)
  const ours = { route: !!settings.kept && route === from.route, title: !!settings.kept && title === from.title }
  if (is) {
    const look = lookOf(next.map)
    return look === from ? patch : recolored(s, patch, ours.route ? look.route : null, ours.title ? look.title : null)
  }
  const { kept, ...rest } = settings
  if (!kept) return patch
  const stats = patch.statsStyle ?? s.statsStyle
  const back = (color: string | null) => (color && kept.tone === groundOf(stats) ? color : stats.color)
  // The paper mountains bring a thread of their own.
  const threaded = next.collage.bgKind === 'map' && next.map.kind === 'paper' && s.collage.autoContrast
  return recolored(s, patch, ours.route && !threaded ? back(kept.route) : null, ours.title ? back(kept.title) : null, rest)
}
