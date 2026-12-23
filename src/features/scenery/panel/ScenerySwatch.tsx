import { useAppStore } from '../../../store/useAppStore'
import { beastColors, cupColors, planetColors, ramp, sceneryGround } from '../../../core/model/sceneryColors'
import { sceneryOf } from '../../../core/model/scenery'
import { useSceneryAccent, useSceneryColors } from '../useScenery'

// The style in small, in the colours the picture would use now.
export default function ScenerySwatch() {
  const colors = useSceneryColors()
  const collage = useAppStore((s) => s.collage)
  const accent = useSceneryAccent()
  const { style } = sceneryOf(collage)
  if (style === 'planet' || style === 'cup') {
    const cup = cupColors(collage, accent)
    const discs = style === 'planet' ? planetColors(collage, accent).rings.filter((_, i) => i % 2) : [cup.saucer, cup.cup, cup.coffee]
    return (
      <svg className="bg-kind-swatch" viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="60" height="40" style={{ fill: sceneryGround(collage) }} />
        {discs.map((fill, i) => (
          <circle key={fill} cx="30" cy="20" r={17 - i * 4.5} style={{ fill }} />
        ))}
      </svg>
    )
  }
  const beasts = style === 'beasts' ? beastColors(collage, accent).beasts : null
  const lines = style === 'lines'
  const sky = beasts || lines ? sceneryGround(collage) : (colors.sky[2] ?? colors.sky[0])
  const hill = (t: number) => {
    if (beasts) return { fill: beasts[t * 2] }
    return lines ? { fill: sky, stroke: ramp(colors.lines, t), strokeWidth: 1.5 } : { fill: ramp(colors.bands, t) }
  }
  return (
    <svg className="bg-kind-swatch" viewBox="0 0 60 40" preserveAspectRatio="none" aria-hidden="true">
      <rect width="60" height="40" style={{ fill: sky }} />
      <path style={hill(0)} d="M-2 26 L12 16 L24 22 L40 9 L62 24 V42 H-2 Z" />
      <path style={hill(0.5)} d="M-2 24 L16 29 L32 20 L46 28 L62 19 V42 H-2 Z" />
      <path style={hill(1)} d="M-2 34 L10 30 L28 36 L48 31 L62 36 V42 H-2 Z" />
    </svg>
  )
}
