import type { SightChoice } from '../../core/model/terrainModel'
import type { FoundSight } from '../terrain-model'
import { stands } from '../terrain-model/data/standing'

const GROUPS = {
  castles: ['castle', 'ruin'],
  views: ['tower', 'viewpoint', 'sailship'],
  churches: ['church', 'orthodox'],
} satisfies Record<string, FoundSight['kind'][]>

export type SightGroup = keyof typeof GROUPS

// From the nearest to the ride; a group with nothing in it is left out.
export const groupSights = <T extends { sight: Pick<FoundSight, 'kind' | 'km'> }>(rows: readonly T[]) =>
  (Object.keys(GROUPS) as SightGroup[])
    .map((group) => ({ group, rows: rows.filter(({ sight }) => (GROUPS[group] as FoundSight['kind'][]).includes(sight.kind)).sort((a, b) => a.sight.km - b.sight.km) }))
    .filter((g) => g.rows.length)

type Decision = Partial<Pick<SightChoice, 'shown' | 'labelled' | 'text'>>

// Whether it stands is written down only where it would not follow by itself.
export function decide(sight: Pick<FoundSight, 'usual' | 'prominent'>, choice: SightChoice | undefined, patch: Decision): Decision {
  const shown = patch.shown ?? stands(sight, choice)
  const { labelled, text } = { ...choice, ...patch }
  const itself = stands(sight, labelled === undefined && text === undefined ? undefined : {})
  return { ...patch, shown: shown === itself ? undefined : shown }
}
