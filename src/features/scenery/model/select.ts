import { dayBreaks, selectRouteDays, selectRouteParts, selectTrack, trackDays } from '../../../store/derived'
import type { AppState } from '../../../store/types'
import { memoOne } from '../../../utils/memo'
import { seriesRoute } from '../../../utils/series'
import { sceneryBands, type SceneryData } from './bands'

const bandsOf = memoOne(sceneryBands)

export function selectSceneryData(s: AppState): SceneryData | null {
  const track = selectTrack(s)
  return bandsOf(seriesRoute(track?.points ?? null, dayBreaks(selectRouteDays(s))), selectRouteParts(s), trackDays(track), s.range)
}
