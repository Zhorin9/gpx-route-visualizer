import type { LookId } from '../types'
import { kraina } from './kraina'
import { origami } from './origami'
import { real } from './real'
import type { Look } from './look'
import { table } from './table'

export const LOOKS: Record<LookId, Look> = { real, kraina, origami, table }
