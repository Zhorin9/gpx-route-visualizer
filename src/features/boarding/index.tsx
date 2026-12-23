import { useShallow } from 'zustand/react/shallow'
import { registerCanvasElement } from '../../core/canvas/registry'
import { useAppStore } from '../../store/useAppStore'
import BoardingFields from './BoardingFields'
import { BoardingInstance } from './BoardingNode'
import { IconBoarding } from './icon'
import { BOARDING_KIND, boardingIdOf, boardingKind } from '../../core/model/boarding'

function useBoardingKinds() {
  return useAppStore(useShallow((s) => s.boardingPasses.map((p) => boardingKind(p.id))))
}

export function registerBoardingPass() {
  registerCanvasElement({
    kind: BOARDING_KIND,
    family: 'data',
    label: 'boarding.label',
    addLabel: 'boarding.addLabel',
    meta: 'boarding.meta',
    icon: <IconBoarding />,
    order: 25,
    useIsAvailable: () => useAppStore((s) => s.boardingPasses.length > 0),
    useShowAgain: () => useAppStore((s) => s.addBoardingPass),
    useInstances: useBoardingKinds,
    remove: (kind) => {
      const id = boardingIdOf(kind)
      if (id != null) useAppStore.getState().removeBoardingPass(id)
    },
    exists: (doc, kind) => doc.boardingPasses.some((p) => p.id === boardingIdOf(kind)),
    Node: BoardingInstance,
    Editor: BoardingFields,
  })
}
