import { IconClock, IconImage, IconLayout, IconMove, IconNavigation, IconPalette, IconPause, IconSparkle, IconType, IconVideo } from '../icons'
import type { PageLooks } from '../../core/panel/SubTabs'

// Keyed by label, not page id: ids repeat between tabs ('layout', 'look').
export const PAGE_LOOKS = {
  'mediaTab.pagePhotos': { icon: <IconImage />, family: 'photo' },
  'mediaTab.pageLayout': { icon: <IconLayout />, family: 'route' },
  'mediaTab.pageFinish': { icon: <IconSparkle />, family: 'data' },
  'textEditor.pageText': { icon: <IconType />, family: 'text' },
  'textEditor.pageLook': { icon: <IconPalette />, family: 'route' },
  'textEditor.pageLayout': { icon: <IconMove />, family: 'map' },
  'animation.timeline.title': { icon: <IconClock />, family: 'text' },
  'photoStops.page': { icon: <IconPause />, family: 'photo' },
  'animation.panel.markerSection': { icon: <IconNavigation />, family: 'route' },
  'camera.section': { icon: <IconVideo />, family: 'data' },
  'exportTab.image': { icon: <IconImage />, family: 'photo' },
  'videoExport.section': { icon: <IconVideo />, family: 'text' },
} satisfies PageLooks
