import { useEffect, useRef } from 'react'
import type { MarkerPoint, PenKind } from './model'
import { paintStroke, strokeOutline } from './outline'

interface Props {
  pen: PenKind
  color: string
  font: string | null
  size?: number
  // Frame pixels the sample spans: a smaller span draws the pen larger.
  span?: number
  className?: string
}

const SAMPLES = new Map<string, MarkerPoint[]>()

// A wave across the sample's width, in its own frame pixels.
function wave(span: number, height: number): MarkerPoint[] {
  const key = `${span}x${height}`
  let points = SAMPLES.get(key)
  if (!points) {
    const pad = span * 0.08
    points = Array.from({ length: 40 }, (_, i) => [pad + (i / 39) * (span - pad * 2), height / 2 + Math.sin((i / 39) * Math.PI * 2) * height * 0.2, 0.5] as MarkerPoint)
    SAMPLES.set(key, points)
  }
  return points
}

// A short wave drawn with the pen itself, with the same outline the card uses.
export default function PenSample({ pen, color, font, size = 1, span = 240, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = window.devicePixelRatio || 1
    const cssW = canvas.clientWidth || 60
    const cssH = canvas.clientHeight || 20
    canvas.width = Math.round(cssW * ratio)
    canvas.height = Math.round(cssH * ratio)
    const k = canvas.width / span
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.scale(k, k)
    const stroke = { pen, color, size, points: wave(span, canvas.height / k) }
    paintStroke(ctx, stroke, font, strokeOutline(stroke, font))
    ctx.restore()
  }, [pen, color, font, size, span])
  return <canvas ref={ref} className={className} aria-hidden="true" />
}
