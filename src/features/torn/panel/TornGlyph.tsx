import { useId } from 'react'
import { Landscape } from '../../../components/panel/LayoutGlyph'
import type { TornLayout } from '../../../core/torn/model'
import './TornGlyph.css'

// Where the paper is torn: heights at the left and the right side, as shares of the sheet.
const TEARS: Record<TornLayout, [number, number][]> = {
  t1: [[0.46, 0.54]],
  t2: [
    [0.36, 0.28],
    [0.78, 0.7],
  ],
  t3: [
    [0.31, 0.37],
    [0.7, 0.63],
  ],
}
const TEETH = 9

function tear([left, right]: [number, number], w: number, h: number): string[] {
  return Array.from({ length: TEETH + 1 }, (_, i) => `${((w * i) / TEETH).toFixed(1)},${((left + ((right - left) * i) / TEETH) * h + (i % 2 ? 1.3 : -1.3) * (i % 3 ? 1 : 0.4)).toFixed(1)}`)
}

export default function TornGlyph({ layout, width: w, height: h }: { layout: TornLayout; width: number; height: number }) {
  const id = useId().replace(/:/g, '')
  const [first, second] = TEARS[layout].map((t) => tear(t, w, h))
  const top = [`0,0`, `${w},0`, ...[...first].reverse()].join(' ')
  const foot = second ? [...second, `${w},${h}`, `0,${h}`].join(' ') : null
  const middle = second ? [...first, ...[...second].reverse()].join(' ') : null
  const pieces = layout === 't1' ? [top] : layout === 't2' ? [top, foot!] : [top, middle!, foot!]
  const whole = { x: 0, y: 0, w, h }
  const box = [{ ...whole, h: h * 0.55 }, { ...whole, y: h * 0.28, h: h * 0.45 }, { ...whole, y: h * 0.6, h: h * 0.4 }]
  return (
    <svg className="layout-glyph" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        {pieces.map((points, i) => (
          <clipPath key={i} id={`${id}-${i}`}>
            <polygon points={points} />
          </clipPath>
        ))}
      </defs>
      <rect className="layout-glyph-sheet" x={0.5} y={0.5} width={w - 1} height={h - 1} />
      {pieces.map((_, i) => (
        <Landscape key={i} box={layout === 't2' ? whole : box[i]} index={layout === 't2' ? 0 : i} clip={`${id}-${i}`} />
      ))}
      {[first, second].filter(Boolean).map((points, i) => (
        <polyline key={i} className="torn-glyph-edge" points={points.join(' ')} />
      ))}
    </svg>
  )
}
