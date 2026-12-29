import { describe, expect, it } from 'vitest'
import { withChoice } from '../../core/model/terrainModel'
import { stands } from '../terrain-model/data/standing'
import { decide, groupSights } from './sightGroups'

describe('the groups of sights', () => {
  const row = (kind: Parameters<typeof groupSights>[0][number]['sight']['kind'], km: number) => ({ sight: { kind, km } })

  it('hold every kind, the nearest first, and leave out an empty group', () => {
    const rows = [row('sailship', 3), row('castle', 2), row('ruin', 1), row('viewpoint', 0.5), row('tower', 4), row('church', 2), row('orthodox', 1)]
    expect(groupSights(rows).map(({ group, rows }) => [group, rows.map((r) => r.sight.kind)])).toEqual([
      ['castles', ['ruin', 'castle']],
      ['views', ['viewpoint', 'sailship', 'tower']],
      ['churches', ['orthodox', 'church']],
    ])
    expect(groupSights([row('church', 1)]).map((g) => g.group)).toEqual(['churches'])
    expect(groupSights([])).toEqual([])
  })
})

describe('deciding about a sight', () => {
  const place = { name: 'a', lat: 50, lon: 19 }
  const kinds = [{ usual: true, prominent: true }, { usual: false, prominent: true }, { usual: false, prominent: false }]

  it('leaves what stands, or does not, as it is when only its caption changes', () => {
    for (const sight of kinds)
      for (const shown of [true, false]) {
        const at = JSON.stringify({ sight, shown })
        let choices = withChoice([], place, decide(sight, undefined, { shown }))
        for (const patch of [{ text: 'b' }, { labelled: true }, { text: undefined }, { labelled: undefined }]) {
          choices = withChoice(choices, place, decide(sight, choices[0], patch))
          expect(stands(sight, choices[0]), at).toBe(shown)
        }
        choices = withChoice(choices, place, decide(sight, choices[0], { shown: sight.usual }))
        expect(choices, at).toEqual([])
      }
  })

  it('ticks and unticks one with a caption of its own', () => {
    for (const sight of kinds)
      for (const shown of [true, false]) {
        const named = withChoice([], place, decide(sight, undefined, { text: 'b' }))
        const next = withChoice(named, place, decide(sight, named[0], { shown }))
        expect(stands(sight, next[0])).toBe(shown)
        expect(next[0].text).toBe('b')
      }
  })
})
