import { useEffect } from 'react'
import { create } from 'zustand'
import { currentLocale } from '../../i18n'
import { fetchSummit, summitKey, type SummitCandidate, type SummitQuery } from './providers/summits'
import { statsOf, type SectionData } from './data'
import type { TrackSection } from '../../core/model/sections'

type Lookup = { status: 'loading' } | { status: 'done'; candidates: SummitCandidate[] } | { status: 'failed' }

// Kept for the session: a top asked once is not asked again, whichever project it belongs to.
interface SummitNames {
  byKey: Record<string, Lookup>
  put: (entries: Record<string, Lookup>) => void
}

export const useSummitNames = create<SummitNames>((set) => ({
  byKey: {},
  put: (entries) => set((s) => ({ byKey: { ...s.byKey, ...entries } })),
}))

// The top of a stretch: its highest point, where a pass or a summit would be.
export function topKey(data: SectionData, startIdx: number, endIdx: number): string | null {
  const stats = statsOf(data, startIdx, endIdx)
  const p = stats ? data.points[stats.summitIdx] : null
  return p ? summitKey(p.lat, p.lon) : null
}

function topQuery(data: SectionData, startIdx: number, endIdx: number): SummitQuery | null {
  const stats = statsOf(data, startIdx, endIdx)
  const p = stats ? data.points[stats.summitIdx] : null
  return p ? { key: summitKey(p.lat, p.lon), lat: p.lat, lon: p.lon } : null
}

// Asks the map once for every top not looked up yet; a top already asked is skipped, so running often is cheap.
// A failure leaves the fallback names, quietly.
export function useSummitLookup(data: SectionData | null, ranges: { startIdx: number; endIdx: number }[], enabled: boolean) {
  useEffect(() => {
    if (!enabled || !data) return
    const known = useSummitNames.getState().byKey
    const queries = new Map<string, SummitQuery>()
    for (const r of ranges) {
      const q = topQuery(data, r.startIdx, r.endIdx)
      if (q && !known[q.key]) queries.set(q.key, q)
    }
    if (!queries.size) return
    const list = [...queries.values()]
    const { put } = useSummitNames.getState()
    put(Object.fromEntries(list.map((q) => [q.key, { status: 'loading' } as Lookup])))
    // One top after another, not all at once. Not aborted when the page closes: the answers are kept for next time.
    void (async () => {
      const lang = currentLocale().slice(0, 2)
      for (const q of list) {
        try {
          put({ [q.key]: { status: 'done', candidates: await fetchSummit(q, lang, new AbortController().signal) } })
        } catch {
          put({ [q.key]: { status: 'failed' } })
        }
      }
    })()
  }, [enabled, data, ranges])
}

export function useTopLookup(data: SectionData | null, startIdx: number, endIdx: number): Lookup | null {
  const key = data ? topKey(data, startIdx, endIdx) : null
  return useSummitNames((s) => (key ? (s.byKey[key] ?? null) : null))
}

// The map's best guess for an unnamed section; a typed or chosen name always wins.
export function osmGuess(section: Pick<TrackSection, 'nameSource'>, lookup: Lookup | null): SummitCandidate | null {
  if (section.nameSource !== 'auto' || lookup?.status !== 'done') return null
  return lookup.candidates[0] ?? null
}
