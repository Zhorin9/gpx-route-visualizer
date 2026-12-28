import { useShallow } from 'zustand/react/shallow'
import { registerBackgroundKind } from '../../core/background/registry'
import { addStageOverlay } from '../../core/canvas/chrome'
import { registerCanvasElement } from '../../core/canvas/registry'
import { provideModelHead } from '../../core/route/providers'
import { addFrameGuest } from '../../core/export/frameSource'
import { TERRAIN_MODEL_KIND, terrainIdOf, terrainKind } from '../../core/model/terrainModel'
import { useHasRoute } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { modelFrames } from './frames'
import { IconTerrainModel, SceneSwatch } from './icon'
import ModelFields from './ModelFields'
import { ModelInstance } from './ModelNode'
import { TERRAIN_MODEL_ON } from './on'
import { pictures } from './pictures'
import { playFilms, useFilm } from './playFilm'
import { BackgroundPanel } from './SceneFields'
import { TerrainFill } from './SceneNode'
import SceneOverlay from './SceneOverlay'
import { BackgroundThumb } from './SceneThumb'
import { forgetStates } from './useModelPicture'
import { landShown } from '../../store/sceneryData'

function useModelKinds() {
  return useAppStore(useShallow((s) => s.terrainModels.map((m) => terrainKind(m.id))))
}

function useAddModel() {
  const hasRoute = useHasRoute()
  const add = useAppStore((s) => s.addTerrainModel)
  return hasRoute ? add : null
}

export function registerTerrainModel() {
  if (!TERRAIN_MODEL_ON) return
  registerCanvasElement({
    kind: TERRAIN_MODEL_KIND,
    family: 'map',
    label: 'terrainModel.label',
    addLabel: 'terrainModel.addLabel',
    meta: 'terrainModel.meta',
    icon: <IconTerrainModel />,
    // Under the texts and stickers: it fills most of a slide.
    order: 5,
    // It is there from the first frame, as the route it carries.
    animationTrack: 'route',
    useIsAvailable: () => useAppStore((s) => s.terrainModels.length > 0),
    useShowAgain: useAddModel,
    useInstances: useModelKinds,
    remove: (kind) => {
      const id = terrainIdOf(kind)
      if (id != null) useAppStore.getState().removeTerrainModel(id)
    },
    exists: (doc, kind) => doc.terrainModels.some((m) => m.id === terrainIdOf(kind)),
    Node: ModelInstance,
    Editor: ModelFields,
  })
  registerBackgroundKind({
    kind: 'terrain',
    label: 'terrainModel.addLabel',
    select: () => useAppStore.getState().updateBackground({ bgKind: 'terrain' }),
    Panel: BackgroundPanel,
    Fill: TerrainFill,
    Swatch: SceneSwatch,
    Thumb: BackgroundThumb,
    useBlocker: () => (useHasRoute() ? null : 'terrainModel.noRoute'),
  })
  addStageOverlay(SceneOverlay)
  addFrameGuest(modelFrames)
  playFilms()
  provideModelHead(() => useFilm((s) => s.head))
  useAppStore.subscribe((s, before) => {
    if (landShown(before) && !landShown(s)) {
      pictures.forget()
      forgetStates()
    }
  })
}
