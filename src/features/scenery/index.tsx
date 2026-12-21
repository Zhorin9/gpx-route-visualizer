import { registerBackgroundKind } from '../../core/background/registry'
import { useAppStore } from '../../store/useAppStore'
import SceneryPanel from './panel/SceneryPanel'
import ScenerySwatch from './panel/ScenerySwatch'
import { SceneryThumb } from './SceneryCanvas'
import SceneryFill from './SceneryFill'
import { useSceneryData } from './useScenery'

export function registerScenery() {
  registerBackgroundKind({
    kind: 'scenery',
    label: 'scenery.label',
    select: () => useAppStore.getState().updateBackground({ bgKind: 'scenery' }),
    Panel: SceneryPanel,
    Fill: SceneryFill,
    Swatch: ScenerySwatch,
    Thumb: SceneryThumb,
    useBlocker: () => (useSceneryData() ? null : 'scenery.needsHeights'),
  })
}
