import { describe, expect, it } from 'vitest'
import { reverseUrl, summitCandidates, summitKey, type PhotonReverseAnswer } from './summits'

const giau = { key: 'giau', lat: 46.4826, lon: 12.0533 }

const feature = (name: string | undefined, key: string, value: string, lon: number, lat: number) => ({
  geometry: { coordinates: [lon, lat] as [number, number] },
  properties: { name, osm_key: key, osm_value: value },
})

// As Photon answered at the top of Passo Giau.
const answer: PhotonReverseAnswer = {
  features: [
    feature('Passo Giau', 'tourism', 'viewpoint', 12.0532055, 46.4828423),
    feature('Passo di Giau', 'mountain_pass', 'yes', 12.053666, 46.4825196),
    feature('Punta di Zonia', 'natural', 'peak', 12.0528292, 46.4810997),
    feature('Monte Cernera', 'natural', 'peak', 12.0569, 46.4843),
    feature(undefined, 'tourism', 'alpine_hut', 12.0531, 46.4829),
    feature('Passo di Giau', 'highway', 'secondary', 12.0534, 46.4826),
  ],
}

describe('summitCandidates', () => {
  it('puts the road pass first and drops what is too far, unnamed or not a top', () => {
    expect(summitCandidates(answer, giau).map((c) => [c.name, c.kind])).toEqual([
      ['Passo di Giau', 'pass'],
      ['Punta di Zonia', 'peak'],
      ['Passo Giau', 'viewpoint'],
    ])
  })

  it('measures how far each name is from the top', () => {
    const [pass] = summitCandidates(answer, giau)
    expect(pass.distanceM).toBeLessThan(40)
  })

  it('returns nothing for an empty answer', () => {
    expect(summitCandidates({}, giau)).toEqual([])
  })
})

describe('reverseUrl', () => {
  it('asks for tops only, near the point, in a language Photon has', () => {
    const url = reverseUrl(giau, 'pl')
    expect(url).toContain('lang=default')
    expect(url).toContain('osm_tag=mountain_pass')
    expect(url).toContain('radius=0.3')
    expect(reverseUrl(giau, 'en')).toContain('lang=en')
  })

  it('keys a top to about a hundred metres', () => {
    expect(summitKey(46.48264, 12.05331)).toBe(summitKey(46.4828, 12.0529))
  })
})
