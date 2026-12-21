import { IDENTITY_TRANSFORM, STYLE_PRESETS, nextId } from '../defaults'
import { dayBreaks, selectRouteDays, selectTrack, trackDays } from '../derived'
import { DEFAULT_LABEL_FIELDS, MAX_SECTIONS, clipToBreaks, nextSectionColor, type TrackSection } from '../../features/sections/model'
import type { RouteSlice, SliceContext } from '../types'

export function createRouteSlice({ get, commit }: SliceContext): RouteSlice {
  return {
    updateRouteStyle: (patch) =>
      commit(`routeStyle:${Object.keys(patch).join()}`, (s) => ({ routeStyle: { ...s.routeStyle, ...patch, ...(patch.color ? { styleColor: patch.color } : null) } })),
    applyStylePreset: (preset) =>
      commit(`preset:${preset}`, (s) => ({ routeStyle: { ...s.routeStyle, ...STYLE_PRESETS[preset] } })),
    setKmInterval: (value) => commit('kmInterval', { kmInterval: value }),
    setRouteTransform: (transform) => commit('route:transform', { routeTransform: transform }),
    resetRouteTransform: () => commit('route:reset', { routeTransform: IDENTITY_TRANSFORM }),
    setRange: (range) => commit('range', { range }),
    setProgress: (value) => commit('progress', { progress: value }),

    addSection: (startIdx, endIdx, init) => {
      const s = get()
      const count = selectTrack(s)?.points.length ?? 0
      if (s.sections.length >= MAX_SECTIONS || count < 2) return null
      const lo = Math.max(0, Math.round(Math.min(startIdx, endIdx)))
      const hi = Math.min(count - 1, Math.round(Math.max(startIdx, endIdx)))
      const [from, to] = clipToBreaks(lo, hi, dayBreaks(selectRouteDays(s)))
      if (to <= from) return null
      const section: TrackSection = {
        name: '',
        nameSource: 'auto',
        color: nextSectionColor(s.sections.map((x) => x.color), s.routeStyle.color),
        style: 'color',
        label: true,
        labelVariant: 'legend',
        labelFields: DEFAULT_LABEL_FIELDS,
        ...init,
        id: nextId(s.sections),
        startIdx: from,
        endIdx: to,
      }
      commit(`section:add:${section.id}`, { sections: [...s.sections, section] })
      return section.id
    },
    updateSection: (id, patch) =>
      commit(`section:${id}:${Object.keys(patch).join()}`, (s) => ({ sections: s.sections.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
    removeSection: (id) => commit('section:remove', (s) => ({ sections: s.sections.filter((x) => x.id !== id) })),

    selectDay: (dayIndex) => {
      const day = trackDays(selectTrack(get()))[dayIndex]
      if (!day) return
      commit('range:day', (s) => ({
        range: { start: day.startIdx, end: day.endIdx },
        // Keep a custom label, just swap its number ("DZIEŃ 1" → "DZIEŃ 3").
        statsContent: { ...s.statsContent, dayLabel: s.statsContent.dayLabel.replace(/\d+/, String(dayIndex + 1)) },
      }))
    },
  }
}
