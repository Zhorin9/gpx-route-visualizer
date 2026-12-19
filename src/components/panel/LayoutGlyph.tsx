import { useId } from 'react'
import { computeSlots, type LayoutDef, type SlotRect } from '../../utils/layouts'

const GAP = 3
const MARGIN = 3

type Box = { x: number; y: number; w: number; h: number }

// One photo as a symbol: sky, a far and a near hill, a sun. Alternate frames mirror it, so a row of them reads as
// several photos, not one picture cut up.
export function Landscape({ box, index, clip }: { box: Box; index: number; clip: string }) {
  const { x, y, w, h } = box
  const flip = index % 2 === 1
  const at = (fx: number) => x + (flip ? 1 - fx : fx) * w
  const far = `M${x} ${y + h * 0.62} C${at(0.3)} ${y + h * 0.44} ${at(0.55)} ${y + h * 0.7} ${x + w} ${y + h * 0.52} L${x + w} ${y + h} L${x} ${y + h}Z`
  const near = `M${x} ${y + h * 0.86} C${at(0.35)} ${y + h * 0.66} ${at(0.7)} ${y + h * 0.9} ${x + w} ${y + h * 0.78} L${x + w} ${y + h} L${x} ${y + h}Z`
  const sun = Math.max(1.5, Math.min(w, h) * 0.11)
  return (
    <g clipPath={`url(#${clip})`}>
      <rect className="glyph-sky" x={x} y={y} width={w} height={h} />
      <circle className="glyph-sun" cx={at(0.72)} cy={y + h * 0.27} r={sun} />
      <path className="glyph-hill-far" d={far} />
      <path className="glyph-hill-near" d={near} />
    </g>
  )
}

function turn(c: SlotRect) {
  return c.rotation ? `rotate(${c.rotation} ${c.x + c.w / 2} ${c.y + c.h / 2})` : undefined
}

// A layout drawn as a map symbol: every frame a small landscape, framed photos as white-edged prints lying at
// their angle, a photo under them as a faded landscape across the whole sheet. It shows how the card is split;
// how the user's photos look in it is shown on the card itself while the pointer is on a layout.
export default function LayoutGlyph({ def, width, height }: { def: LayoutDef; width: number; height: number }) {
  const id = useId().replace(/:/g, '')
  const cells = computeSlots(def, width, height, GAP, MARGIN)
  const sheet = { x: 0, y: 0, w: width, h: height }
  return (
    <svg className="layout-glyph" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <clipPath id={`${id}-sheet`}>
          <rect width={width} height={height} />
        </clipPath>
        {cells.map((c) => {
          const inset = c.kind === 'framed' ? Math.max(1.5, Math.min(c.w, c.h) * 0.1) : 0
          return (
            <clipPath key={c.index} id={`${id}-${c.index}`}>
              <rect x={c.x + inset} y={c.y + inset} width={c.w - inset * 2} height={c.h - inset * 2} />
            </clipPath>
          )
        })}
      </defs>
      <rect className="layout-glyph-sheet" x={0.5} y={0.5} width={width - 1} height={height - 1} />
      {cells.length === 0 && <line className="layout-glyph-none" x1={MARGIN * 2} y1={height - MARGIN * 2} x2={width - MARGIN * 2} y2={MARGIN * 2} />}
      {cells.map((c) => {
        if (c.kind === 'backdrop') {
          return (
            <g key={c.index} className="layout-glyph-backdrop">
              <Landscape box={sheet} index={0} clip={`${id}-sheet`} />
            </g>
          )
        }
        if (c.kind === 'framed') {
          const inset = Math.max(1.5, Math.min(c.w, c.h) * 0.1)
          return (
            <g key={c.index} transform={turn(c)}>
              <rect className="layout-glyph-shadow" x={c.x + 0.8} y={c.y + 1.2} width={c.w} height={c.h} />
              <rect className="layout-glyph-print" x={c.x} y={c.y} width={c.w} height={c.h} />
              <Landscape box={{ x: c.x + inset, y: c.y + inset, w: c.w - inset * 2, h: c.h - inset * 2 }} index={c.index} clip={`${id}-${c.index}`} />
            </g>
          )
        }
        return <Landscape key={c.index} box={c} index={c.index} clip={`${id}-${c.index}`} />
      })}
    </svg>
  )
}
