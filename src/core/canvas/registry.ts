import type { ComponentType, ReactNode } from 'react'
import type { AnimationTrackId } from '../animation/layers'
import type { ElementKind, PanelTab } from '../../types'
import type { TKey } from '../../i18n'
import type { DocumentState } from '../../store/types'

// The colour its key takes in Teksty, as a map legend colours a kind: on the route (brown), the map (green),
// data on the card (ochre). Text and photos have their own.
export type KeyFamily = 'text' | 'route' | 'map' | 'data' | 'photo'

export interface CanvasElementDefinition {
  kind: ElementKind
  // Shown in the "Elementy na grafice" list and the per-format layout summary.
  label: TKey
  // A shorter name for the add key in Teksty, where the label does not fit ("Data" for "Data i godzina").
  addLabel?: TKey
  meta: TKey
  icon: ReactNode
  family: KeyFamily
  // Drawing order on the overlay layer; lower is drawn first.
  order: number
  useIsAvailable: () => boolean
  // For an element the user can hide: what puts it back, while it is hidden. What it returns is selected;
  // null selects nothing (the element comes later, as a drawing with its first stroke).
  useShowAgain?: () => (() => ElementKind | void | null) | null
  // The list row's note for one instance, in place of `meta` ("3 kreski").
  useMeta?: (instance: ElementKind) => string
  // A small action at the end of the instance's row ("Dorysuj").
  RowAction?: ComponentType<{ instance: ElementKind }>
  // While true, the element's Editor takes the whole of Teksty (a tool in hand, like the marker).
  useTakesPanel?: () => boolean
  // Wraps itself in a DraggableElement.
  Node: ComponentType<{ instance: ElementKind }>
  Editor: ComponentType
  // Opens when the element is picked on the frame; Teksty when not set.
  tab?: PanelTab
  subTab?: string
  // 'stats' when not set.
  animationTrack?: AnimationTrackId
  useInstances?: () => ElementKind[]
  remove?: (instance: ElementKind) => void
  exists?: (doc: DocumentState, instance: ElementKind) => boolean
}

const definitions = new Map<ElementKind, CanvasElementDefinition>()
let ordered: CanvasElementDefinition[] = []

export function registerCanvasElement(def: CanvasElementDefinition): void {
  definitions.set(def.kind, def)
  ordered = [...definitions.values()].sort((a, b) => a.order - b.order)
}

export function canvasElements(): readonly CanvasElementDefinition[] {
  return ordered
}

export function canvasElement(kind: ElementKind): CanvasElementDefinition | undefined {
  return definitions.get(kind) ?? definitions.get(kind.split(':')[0])
}
