import type { ComponentType } from 'react'
import type { BackgroundKind } from '../../types'
import type { TKey } from '../../i18n'

export interface BackgroundKindDef {
  kind: BackgroundKind
  label: TKey
  select: () => void
  Panel: ComponentType
  // Paints the background on the stage; a kind without it lies under the stage (the map).
  Fill?: ComponentType<{ width: number; height: number; slideWidth: number }>
  Swatch?: ComponentType
  // The slide strip's small picture of it.
  Thumb?: ComponentType<{ index: number }>
  // Why it can't be picked now.
  useBlocker?: () => TKey | null
}

const kinds: BackgroundKindDef[] = []

export function registerBackgroundKind(def: BackgroundKindDef): void {
  const i = kinds.findIndex((k) => k.kind === def.kind)
  if (i >= 0) kinds.splice(i, 1, def)
  else kinds.push(def)
}

export function backgroundKind(kind: BackgroundKind): BackgroundKindDef | undefined {
  return kinds.find((k) => k.kind === kind)
}

export function backgroundKinds(): readonly BackgroundKindDef[] {
  return kinds
}
