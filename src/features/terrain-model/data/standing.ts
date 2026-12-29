import type { SightChoice } from '../types'

export interface Standing {
  // Stands while nobody has decided otherwise.
  usual: boolean
  // Among the best of its kind.
  prominent: boolean
}

// Every prominent one used to stand by itself, so in an older project a caption changed on it, with nothing said about showing it, means it stood.
export const stands = ({ usual, prominent }: Standing, choice?: Pick<SightChoice, 'shown'>) => choice?.shown ?? (usual || (prominent && !!choice))
