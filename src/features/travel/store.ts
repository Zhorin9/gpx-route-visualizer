import i18n from '../../i18n'
import { IDENTITY_TRANSFORM, makeTitle, makeWaypoint, nextId } from '../../store/defaults'
import { joinTrack, type JoinedTrack } from '../../store/derived'
import { newSourceKey, settleParts } from '../../store/slices/routeSourceSlice'
import { defaultTitlePlace } from '../../core/formats/registry'
import { posAtDistance } from '../../utils/geometry'
import { cumulativeDistanceKm } from '../../utils/gpx'
import type { SliceContext } from '../../store/types'
import type { GpxPoint, Stop, TrackPart, TravelModeId, TravelPlan, Waypoint } from '../../types'
import type { TrackSection } from '../../core/model/sections'
import { journeyOf, legName, legPlans, named, sameLeg, updateStop, type Journey } from './model/journey'
import { buildLeg, lineOf, onGround, travelMode } from './model/modes'
import { scheduleSeconds, tripSchedule } from '../animation/model/schedule'
import { withRouteClip } from '../animation/store'
import { clamp } from '../../utils/math'
import { followLegs } from '../boarding/model'

export type TravelSelection = { kind: 'leg'; index: number } | { kind: 'stop'; id: number }

export interface TravelSlice {
  // First stop of a trip with no second one yet: not a route, so kept outside the document.
  draftStop: Stop | null
  travelBusy: boolean
  travelError: string
  travelSelection: TravelSelection | null
  // How the leg to the next added stop is travelled while the trip has one stop.
  nextMode: TravelModeId
  // The leg the next stop goes into, from the search or a click on the map; null adds it at the end.
  travelInsert: number | null
  // The stop the next click on the map moves.
  travelPick: number | null
  // The first leg the route service couldn't route.
  travelFailedLeg: number | null
  // The trip as changed, shown while its new legs are being routed.
  travelPending: Journey | null
  selectTravel: (selection: TravelSelection | null) => void
  setTravelInsert: (index: number | null) => void
  setTravelPick: (id: number | null) => void
  setNextMode: (mode: TravelModeId) => void
  // Gives a stop its place's name once it is known; the stop is on the map before that.
  nameStop: (id: number, lookup: Promise<string>) => void
  // `atStart` places the trip before the GPX files (a flight to the start).
  setJourney: (journey: Journey, label: string, options?: { atStart?: boolean }) => Promise<void>
}

// Estimated times start on the morning of the day the leg was planned.
function morning(): number {
  const d = new Date()
  d.setHours(8, 0, 0, 0)
  return d.getTime()
}

function kmAt(cum: Float64Array, pos: number): number {
  const i = clamp(Math.floor(pos), 0, cum.length - 1)
  const next = Math.min(cum.length - 1, i + 1)
  return cum[i] + (cum[next] - cum[i]) * (pos - i)
}

// Where a track position lands on the rebuilt route: the same point of an untouched part, the same share of the distance
// along a rebuilt one. Null when its part is gone. `partId` says which part it landed in.
function movePosition(pos: number, before: JoinedTrack | null, after: JoinedTrack, cache: Record<string, GpxPoint[]>): { pos: number; partId: number } | null {
  const old = before?.parts.find((p) => pos >= p.startIdx && pos <= p.endIdx)
  const now = old && after.parts.find((p) => p.id === old.id)
  if (!old || !now) return null
  if (old.sourceKey === now.sourceKey) return { pos: pos - old.startIdx + now.startIdx, partId: now.id }
  const from = cumulativeDistanceKm(cache[old.sourceKey])
  const to = cumulativeDistanceKm(cache[now.sourceKey])
  const share = kmAt(from, pos - old.startIdx) / (from[from.length - 1] || 1)
  return { pos: now.startIdx + posAtDistance(to, 0, to.length - 1, share * to[to.length - 1]), partId: now.id }
}

// A stop's label follows its stop; any other place keeps its share of the distance along a rebuilt part.
function moveWaypoints(waypoints: Waypoint[], before: JoinedTrack | null, after: JoinedTrack, cache: Record<string, GpxPoint[]>, stopPos: Map<number, number>) {
  return waypoints.flatMap((w): Waypoint[] => {
    if (w.stopId != null) {
      const pos = stopPos.get(w.stopId)
      return pos == null ? [] : [{ ...w, trackPos: pos }]
    }
    const moved = movePosition(w.trackPos, before, after, cache)
    return moved ? [{ ...w, trackPos: moved.pos }] : []
  })
}

// A section keeps its stretch the same way; one whose part is gone, or that no longer fits in one part, goes.
export function moveSections(sections: TrackSection[], before: JoinedTrack | null, after: JoinedTrack | null, cache: Record<string, GpxPoint[]>): TrackSection[] {
  if (!after) return []
  return sections.flatMap((section): TrackSection[] => {
    const start = movePosition(section.startIdx, before, after, cache)
    const end = movePosition(section.endIdx, before, after, cache)
    if (!start || !end || start.partId !== end.partId) return []
    const startIdx = Math.round(start.pos)
    const endIdx = Math.round(end.pos)
    return endIdx > startIdx ? [{ ...section, startIdx, endIdx }] : []
  })
}

function stopPositions(parts: JoinedTrack['parts']): Map<number, number> {
  const at = new Map<number, number>()
  for (const p of parts) {
    if (!p.plan) continue
    const { stops } = p.plan
    if (!at.has(stops[0].id)) at.set(stops[0].id, p.startIdx)
    if (!at.has(stops[stops.length - 1].id)) at.set(stops[stops.length - 1].id, p.endIdx)
  }
  return at
}

interface BuiltLeg {
  points: GpxPoint[]
  // Why the leg is a straight line instead of the way asked for.
  failure?: string
}

interface LegBuild {
  plan: TravelPlan
  built: Promise<BuiltLeg>
  abort: () => void
}

function startLeg(plan: TravelPlan, start: number): LegBuild {
  const controller = new AbortController()
  const ctx = { profile: plan.profile, options: plan.options, signal: controller.signal }
  const built = buildLeg(plan, ctx, start).then(
    (points): BuiltLeg => ({ points }),
    async (err): Promise<BuiltLeg> => {
      if (controller.signal.aborted) throw err
      // The leg stays on the route as a straight line; the person picks another way for it.
      return { points: await buildLeg({ ...plan, line: 'straight' }, ctx, start), failure: err instanceof Error ? err.message : i18n.t('travel.errors.routeFailed') }
    },
  )
  // A replaced leg is no longer awaited by anyone.
  built.catch(() => undefined)
  return { plan, built, abort: () => controller.abort() }
}

// Legs being routed: a newer change goes on waiting for those it still has.
let building: LegBuild[] = []
let changes = 0
const naming = new Map<number, Promise<void>>()
// Every stop edit is its own undo step; only dragging a stop on the map collapses into one.
let edits = 0

export function createTravelSlice({ set, get, commit }: SliceContext): TravelSlice {
  return {
    draftStop: null,
    travelBusy: false,
    travelError: '',
    travelSelection: null,
    nextMode: 'car',
    travelInsert: null,
    travelPick: null,
    travelFailedLeg: null,
    travelPending: null,
    selectTravel: (travelSelection) => set({ travelSelection }),
    setTravelInsert: (travelInsert) => set({ travelInsert, travelPick: null }),
    setTravelPick: (travelPick) => set({ travelPick, travelInsert: null }),
    setNextMode: (nextMode) => set({ nextMode }),

    nameStop: (id, lookup) => {
      const stopNow = () => get().travelPending?.stops.find((s) => s.id === id)
      const from = stopNow()?.name
      const done: Promise<void> = lookup.then((name) => {
        if (naming.get(id) !== done) return
        naming.delete(id)
        const pending = get().travelPending
        // A name typed in the meantime stays.
        if (pending && stopNow()?.name === from) set({ travelPending: updateStop(pending, id, { name }) })
      })
      naming.set(id, done)
    },

    setJourney: async (journey, label, options) => {
      const change = ++changes
      const oldPlans = (get().routeSource?.parts ?? []).filter((p) => p.plan)
      const start = morning()
      set({ travelBusy: true, travelError: '', travelFailedLeg: null, travelPending: journey })

      const wanted = legPlans(journey).map((plan) => {
        const reuse = oldPlans.find((p) => sameLeg(p.plan as TravelPlan, plan))
        return reuse ? { reuse } : { build: building.find((b) => sameLeg(b.plan, plan)) ?? startLeg(plan, start) }
      })
      const builds = wanted.flatMap((w) => w.build ?? [])
      building.filter((b) => !builds.includes(b)).forEach((b) => b.abort())
      building = builds

      const results = await Promise.all(wanted.map(async (w): Promise<{ reuse?: TrackPart } & Partial<BuiltLeg>> => (w.build ? w.build.built : { reuse: w.reuse }))).catch(() => null)
      if (!results || change !== changes) return
      await Promise.all(journey.stops.map((stop) => naming.get(stop.id)))
      if (change !== changes) return
      building = []

      // The same trip, with the names found in the meantime.
      const final = get().travelPending ?? journey
      const errors: string[] = []
      const built = legPlans(final).map((plan, i) => {
        const { failure, ...leg } = results[i]
        if (failure == null) return { plan, ...leg }
        errors.push(i18n.t('travel.errors.legFailed', { leg: legName(plan), reason: failure }))
        return { plan: { ...plan, line: 'straight' as const }, ...leg }
      })
      const failedLeg = results.findIndex((r) => r.failure != null)

      const s = get()
      const before = s.routeSource?.parts ?? []
      const cache = { ...s.trackCache }
      // Kept parts first, so a rebuilt leg can take over the id of the one it replaces.
      const taken = new Set(built.flatMap((b) => (b.reuse ? [b.reuse.id] : [])))
      let fresh = nextId(before)
      const legs = built.map(({ plan, reuse, points }): TrackPart => {
        if (reuse) return { ...reuse, name: legName(plan), plan }
        const ends = (p: TravelPlan) => `${p.stops[0].id}-${p.stops[p.stops.length - 1].id}`
        const replaced = oldPlans.find((p) => !taken.has(p.id) && ends(p.plan as TravelPlan) === ends(plan))
        const id = replaced?.id ?? fresh++
        taken.add(id)
        const sourceKey = newSourceKey()
        cache[sourceKey] = points as GpxPoint[]
        const mode = travelMode(plan.mode)
        const sameMode = replaced?.plan?.mode === plan.mode && lineOf(replaced.plan) === lineOf(plan)
        return {
          id,
          name: legName(plan),
          color: replaced?.color ?? '',
          dashed: sameMode ? (replaced as TrackPart).dashed : mode.line.dashed || lineOf(plan) !== 'road',
          visible: replaced?.visible ?? true,
          sourceKey,
          plan,
          estimatedTime: true,
          ...(onGround(plan) ? null : { groundElevation: false as const }),
          // The mode's own marker (a plane for a flight), unless one was picked for this leg.
          vehicle: sameMode && replaced?.vehicle ? replaced.vehicle : mode.vehicle,
        }
      })

      const stops = named(final.stops)
      set({ trackCache: cache, travelBusy: false, travelPending: null, travelError: errors.join(' '), travelFailedLeg: failedLeg < 0 ? null : failedLeg, draftStop: legs.length ? null : (stops[0] ?? null) })
      if (!legs.length && !oldPlans.length) return

      const gpx = before.filter((p) => !p.plan)
      const firstPlan = before.findIndex((p) => p.plan)
      const atStart = options?.atStart ?? (firstPlan === 0 && gpx.length > 0)
      const settled = settleParts(before, atStart ? [...legs, ...gpx] : [...gpx, ...legs], s.routeStyle)
      const tripName = stops.length > 1 ? `${stops[0].name} → ${stops[stops.length - 1].name}` : null
      const name = gpx.length ? (s.routeSource?.name ?? null) : tripName
      const routeSource = settled.parts.length ? { name, parts: settled.parts } : null
      const after = joinTrack(routeSource, cache)

      // Stops new to the route (the draft too) get a label with their name; one whose label was deleted stays without.
      const oldNames = new Map(journeyOf(before, null).stops.map((st) => [st.id, st.name]))
      const newNames = new Map(stops.map((st) => [st.id, st.name]))
      const stopPos = stopPositions(after?.parts ?? [])
      const joinedBefore = joinTrack(s.routeSource, s.trackCache)
      const moved = after ? moveWaypoints(s.waypoints, joinedBefore, after, cache, stopPos) : []
      const sections = moveSections(s.sections, joinedBefore, after, cache)
      // A renamed stop renames its label too, unless the label was written by hand.
      const waypoints = moved.map((w) => {
        const name = w.stopId != null ? newNames.get(w.stopId) : undefined
        return name != null && w.text === oldNames.get(w.stopId as number) ? { ...w, text: name } : w
      })
      const known = new Set(oldNames.keys())
      for (const stop of stops) {
        const pos = stopPos.get(stop.id)
        if (known.has(stop.id) || pos == null) continue
        waypoints.push({ ...makeWaypoint(nextId(waypoints), pos), text: stop.name, stopId: stop.id })
      }

      const title = s.texts.find((t) => t.role === 'title')
      const texts = !before.length && name
        ? [...s.texts.filter((t) => t.role !== 'title'), makeTitle(nextId(s.texts), name, s.titleStyle, { slide: s.slides[0].id, ...defaultTitlePlace(s.aspectKey) })]
        : title && name && title.text === s.routeSource?.name
          ? s.texts.map((t) => (t === title ? { ...t, text: name } : t))
          : s.texts

      // The line takes as long to draw as the trip's legs and rests add up to.
      const schedule = after ? tripSchedule(after.parts) : null
      commit(label.startsWith('drag') ? `travel:${label}` : `travel:${label}:${++edits}`, {
        ...(schedule ? { animation: withRouteClip(s.animation, { duration: scheduleSeconds(schedule) }) } : null),
        routeSource,
        routeStyle: settled.routeStyle,
        range: { start: 0, end: Math.max(0, (after?.track.points.length ?? 1) - 1) },
        progress: 100,
        waypoints,
        sections,
        texts,
        boardingPasses: followLegs(s.boardingPasses, oldPlans, legs),
        ...(before.length ? null : { routeTransform: IDENTITY_TRANSFORM }),
      })
    },
  }
}
