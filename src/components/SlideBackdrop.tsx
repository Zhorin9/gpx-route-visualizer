import { useMemo } from 'react'
import { backgroundKind } from '../core/background/registry'
import { FORMATS } from '../core/formats/registry'
import useLayerOrder from '../hooks/useLayerOrder'
import { ROUTE_LAYER } from '../core/canvas/layers'
import { useProjectedTrack, useRibbon } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { slideCollage } from '../utils/layouts'
import { mapColors } from '../core/model/mapColors'

const MAX_POINTS = 240

function RouteLine() {
  const { w, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  const shown = useLayerOrder().includes(ROUTE_LAYER)
  const projected = useProjectedTrack()
  const { x, y, scaleX, scaleY, rotation } = useAppStore((s) => s.routeTransform)
  const color = useAppStore((s) => s.routeStyle.color)
  const points = useMemo(() => {
    if (!projected) return ''
    const step = Math.max(1, Math.ceil(projected.length / 2 / MAX_POINTS)) * 2
    const out: string[] = []
    for (let i = 0; i < projected.length; i += step) out.push(`${projected[i].toFixed(0)},${projected[i + 1].toFixed(0)}`)
    return out.join(' ')
  }, [projected])
  if (!shown) return null
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline points={points} transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scaleX} ${scaleY})`} style={{ fill: 'none', stroke: color, strokeWidth: 26, strokeLinejoin: 'round' }} />
    </svg>
  )
}

// What lies under a slide's photos, small: its colour, gradient or a feature's own picture, and the route on the first slide.
export default function SlideBackdrop({ index }: { index: number }) {
  const all = useAppStore((s) => s.collage)
  const slides = useAppStore((s) => s.slides)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const mode = useAppStore((s) => s.mode)
  const land = useAppStore((s) => mapColors(s.map)?.land)
  const ribbon = useRibbon()
  const collage = slideCollage(all, { slides, carouselKind, mode }, index)
  const { bgKind, bgColor, gradient } = collage
  const Thumb = backgroundKind(bgKind)?.Thumb
  const paint = {
    transparent: undefined,
    scenery: undefined,
    terrain: undefined,
    color: bgColor,
    map: land ?? gradient.from,
    gradient: `linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})`,
  }[bgKind]
  // A ribbon's gradient runs across every slide, so each thumbnail shows its own part.
  const part = ribbon && bgKind === 'gradient' ? { left: `${-index * 100}%`, width: `${slides.length * 100}%` } : undefined
  return (
    <span className="slide-backdrop" aria-hidden="true">
      {Thumb ? <Thumb index={index} /> : <span style={{ background: paint, ...part }} />}
      {index === 0 && <RouteLine />}
    </span>
  )
}
