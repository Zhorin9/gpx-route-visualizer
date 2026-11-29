import { defaultStatsY, FORMATS } from '../../../core/formats/registry'
import { konvaFontStyle } from '../../../utils/fonts'
import { measureTextWidth } from '../../../utils/measureText'
import { memoOne } from '../../../utils/memo'
import { fittedTitleSize } from '../../../utils/title'
import type { AspectKey, ElementPlacement, RangeStats, StatsContent, StatsLayout, StatsStyle, TextNode } from '../../../types'
import { buildChips } from './definitions'
import { arrangementFor } from './registry'

export const STATS_KIND = 'stats'

const HEADER_ZONE = 0.5

export function statsYBelowTitle(title: { y: number; fontSize: number; lines: number }): number {
  return Math.round(title.y + title.fontSize * (title.lines + 0.3) + 16)
}

export const headerBottom = memoOne(
  (
    aspectKey: AspectKey,
    title: TextNode | undefined,
    stats: RangeStats | null,
    content: StatsContent,
    style: StatsStyle,
    layout: StatsLayout,
    placement: ElementPlacement | undefined,
    _fontsVersion: number,
  ): number => {
    const { w, h, columns } = FORMATS[aspectKey]
    if (columns) return 0
    const titleSize = title?.text.trim() ? fittedTitleSize(title, w) : 0
    const lines = title ? title.text.split('\n').length : 0
    const bottoms = title && titleSize ? [title.y + titleSize * lines] : []
    const chips = stats ? buildChips({ stats, content }) : []
    if (chips.length) {
      const input = { chips, style, fontStyle: konvaFontStyle(style.fontFamily), frameW: w, chipOffsets: layout.chipOffsets, measure: measureTextWidth }
      const box = arrangementFor(style.arrangement).arrange(input)
      const defaultY = title && titleSize ? statsYBelowTitle({ y: title.y, fontSize: titleSize, lines }) : defaultStatsY(aspectKey)
      bottoms.push((placement?.y ?? defaultY) + box.height)
    }
    return Math.max(0, ...bottoms.filter((b) => b <= h * HEADER_ZONE))
  },
)
