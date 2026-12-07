import type { ProfileOverlay } from '.'
import { labelOverPoint } from './items'

// A section's name over its highest point; placed before the other labels, so it wins the spot.
export const sectionNames: ProfileOverlay = {
  isOn: () => true,
  build: (chart, labels) =>
    chart.bands.flatMap(({ band, cols }) => {
      const a = Math.max(0, Math.floor(cols[0]))
      const b = Math.min(chart.count - 1, Math.ceil(cols[1]))
      let top = a
      for (let i = a; i <= b; i++) if (chart.values[i] > chart.values[top]) top = i
      return band.name ? labelOverPoint(chart, labels, `section${band.key}`, band.name, top, chart.labelSize * 0.85) : []
    }),
}
