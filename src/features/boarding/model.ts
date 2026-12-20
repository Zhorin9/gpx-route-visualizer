import { kmBetween } from '../../utils/gpx'
import { placeCode } from '../../utils/placeCode'
import type { GpxPoint, TrackPart, TravelModeId } from '../../types'

// A boarding pass for one leg of the trip: a flight, a train or a ferry. Generic on purpose: no airline,
// carrier or logo, only the trip's own places and the person's jokes.
export type BoardingVariant = 'plane' | 'rail'

export interface BoardingFields {
  from: string
  to: string
  fromCode: string
  toCode: string
  date: string
  distance: string
  passenger: string
  seat: string
  // The gate on a plane pass, the carriage on a rail one.
  gate: string
  klass: string
  boarding: string
}

export interface BoardingPass {
  id: number
  x: number
  y: number
  width: number
  rotation: number
  // The track part (a planned leg) it was made from; null for one filled in by hand.
  partId: number | null
  variant: BoardingVariant
  // Typed values; an empty one shows what the leg gives.
  fields: BoardingFields
  stamp: boolean
  // The accent; the project's own when null.
  color: string | null
}

export interface LegInfo {
  from: string
  to: string
  mode: TravelModeId
  km: number
  date: string
  points: GpxPoint[]
}

export const BOARDING_KIND = 'boardingPass'
export const boardingKind = (id: number) => `${BOARDING_KIND}:${id}`
export const boardingIdOf = (kind: string): number | null => (kind.startsWith(`${BOARDING_KIND}:`) ? Number(kind.slice(BOARDING_KIND.length + 1)) : null)

export const EMPTY_FIELDS: BoardingFields = { from: '', to: '', fromCode: '', toCode: '', date: '', distance: '', passenger: '', seat: '', gate: '', klass: '', boarding: '' }

// The pass's height for each unit of its width.
export const ASPECT: Record<BoardingVariant, number> = { plane: 0.42, rail: 0.38 }
export const DEFAULT_WIDTH: Record<BoardingVariant, number> = { plane: 820, rail: 680 }

const TRAVEL_MODES: TravelModeId[] = ['plane', 'train', 'ferry']

export const variantOf = (mode: TravelModeId | null): BoardingVariant => (mode === 'train' ? 'rail' : 'plane')

// What a planned leg says about itself; null for a GPX file, which has no stops to name.
export function legInfo(part: TrackPart, points: GpxPoint[]): LegInfo | null {
  const stops = part.plan?.stops.filter((s) => !s.via) ?? []
  if (!part.plan || stops.length < 2) return null
  let km = 0
  for (let i = 1; i < points.length; i++) km += kmBetween(points[i - 1], points[i])
  const time = points.find((p) => p.time != null)?.time
  const day = time == null ? '' : new Date(time).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' })
  return { from: stops[0].name, to: stops[stops.length - 1].name, mode: part.plan.mode, km, date: day, points }
}

// The leg a new pass is for: a flight, train or ferry first, then any planned leg; null when there is none.
export function firstLeg(parts: TrackPart[]): TrackPart | null {
  return parts.find((p) => p.plan && TRAVEL_MODES.includes(p.plan.mode)) ?? parts.find((p) => p.plan) ?? null
}

// What the pass shows: a typed value wins, an empty one takes the leg's. Codes come from the names shown.
export function resolveFields(fields: BoardingFields, leg: LegInfo | null, formatKm: (km: number) => string): BoardingFields {
  const from = fields.from || leg?.from || ''
  const to = fields.to || leg?.to || ''
  return {
    ...fields,
    from,
    to,
    fromCode: fields.fromCode || placeCode(from),
    toCode: fields.toCode || placeCode(to),
    date: fields.date || leg?.date || '',
    distance: fields.distance || (leg && leg.km > 0 ? formatKm(leg.km) : ''),
  }
}

const ends = (part: TrackPart) => {
  const stops = part.plan?.stops.filter((s) => !s.via) ?? []
  return stops.length ? { first: stops[0], last: stops[stops.length - 1] } : null
}

// A leg rebuilt with a new end gets a new id; its passes follow the leg that starts (or else ends) where theirs
// did. A pass whose leg is gone for good becomes one filled in by hand, keeping the names it showed.
export function followLegs(passes: BoardingPass[], before: TrackPart[], after: TrackPart[]): BoardingPass[] {
  return passes.map((pass) => {
    if (pass.partId == null || after.some((p) => p.id === pass.partId)) return pass
    const old = before.find((p) => p.id === pass.partId)
    const was = old ? ends(old) : null
    if (!was) return pass
    const match = after.find((p) => ends(p)?.first.id === was.first.id) ?? after.find((p) => ends(p)?.last.id === was.last.id)
    if (match) return { ...pass, partId: match.id }
    return { ...pass, partId: null, fields: { ...pass.fields, from: pass.fields.from || was.first.name, to: pass.fields.to || was.last.name } }
  })
}
