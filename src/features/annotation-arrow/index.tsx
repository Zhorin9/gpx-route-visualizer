import { useShallow } from 'zustand/react/shallow'
import { registerCanvasElement } from '../../core/canvas/registry'
import { useAppStore } from '../../store/useAppStore'
import ArrowDrawing from './ArrowDrawing'
import ArrowFields from './ArrowFields'
import { IconArrow } from './icon'
import { ARROW_KIND, arrowIdOf, arrowKind } from '../../core/model/arrow'

function useArrowKinds() {
  return useAppStore(useShallow((s) => s.arrows.map((a) => arrowKind(a.id))))
}

function useAddArrow() {
  return useAppStore((s) => s.addArrow)
}

function ArrowInstance({ instance }: { instance: string }) {
  const id = arrowIdOf(instance)
  const arrow = useAppStore((s) => s.arrows.find((a) => a.id === id))
  return arrow ? <ArrowDrawing arrow={arrow} /> : null
}

export function registerAnnotationArrow() {
  registerCanvasElement({
    kind: ARROW_KIND,
    family: 'route',
    label: 'arrow.label',
    meta: 'arrow.meta',
    icon: <IconArrow />,
    order: 22,
    useIsAvailable: () => useAppStore((s) => s.arrows.length > 0),
    useShowAgain: useAddArrow,
    useInstances: useArrowKinds,
    remove: (kind) => {
      const id = arrowIdOf(kind)
      if (id != null) useAppStore.getState().removeArrow(id)
    },
    exists: (doc, kind) => doc.arrows.some((a) => a.id === arrowIdOf(kind)),
    Node: ArrowInstance,
    Editor: ArrowFields,
  })
}
