import { registerCanvasElement } from '../../core/canvas/registry'
import { registerPanelSection } from '../../core/panel/registry'
import { IconBarChart } from '../../components/icons'
import { useHasRoute } from '../../store/selectors'
import StatsHeaderNode from './canvas/StatsHeaderNode'
import { STATS_KIND } from '../../core/stats/header'
import StatsEditor from './panel/StatsEditor'

export function registerStats() {
  registerCanvasElement({
    kind: STATS_KIND,
    family: 'data',
    label: 'stats.label',
    meta: 'stats.meta',
    icon: <IconBarChart />,
    order: 10,
    useIsAvailable: useHasRoute,
    Node: StatsHeaderNode,
    Editor: StatsEditor,
    tab: 'route',
    subTab: 'data',
  })
  registerPanelSection({ id: 'stats', label: 'stats.section', tab: 'route', insidePage: 'data', order: 15, Component: StatsEditor })
}
