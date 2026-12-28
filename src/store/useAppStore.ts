import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { STAT_ORDER } from './defaults'
import { followModel } from '../features/animation/modelFilm'
import { createAnimationSlice } from '../features/animation/store'
import { createCameraSlice } from '../features/camera/store'
import { createMapSlice } from '../features/map/store'
import { createDataColorSlice } from '../features/data-color/store'
import { createProfileSlice } from '../features/elevation-profile/store'
import { createTravelSlice } from '../features/travel/store'
import { createArrowSlice } from '../features/annotation-arrow/store'
import { createMapStickerSlice } from '../features/map-sticker/store'
import { createMarkerSlice } from '../features/marker/store'
import { createChatSlice } from '../features/chat-sticker/store'
import { createBoardingSlice } from '../features/boarding/store'
import { createTerrainModelSlice } from '../features/terrain-element/store'
import { createWeatherSlice } from '../features/weather/store'
import { INITIAL_DOCUMENT } from './document'
import { createHistory } from './history'
import { createElementsSlice } from './slices/elementsSlice'
import { createMediaSlice } from './slices/mediaSlice'
import { createSeriesSlice } from './slices/seriesSlice'
import { createRouteSlice } from './slices/routeSlice'
import { createRouteSourceSlice } from './slices/routeSourceSlice'
import { createStatsSlice } from './slices/statsSlice'
import { createTemplatesSlice } from './slices/templatesSlice'
import { createUiSlice } from './slices/uiSlice'
import { watchBlankPages, watchDaysTab } from '../features/days/tab'
import type { AppState, SetState } from './types'
import type { StatKey } from '../types'

// Rule: persist the last look, never the per-route
// content (track, texts, places, overrides) or transient UI state.
// The stats header's rotation is part of one design's layout, not a look to carry over:
// a remembered 90° would turn the header of every route loaded afterwards.
type PersistedState = Pick<
  AppState,
  'aspectKey' | 'dimOpacity' | 'routeStyle' | 'titleStyle' | 'templateId'
> & {
  statsStyle: Omit<AppState['statsStyle'], 'rotation'>
  statsContent: Omit<AppState['statsContent'], 'overrides'>
}

function withoutRotation(style: AppState['statsStyle']): PersistedState['statsStyle'] {
  const { rotation: _rotation, ...rest } = style
  return rest
}

// Saved before a stat existed: keep the user's order and add the newcomers at the end.
function completeOrder(order: StatKey[] | undefined): StatKey[] {
  const known = (order ?? []).filter((k) => STAT_ORDER.includes(k))
  return [...new Set([...known, ...STAT_ORDER])]
}

export const useAppStore = create<AppState>()(
  persist(
    (rawSet, get) => {
      const set = rawSet as SetState
      const history = createHistory(set, get, followModel)
      const ctx = { set, get, commit: history.commit, resetHistory: history.resetHistory }
      return {
        ...INITIAL_DOCUMENT,
        ...createUiSlice(ctx),
        ...createMediaSlice(ctx),
        ...createSeriesSlice(ctx),
        ...createRouteSourceSlice(ctx),
        ...createRouteSlice(ctx),
        ...createStatsSlice(ctx),
        ...createElementsSlice(ctx),
        ...createTemplatesSlice(ctx),
        ...createProfileSlice(ctx),
        ...createDataColorSlice(ctx),
        ...createAnimationSlice(ctx),
        ...createCameraSlice(ctx),
        ...createMapSlice(ctx),
        ...createTravelSlice(ctx),
        ...createArrowSlice(ctx),
        ...createMapStickerSlice(ctx),
        ...createMarkerSlice(ctx),
        ...createChatSlice(ctx),
        ...createBoardingSlice(ctx),
        ...createTerrainModelSlice(ctx),
        ...createWeatherSlice(ctx),
        ...history.slice,
      }
    },
    {
      name: 'gpxVisualizer.look',
      // A previewed template is never saved; the look under it is.
      partialize: (state): PersistedState => {
        const s = { ...state, ...state.templatePreview?.base }
        return {
          aspectKey: s.aspectKey,
          dimOpacity: s.dimOpacity,
          routeStyle: s.routeStyle,
          statsStyle: withoutRotation(s.statsStyle),
          titleStyle: s.titleStyle,
          templateId: s.templateId,
          statsContent: {
            dayLabel: s.statsContent.dayLabel,
            visible: s.statsContent.visible,
            order: s.statsContent.order,
            units: s.statsContent.units,
            distancePrecision: s.statsContent.distancePrecision,
            elevationRoundTo: s.statsContent.elevationRoundTo,
          },
        }
      },
      // Default shallow merge would drop style fields added after the data was saved.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedState>
        return {
          ...current,
          ...p,
          routeStyle: { ...current.routeStyle, ...p.routeStyle },
          statsStyle: { ...current.statsStyle, ...p.statsStyle },
          titleStyle: { ...current.titleStyle, ...p.titleStyle },
          statsContent: {
            ...current.statsContent,
            ...p.statsContent,
            visible: { ...current.statsContent.visible, ...p.statsContent?.visible },
            order: completeOrder(p.statsContent?.order),
            overrides: current.statsContent.overrides,
          },
        }
      },
    },
  ),
)

watchDaysTab(useAppStore)
watchBlankPages(useAppStore)
