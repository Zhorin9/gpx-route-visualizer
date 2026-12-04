import { describe, expect, it } from 'vitest'
import type { LonLat } from '../countries'
import { regionFromNominatim } from './nominatim'
import { line, square } from './fixtures'

describe('regionFromNominatim', () => {
  const polygon = (ring: LonLat[]) => ({ type: 'Polygon', coordinates: [ring] })

  it('keeps the region under its ISO code, simplified', () => {
    const ring = [...line([0, 0], [1, 0], 200), ...line([1, 0], [1, 1], 200).slice(1), [0, 1], [0, 0]] as LonLat[]
    const r = regionFromNominatim({ osm_type: 'relation', osm_id: 224459, name: 'Małopolskie', addresstype: 'state', address: { 'ISO3166-2-lvl4': 'PL-12' }, geojson: polygon(ring) })!
    expect(r.code).toBe('PL-12')
    expect(r.name).toBe('Małopolskie')
    expect(r.rings[0].length).toBeLessThan(10)
    expect(r.box).toEqual([0, 0, 1, 1])
  })

  it('names a region without an ISO code by its OSM object', () => {
    expect(regionFromNominatim({ osm_type: 'relation', osm_id: 7, name: 'X', addresstype: 'state', geojson: polygon(square(0, 0, 1, 1)) })!.code).toBe('R7')
  })

  it('drops islets and refuses a country, the open sea and a point', () => {
    const r = regionFromNominatim({ name: 'R', addresstype: 'state', geojson: { type: 'MultiPolygon', coordinates: [[square(0, 0, 1, 1)], [square(5, 5, 5.001, 5.001)]] } })!
    expect(r.rings).toHaveLength(1)
    expect(regionFromNominatim({ name: 'Polska', addresstype: 'country', geojson: polygon(square(0, 0, 1, 1)) })).toBeNull()
    expect(regionFromNominatim({ error: 'Unable to geocode' })).toBeNull()
    expect(regionFromNominatim({ name: 'P', addresstype: 'state', geojson: { type: 'Point', coordinates: [1, 2] } })).toBeNull()
  })
})
