import { describe, expect, it } from 'vitest'
import { EMPTY_FIELDS, firstLeg, followLegs, legInfo, resolveFields, variantOf, type BoardingPass } from './model'
import type { GpxPoint, TrackPart, TravelModeId } from '../../types'

const stop = (id: number, name: string, via = false) => ({ id, name, lat: 50 + id, lon: 20 - id * 10, via })
const part = (id: number, mode: TravelModeId, stops = [stop(1, 'Kraków'), stop(2, 'x', true), stop(3, 'Reykjavík')]): TrackPart => ({
  id,
  name: '',
  color: '',
  dashed: false,
  visible: true,
  sourceKey: `k${id}`,
  plan: { mode, stops },
})
const points: GpxPoint[] = [
  { lat: 50, lon: 20, ele: 0, time: Date.UTC(2026, 7, 12, 8) },
  { lat: 64, lon: -22, ele: 0, time: Date.UTC(2026, 7, 12, 12) },
]

describe('legInfo', () => {
  it('names the leg by its first and last stops, skipping via points', () => {
    const leg = legInfo(part(1, 'plane'), points)
    expect(leg).toMatchObject({ from: 'Kraków', to: 'Reykjavík', mode: 'plane', date: '12.08' })
    expect(leg?.km).toBeGreaterThan(2000)
  })

  it('knows nothing of a GPX file', () => {
    expect(legInfo({ ...part(1, 'plane'), plan: undefined }, points)).toBeNull()
  })
})

describe('firstLeg', () => {
  it('prefers a flight, train or ferry to a drive', () => {
    expect(firstLeg([part(1, 'car'), part(2, 'train')])?.id).toBe(2)
    expect(firstLeg([part(1, 'car')])?.id).toBe(1)
    expect(firstLeg([])).toBeNull()
  })
})

describe('variantOf', () => {
  it('draws a train as a rail ticket and the rest as a pass', () => {
    expect(variantOf('train')).toBe('rail')
    expect(variantOf('ferry')).toBe('plane')
    expect(variantOf(null)).toBe('plane')
  })
})

describe('resolveFields', () => {
  const leg = legInfo(part(1, 'plane'), points)
  const km = (n: number) => `${Math.round(n)} km`

  it('fills empty fields from the leg, codes included', () => {
    const f = resolveFields(EMPTY_FIELDS, leg, km)
    expect([f.from, f.to, f.fromCode, f.toCode, f.date]).toEqual(['Kraków', 'Reykjavík', 'KRA', 'REY', '12.08'])
    expect(f.distance).toMatch(/km$/)
  })

  it('keeps what was typed over the leg', () => {
    const f = resolveFields({ ...EMPTY_FIELDS, fromCode: 'KRK', toCode: 'KEF', distance: 'daleko' }, leg, km)
    expect([f.fromCode, f.toCode, f.distance]).toEqual(['KRK', 'KEF', 'daleko'])
  })

  it('works by hand without a leg', () => {
    const f = resolveFields({ ...EMPTY_FIELDS, from: 'Łódź', to: 'Gdańsk' }, null, km)
    expect([f.fromCode, f.toCode, f.distance]).toEqual(['LOD', 'GDA', ''])
  })
})

describe('followLegs', () => {
  const pass = (partId: number | null): BoardingPass => ({ id: 1, slide: 'a', x: 0, y: 0, width: 820, rotation: 0, partId, variant: 'plane', fields: { ...EMPTY_FIELDS, fromCode: 'KRK' }, stamp: true, color: null })
  const flight = part(7, 'plane', [stop(1, 'Kraków'), stop(3, 'Reykjavík')])

  it('follows a leg whose end moved (Reykjavík → Keflavík), keeping what was typed', () => {
    const rebuilt = part(9, 'plane', [stop(1, 'Kraków'), stop(4, 'Keflavík')])
    expect(followLegs([pass(7)], [flight], [rebuilt])[0]).toMatchObject({ partId: 9, fields: { fromCode: 'KRK' } })
  })

  it('follows a leg whose start moved by its end', () => {
    const rebuilt = part(9, 'plane', [stop(5, 'Katowice'), stop(3, 'Reykjavík')])
    expect(followLegs([pass(7)], [flight], [rebuilt])[0].partId).toBe(9)
  })

  it('turns a pass whose leg is gone into one by hand that keeps its names', () => {
    const other = part(9, 'train', [stop(5, 'Oslo'), stop(6, 'Bergen')])
    expect(followLegs([pass(7)], [flight], [other])[0]).toMatchObject({ partId: null, fields: { from: 'Kraków', to: 'Reykjavík', fromCode: 'KRK' } })
  })

  it('leaves passes on kept legs and hand-made ones alone', () => {
    const passes = [pass(7), pass(null)]
    expect(followLegs(passes, [flight], [flight])).toEqual(passes)
  })
})
