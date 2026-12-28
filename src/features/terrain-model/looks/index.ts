import type { LookId } from '../types'
import { kraina } from './kraina'
import { origami } from './origami'
import type { Look } from './look'

export const LOOKS: Record<LookId, Look> = { kraina, origami }
