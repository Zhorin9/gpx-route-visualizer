import { lngLatAt } from '../model/placement'
import { formatNumber } from '../../../utils/format'
import type { Point2D } from '../../../utils/geometry'
import type { MercatorFit } from '../../../utils/gpx'
import type { Units } from '../../../core/units'
import type { RouteTransform } from '../../../types'

// The equator's length in metres (WGS 84, as Web Mercator uses it).
const EQUATOR_M = 2 * Math.PI * 6378137
const M_PER_MI = 1609.344
const M_PER_FT = 0.3048

// Metres of ground in one frame pixel at `at`. In Mercator the scale depends on the latitude
// only, not the direction, so a turned map leaves the bar level.
export function metresPerPixel(fit: MercatorFit, transform: RouteTransform, at: Point2D): number {
  const [, lat] = lngLatAt(fit, transform, at)
  return (EQUATOR_M * Math.cos((lat * Math.PI) / 180)) / (fit.scale * Math.abs(transform.scaleX))
}

// The largest 1 · 2 · 5 × 10ⁿ not over `max`.
export function roundDown125(max: number): number {
  if (!(max > 0) || !Number.isFinite(max)) return 0
  const power = 10 ** Math.floor(Math.log10(max) + 1e-9)
  const lead = max / power
  return (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * power
}

export interface ScaleLength {
  // In the shown unit.
  value: number
  unit: 'km' | 'm' | 'mi' | 'ft'
  // Of the bar on the frame.
  pixels: number
}

// Below 1 km metres; in miles down to 0.1 mi, then feet.
export function scaleLength(maxPixels: number, mPerPx: number, units: Units): ScaleLength | null {
  const maxM = maxPixels * mPerPx
  if (!(maxM > 0) || !Number.isFinite(maxM)) return null
  let value: number
  let unit: ScaleLength['unit']
  let metres: number
  if (units === 'imperial') {
    const mi = roundDown125(maxM / M_PER_MI)
    if (mi >= 0.1) [value, unit, metres] = [mi, 'mi', mi * M_PER_MI]
    else {
      const ft = roundDown125(maxM / M_PER_FT)
      ;[value, unit, metres] = [ft, 'ft', ft * M_PER_FT]
    }
  } else {
    const m = roundDown125(maxM)
    ;[value, unit, metres] = m >= 1000 ? [m / 1000, 'km', m] : [m, 'm', m]
  }
  if (!(value > 0)) return null
  return { value, unit, pixels: metres / mPerPx }
}

// Decimals a 1 · 2 · 5 × 10ⁿ value (or its half) needs: 0,5 → 1, 2,5 → 1, 0,25 → 2.
function decimals(value: number): number {
  for (let d = 0; d < 6; d++) if (Math.abs(Math.round(value * 10 ** d) - value * 10 ** d) < 1e-6) return d
  return 6
}

export const formatScaleValue = (value: number) => formatNumber(value, decimals(value))

export const scaleText = (length: ScaleLength) => `${formatScaleValue(length.value)} ${length.unit}`

// How much the scale changes from the top to the bottom of the slide, as a share of the smaller one.
export function scaleSpread(fit: MercatorFit, transform: RouteTransform, x: number, height: number): number {
  const top = metresPerPixel(fit, transform, { x, y: 0 })
  const bottom = metresPerPixel(fit, transform, { x, y: height })
  return Math.abs(top - bottom) / Math.min(top, bottom)
}

// Beyond this the bar is exact only at its own height.
export const LARGE_AREA_SPREAD = 0.1
