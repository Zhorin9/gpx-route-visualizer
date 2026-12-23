import { clamp } from '../../../../utils/math'
import { chartBottom } from '../chartPainters'
import type { SceneItem } from '../scene'
import { text } from './items'
import type { ProfileOverlay } from '.'

const GAP = 8

// A dashed line at each border crossing; each stretch's country named once, beside the line that opens it
// (the first stretch's beside the line that closes it).
export const borders: ProfileOverlay = {
  isOn: (settings) => !!settings.borders,
  band: 'above',
  build: (chart, labels) => {
    const crossings = chart.crossings
    if (!crossings.length) return []
    const bottom = chartBottom(chart)
    const size = Math.round(chart.labelSize * 0.75)
    const y = Math.max(0, chart.area.top - size * 1.3)
    const items: SceneItem[] = crossings.map((c, k) => {
      const x = chart.x(c.col)
      return { kind: 'line', key: `border${k}`, points: [x, chart.area.top, x, bottom], width: 2, opacity: 0.85, dash: [7, 6] }
    })
    const stretches = [{ name: crossings[0].from, x: chart.x(crossings[0].col), before: true }, ...crossings.map((c) => ({ name: c.to, x: chart.x(c.col), before: false }))]
    stretches.forEach((s, k) => {
      const value = s.name.toLocaleUpperCase()
      const width = chart.measure(value, size)
      const x = clamp(s.before ? s.x - GAP - width : s.x + GAP, 0, chart.width - width)
      if (!labels.isFree(x, width)) return
      labels.reserve(x - GAP, x + width + GAP)
      items.push(text(`borderName${k}`, value, x, y, size))
    })
    return items
  },
}
