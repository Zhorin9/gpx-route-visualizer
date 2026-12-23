import MediaTab from './MediaTab'
import RouteTab from './RouteTab'
import ElementsTab from './ElementsTab'
import StylePanel from './StylePanel'
import SubTabs from '../../core/panel/SubTabs'
import { PAGE_LOOKS } from './pageLooks'
import DaysTab from '../../features/days/panel/DaysTab'
import type { PanelTab } from '../../types'

export const PANELS: Record<PanelTab, () => React.JSX.Element | null> = {
  days: DaysTab,
  route: RouteTab,
  media: MediaTab,
  texts: ElementsTab,
  style: () => <StylePanel />,
  // Animation and camera are features; they fill the tab through the panel registry.
  animation: () => <SubTabs tab="animation" own={[]} looks={PAGE_LOOKS} />,
}
