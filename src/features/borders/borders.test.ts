import { describe, expect, it } from 'vitest'
import { boxOf } from '../map-sticker/countries'
import { routeCountries, type Country, type LonLat } from './geo'
import { borderColors, DEFAULT_BORDERS, isDimmed, BORDER_INK, BORDER_PAPER } from '../../core/model/borders'
import { countryFromNominatim } from './countries'
import { borderMarks, marksLook } from './marks'
import { parksOnRoute } from './parks'
import { stickerBorders } from '../../core/model/mapSticker'

// Two squares side by side, the border along lon 1.
const square = (code: string, x0: number): Country => {
  const rings: LonLat[][] = [[[x0, 0], [x0 + 1, 0], [x0 + 1, 1], [x0, 1], [x0, 0]]]
  return { code, name: code === 'AA' ? 'Aland' : 'Beland', rings, box: boxOf(rings) }
}
const A = square('AA', 0)
const B = square('BB', 1)

// Points every ~110 m along lat 0.5, from lon `from` to lon `to`.
function walk(from: number, to: number): LonLat[] {
  const n = Math.round(Math.abs(to - from) / 0.001)
  return Array.from({ length: n + 1 }, (_, i) => [from + ((to - from) * i) / n, 0.5] as LonLat)
}

describe('countries along a route', () => {
  it('counts each country entered and finds the crossing at the border', () => {
    const { visits, crossings } = routeCountries(walk(0.5, 1.5), [A, B])
    expect([...visits.keys()].sort()).toEqual(['AA', 'BB'])
    expect(crossings).toHaveLength(1)
    expect(crossings[0].from).toBe('AA')
    expect(crossings[0].to).toBe('BB')
    expect(crossings[0].at[0]).toBeCloseTo(1, 2)
  })

  it('ignores a dip of a few hundred metres over the border', () => {
    const route = [...walk(0.5, 1.003), ...walk(1.003, 0.5)]
    const { visits, crossings } = routeCountries(route, [A, B])
    expect([...visits.keys()]).toEqual(['AA'])
    expect(crossings).toHaveLength(0)
  })

  it('crosses twice there and back when the stay is long enough', () => {
    const route = [...walk(0.5, 1.2), ...walk(1.2, 0.5)]
    const { crossings } = routeCountries(route, [A, B])
    expect(crossings.map((c) => `${c.from}>${c.to}`)).toEqual(['AA>BB', 'BB>AA'])
  })

  it('does not cross a border over the sea', () => {
    const route = walk(0.5, 0.9).concat(walk(0.9, 0.95).map(([x]) => [x, 5] as LonLat), walk(0.95, 0.99))
    expect(routeCountries(route, [A, B]).crossings).toHaveLength(0)
  })
})

describe('dimming and colours', () => {
  it('dims the countries off the route only with „only visited”, and a click wins', () => {
    const on = { ...DEFAULT_BORDERS, dimUnvisited: true }
    expect(isDimmed(DEFAULT_BORDERS, 'BB', false)).toBe(false)
    expect(isDimmed(on, 'BB', false)).toBe(true)
    expect(isDimmed(on, 'AA', true)).toBe(false)
    expect(isDimmed({ ...on, dim: { BB: false } }, 'BB', false)).toBe(false)
    expect(isDimmed({ ...DEFAULT_BORDERS, dim: { AA: true } }, 'AA', true)).toBe(true)
  })

  it('takes ink on light ground, paper on dark, and a casing opposite to a chosen colour', () => {
    expect(borderColors({ color: null }, true)).toEqual({ line: BORDER_INK, casing: BORDER_PAPER })
    expect(borderColors({ color: null }, false).line).toBe(BORDER_PAPER)
    expect(borderColors({ color: '#ffe066' }, true).casing).not.toBe(BORDER_PAPER)
    expect(borderColors({ color: '#7a1020' }, false).casing).toBe(BORDER_PAPER)
  })
})

describe('Nominatim', () => {
  it('reads a country with its ISO code and drops islets', () => {
    const big = [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]]
    const islet = [[[5, 5], [5.001, 5], [5.001, 5.001], [5, 5]]]
    const country = countryFromNominatim({ name: 'Gruzja', address: { country_code: 'ge' }, geojson: { type: 'MultiPolygon', coordinates: [big, islet] } })
    expect(country?.code).toBe('GE')
    expect(country?.name).toBe('Gruzja')
    expect(country?.rings).toHaveLength(1)
    expect(countryFromNominatim({ error: 'Unable to geocode' })).toBeNull()
  })
})

describe('marks over the map', () => {
  const project = ([x, y]: LonLat) => ({ x: x * 500, y: (1 - y) * 500 })
  const base = { countries: [A, B], route: walk(0.5, 1.5), parks: [], project, width: 1000, height: 500, unit: 1000 }

  it('names both countries on their own sides of the border and strokes the crossing', () => {
    const { crossings } = routeCountries(base.route, [A, B])
    const marks = borderMarks({ ...base, settings: { ...DEFAULT_BORDERS, shown: true, crossings: true }, visited: new Set(['AA', 'BB']), crossings })
    expect(marks.labels.map((l) => l.text).sort()).toEqual(['Aland', 'Beland'])
    const aland = marks.labels.find((l) => l.text === 'Aland')!
    const beland = marks.labels.find((l) => l.text === 'Beland')!
    expect(aland.x).toBeLessThan(500)
    expect(beland.x).toBeGreaterThan(500)
    expect(Math.abs(aland.angle)).toBeCloseTo(90, 0)
    expect(marks.ticks).toHaveLength(1)
    expect(marks.ticks[0].x).toBeCloseTo(500, -1)
  })

  it('names the neighbour only when asked, and moves a name by its offset', () => {
    const settings = { ...DEFAULT_BORDERS, shown: true, nameWhich: 'visited' as const }
    const only = borderMarks({ ...base, settings, visited: new Set(['AA']), crossings: [] })
    expect(only.labels.map((l) => l.text)).toEqual(['Aland'])
    const id = only.labels[0].id
    expect(id).toBe('AA|BB:AA')
    const moved = borderMarks({ ...base, settings: { ...settings, offsets: { [id]: [10, -20] } }, visited: new Set(['AA']), crossings: [] })
    expect(moved.labels[0].x).toBeCloseTo(only.labels[0].x + 10)
    expect(moved.labels[0].y).toBeCloseTo(only.labels[0].y - 20)
  })

  it('takes the card style font until the names have their own, and their ring opposite to the text', () => {
    const look = marksLook({ ...DEFAULT_BORDERS, nameLook: { ...DEFAULT_BORDERS.nameLook, color: '#ffe066' } }, true, { data: 'Data Font', title: 'Title Font' })
    expect(look.names.family).toBe('Data Font')
    expect(look.parks.family).toBe('Title Font')
    expect(look.names.upper).toBe(true)
    expect(look.names.halo).not.toBe(BORDER_PAPER)
    const own = marksLook({ ...DEFAULT_BORDERS, nameLook: { ...DEFAULT_BORDERS.nameLook, font: 'Mine', halo: 'none', case: 'normal' } }, true, { data: 'D', title: 'T' })
    expect(own.names).toMatchObject({ family: 'Mine', halo: null, upper: false })
  })

  it('draws nothing of the borders when they are off, and no names without a visited country', () => {
    const none = borderMarks({ ...base, settings: { ...DEFAULT_BORDERS, shown: true, level: 'none', crossings: true }, visited: new Set(['AA']), crossings: [] })
    expect(none.labels).toEqual([])
    const unvisited = borderMarks({ ...base, settings: { ...DEFAULT_BORDERS, shown: true }, visited: new Set(), crossings: [] })
    expect(unvisited.labels).toEqual([])
  })
})

describe('parks on the route', () => {
  it('keeps the parks the route passes through, joining their pieces by name', () => {
    const piece = (x0: number, name: string, cls = 'national_park') => ({ properties: { name, class: cls }, geometry: { type: 'Polygon', coordinates: [[[x0, 0.4], [x0 + 0.1, 0.4], [x0 + 0.1, 0.6], [x0, 0.6], [x0, 0.4]]] } })
    const parks = parksOnRoute([piece(0.6, 'Vashlovani'), piece(0.7, 'Vashlovani'), piece(3, 'Far away'), piece(0.8, 'Golf', 'golf')], walk(0.5, 1.5))
    expect(parks.map((p) => p.name)).toEqual(['Vashlovani'])
    expect(parks[0].rings).toHaveLength(2)
  })
})

describe('sticker borders', () => {
  it('turns the old region lines into region lines alone, on a region sticker, until borders are set', () => {
    expect(stickerBorders({ regionBorders: true }, 'region')).toMatchObject({ shown: true, level: 'regions', names: false, crossings: false })
    expect(stickerBorders({ regionBorders: true }, 'country').shown).toBe(false)
    expect(stickerBorders({ regionBorders: false }, 'region').shown).toBe(false)
    expect(stickerBorders({ regionBorders: false, borders: { ...DEFAULT_BORDERS, nameLook: { size: 150 } as never } }, 'region').nameLook).toMatchObject({ size: 150, case: 'upper' })
    expect(stickerBorders({ regionBorders: true, borders: { ...DEFAULT_BORDERS, shown: true, level: 'countries' } }, 'region').level).toBe('countries')
  })
})

describe('parks found as the map moves', () => {
  it('keeps the parks found earlier on the same route, and starts over on another', async () => {
    const { addParks, currentParks } = await import('./scene')
    const park = (name: string) => ({ name, rings: [] })
    addParks('r1', [park('Tatra')])
    addParks('r1', [park('Babia')])
    expect(currentParks('r1').map((p) => p.name)).toEqual(['Babia', 'Tatra'])
    addParks('r2', [park('Gorce')])
    expect(currentParks('r2').map((p) => p.name)).toEqual(['Gorce'])
    expect(currentParks('r1')).toEqual([])
  })

  it('reads park names in the UI language first', async () => {
    const i18n = (await import('../../i18n')).default
    const was = i18n.language
    await i18n.changeLanguage('en')
    const piece = { properties: { name: 'Tatrzański', 'name:en': 'Tatra', 'name:pl': 'Tatrzański', class: 'national_park' }, geometry: { type: 'Polygon', coordinates: [[[0.6, 0.4], [0.7, 0.4], [0.7, 0.6], [0.6, 0.6], [0.6, 0.4]]] } }
    expect(parksOnRoute([piece], walk(0.5, 1.5)).map((p) => p.name)).toEqual(['Tatra'])
    await i18n.changeLanguage(was)
  })
})
