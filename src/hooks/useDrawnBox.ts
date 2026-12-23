import { useLayoutEffect, useState } from 'react'
import { stageHandle } from '../utils/exportImage'

interface DrawnBox {
  x: number
  y: number
  width: number
  height: number
}

const sameBox = (a: DrawnBox | null, b: DrawnBox | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height)

// Where a node stands on the card, for a bar floating over it. `again`: measured once more a frame later,
// for a node the card's own renderer moves after this one has rendered.
export default function useDrawnBox(nodeId: string | null, again = false): DrawnBox | null {
  const [box, setBox] = useState<DrawnBox | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const next = (nodeId && stageHandle.current?.findOne(`#${nodeId}`)?.getClientRect({ skipShadow: true })) || null
      setBox((drawn) => (sameBox(drawn, next) ? drawn : next))
    }
    measure()
    if (!again) return
    const frame = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(frame)
  })
  return nodeId ? box : null
}
