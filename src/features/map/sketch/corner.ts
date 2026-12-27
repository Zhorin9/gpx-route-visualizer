import type { Pt } from '../../../utils/pen'
import { inside, type Rect } from './lines'

// The first box clear of the route and its marks, else the least covered one.
export function freestBox(boxes: Rect[], route: Pt[], marks: Rect[], step: number): number {
  const covered = boxes.map((box) => {
    let score = 0
    for (let i = 0; i + 1 < route.length; i++) {
      const [ax, ay] = route[i]
      const [bx, by] = route[i + 1]
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step))
      for (let j = 0; j < steps; j++) if (inside([ax + ((bx - ax) * j) / steps, ay + ((by - ay) * j) / steps], box)) score++
    }
    // Hiding where the trip starts or ends is worse than crossing any stretch of it.
    for (const m of marks) if (m.x0 < box.x1 && m.x1 > box.x0 && m.y0 < box.y1 && m.y1 > box.y0) score += 1000
    return score
  })
  return covered.indexOf(Math.min(...covered))
}
