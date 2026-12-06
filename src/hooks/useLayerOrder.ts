import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { canvasElements, type CanvasElementDefinition } from '../core/canvas/registry'
import { ROUTE_LAYER, elementLayer, orderedLayers, slotLayer, textLayer, type LayerKey } from '../core/canvas/layers'
import { useShownSlots } from '../components/PhotoLayer'
import { useCutoutLayers } from '../features/cutout/useCutoutLayers'
import { useHasRoute, usePanorama } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'

function useElementLayers(def: CanvasElementDefinition): LayerKey[] {
  const available = def.useIsAvailable()
  const instances = def.useInstances?.()
  if (instances) return instances.map(elementLayer)
  return available ? [elementLayer(def.kind)] : []
}

export default function useLayerOrder(): LayerKey[] {
  const shown = useShownSlots()
  const hasRoute = useHasRoute()
  const routeHidden = useAppStore((s) => s.mapStickers.some((m) => !m.routeOutside))
  const textIds = useAppStore(useShallow((s) => s.texts.map((t) => t.id)))
  const stored = useAppStore((s) => s.layerOrder)
  // Every feature registers its elements once, at start-up, so this calls the same hooks in the same order on
  // every render: the rule against hooks in a callback guards against a list that changes, which this one doesn't.
  // oxlint-disable-next-line react-hooks/rules-of-hooks
  const elements = canvasElements().flatMap((def) => useElementLayers(def))
  const framed = (shown ?? []).flatMap((slots, slide) => slots.filter((s) => s.kind === 'framed').map((s) => slotLayer(slide, s.index)))
  const panorama = usePanorama()
  const cutouts = useCutoutLayers(shown, panorama)
  // A cutout goes above everything of its slide by default, so a title can slip behind the person.
  const signature = [...framed, ...(hasRoute && !routeHidden ? [ROUTE_LAYER] : []), ...elements, ...textIds.map(textLayer), ...cutouts].join('|')
  return useMemo(() => orderedLayers(signature ? signature.split('|') : [], stored), [signature, stored])
}
