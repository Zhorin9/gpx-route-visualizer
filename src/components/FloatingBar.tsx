import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { clamp } from '../utils/math'

// Room a bar needs above what it sits over; with less, it goes under it.
const ROOM_ABOVE_PX = 52
// Kept between the bar and what it belongs to, and between the bar and the viewport's edges.
const GAP_PX = 10
const EDGE_PX = 8

interface Place {
  // The card's top-left corner in the viewport, and the viewport's size.
  x: number
  y: number
  w: number
  h: number
  viewport: HTMLElement
}

const samePlace = (a: Place | null, b: Place) => !!a && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.viewport === b.viewport

interface Props {
  // In preview pixels from the card's top-left corner: the centre of what the bar belongs to, its top and its bottom.
  x: number
  top: number
  bottom: number
  className: string
  label: string
  // Below what it belongs to whatever the room above (a note under the card); above when there is room otherwise.
  side?: 'below'
  role?: string
  children: ReactNode
}

// A tool bar over the card that may stand past the card's edges, as far as the editor's viewport reaches. The card
// clips what is inside it (a series shows one slide of the ribbon), so the bar is drawn in the viewport and placed
// from where the card lies there. It is plain HTML, never part of an exported file.
export default function FloatingBar({ x, top, bottom, className, label, side, role = 'toolbar', children }: Props) {
  // Sits at the card's corner, to find where the card is (a series slides the ribbon under its window).
  const markerRef = useRef<HTMLSpanElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<Place | null>(null)
  const [barW, setBarW] = useState(0)
  useLayoutEffect(() => {
    const marker = markerRef.current
    const viewport = marker?.closest<HTMLElement>('.canvas-viewport')
    if (!marker || !viewport) return
    const m = marker.getBoundingClientRect()
    const v = viewport.getBoundingClientRect()
    const next = { x: m.left - v.left, y: m.top - v.top, w: v.width, h: v.height, viewport }
    setPlace((p) => (samePlace(p, next) ? p : next))
    const width = barRef.current?.offsetWidth ?? 0
    if (Math.abs(width - barW) > 1) setBarW(width)
  })

  const marker = <span ref={markerRef} className="floating-bar-anchor" aria-hidden="true" />
  if (!place) return marker
  const half = barW / 2 + EDGE_PX
  const centre = place.x + x
  const left = half * 2 >= place.w ? place.w / 2 : clamp(centre, half, place.w - half)
  const above = side !== 'below' && place.y + top >= ROOM_ABOVE_PX
  const style = {
    left,
    top: above ? place.y + top - GAP_PX : place.y + bottom + GAP_PX,
    transform: above ? 'translate(-50%, -100%)' : 'translateX(-50%)',
    maxWidth: place.w - EDGE_PX * 2,
    // Measured once before it is placed, so it never shows at a wrong spot for a frame.
    visibility: barW ? undefined : ('hidden' as const),
  }
  return (
    <>
      {marker}
      {createPortal(
        <div ref={barRef} className={className} style={style} role={role} aria-label={label} data-side={above ? 'above' : 'below'}>
          {children}
        </div>,
        place.viewport,
      )}
    </>
  )
}
