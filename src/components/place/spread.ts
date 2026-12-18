import type { Box, Point2D } from '../../utils/geometry'

// A place's label to be moved off the others and off the route: only its offset from the dot changes.
export interface SpreadItem {
  id: number
  anchor: Point2D
  // What the label covers around its own origin (the dot plus dx/dy).
  box: Box
  dx: number
  dy: number
  // The slide its dot is on, less the safe margin: the label stays there.
  bounds: Box
}

export interface SpreadOptions {
  iterations?: number
  // Air between labels, and between a label and the route.
  gap?: number
  // The leader is kept within this many label widths.
  maxLeader?: number
}

export interface SpreadResult {
  offsets: Map<number, { dx: number; dy: number }>
  // Labels that still overlap another label or the route: there was no room for them.
  crowded: number
}

const STEP = 8

// The route as points no more than STEP apart, so that a label lying across a long straight segment
// still has points inside it to push it off. Only the part near the labels is kept.
function routeSamples(route: ArrayLike<number>, near: Box): number[] {
  const out: number[] = []
  const inside = (x: number, y: number) => x >= near.x && x <= near.x + near.w && y >= near.y && y <= near.y + near.h
  for (let i = 0; i + 3 < route.length; i += 2) {
    const x1 = route[i]
    const y1 = route[i + 1]
    const x2 = route[i + 2]
    const y2 = route[i + 3]
    // A segment entirely to one side of the area can be skipped.
    if ((x1 < near.x && x2 < near.x) || (x1 > near.x + near.w && x2 > near.x + near.w) || (y1 < near.y && y2 < near.y) || (y1 > near.y + near.h && y2 > near.y + near.h)) continue
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / STEP))
    for (let k = 0; k < n; k++) {
      const x = x1 + ((x2 - x1) * k) / n
      const y = y1 + ((y2 - y1) * k) / n
      if (inside(x, y)) out.push(x, y)
    }
  }
  if (route.length >= 2 && inside(route[route.length - 2], route[route.length - 1])) out.push(route[route.length - 2], route[route.length - 1])
  return out
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const rectOf = (it: SpreadItem, dx: number, dy: number): Rect => ({ x: it.anchor.x + dx + it.box.x, y: it.anchor.y + dy + it.box.y, w: it.box.w, h: it.box.h })

function overlap(a: Rect, b: Rect, gap: number): { x: number; y: number } | null {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap
  return ox > 0 && oy > 0 ? { x: ox, y: oy } : null
}

// How far a rectangle must move to leave a point behind, the shorter way out.
function pushOff(r: Rect, px: number, py: number, gap: number): { x: number; y: number } | null {
  const left = px - (r.x - gap)
  const right = r.x + r.w + gap - px
  const up = py - (r.y - gap)
  const down = r.y + r.h + gap - py
  if (left <= 0 || right <= 0 || up <= 0 || down <= 0) return null
  const m = Math.min(left, right, up, down)
  if (m === left) return { x: left, y: 0 }
  if (m === right) return { x: -right, y: 0 }
  if (m === up) return { x: 0, y: up }
  return { x: 0, y: -down }
}

function crowdedCount(items: SpreadItem[], pos: { dx: number; dy: number }[], samples: number[][]): { count: number; score: number } {
  let count = 0
  let score = 0
  const rects = items.map((it, i) => rectOf(it, pos[i].dx, pos[i].dy))
  for (let i = 0; i < items.length; i++) {
    let hit = false
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue
      const o = overlap(rects[i], rects[j], 0)
      if (o) {
        hit = true
        score += o.x * o.y
      }
    }
    const s = samples[i]
    for (let k = 0; k < s.length; k += 2) {
      if (pushOff(rects[i], s[k], s[k + 1], 0)) {
        hit = true
        score += STEP * STEP
      }
    }
    if (hit) count++
  }
  return { count, score }
}

// Moves the labels apart, off the route and inside their slides, starting from where they are now
// (a hand-made adjustment is the starting point). Deterministic: the same input gives the same
// layout, so a second click does not stir it up. Run once per click, not live.
export function spreadLabels(items: SpreadItem[], route: ArrayLike<number>, opts: SpreadOptions = {}): SpreadResult {
  const iterations = opts.iterations ?? 120
  const gap = opts.gap ?? 10
  const maxLeaderFactor = opts.maxLeader ?? 2
  const pos = items.map((it) => ({ dx: it.dx, dy: it.dy }))
  const limit = items.map((it) => Math.max(it.box.w, it.box.h) * maxLeaderFactor + Math.hypot(it.box.w, it.box.h) / 2)
  // Each label can only ever be within its leader's reach of its dot: the route outside that is no concern of it.
  const samples = items.map((it, i) => {
    const reach = limit[i] + Math.max(it.box.w, it.box.h)
    return routeSamples(route, { x: it.anchor.x - reach, y: it.anchor.y - reach, w: reach * 2, h: reach * 2 })
  })

  const clampInto = (i: number) => {
    const it = items[i]
    const p = pos[i]
    // The leader: from the dot to the label's centre, no longer than the limit.
    const cx = p.dx + it.box.x + it.box.w / 2
    const cy = p.dy + it.box.y + it.box.h / 2
    const len = Math.hypot(cx, cy)
    if (len > limit[i]) {
      const k = limit[i] / len
      p.dx += cx * k - cx
      p.dy += cy * k - cy
    }
    // The slide wins over the leader: a label never leaves its slide.
    const b = it.bounds
    const r = rectOf(it, p.dx, p.dy)
    if (r.w <= b.w) p.dx += Math.min(0, b.x + b.w - (r.x + r.w)) + Math.max(0, b.x - r.x)
    if (r.h <= b.h) p.dy += Math.min(0, b.y + b.h - (r.y + r.h)) + Math.max(0, b.y - r.y)
  }

  items.forEach((_, i) => clampInto(i))
  let best = pos.map((p) => ({ ...p }))
  let bestScore = crowdedCount(items, pos, samples)

  for (let iter = 0; iter < iterations && bestScore.count > 0; iter++) {
    const moves = items.map(() => ({ x: 0, y: 0 }))
    const rects = items.map((it, i) => rectOf(it, pos[i].dx, pos[i].dy))
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const o = overlap(rects[i], rects[j], gap)
        if (!o) continue
        // Apart along the shorter overlap, half each; a tie in position goes by order, so it is repeatable.
        const ci = { x: rects[i].x + rects[i].w / 2, y: rects[i].y + rects[i].h / 2 }
        const cj = { x: rects[j].x + rects[j].w / 2, y: rects[j].y + rects[j].h / 2 }
        if (o.x < o.y) {
          const dir = ci.x < cj.x || (ci.x === cj.x && i < j) ? -1 : 1
          moves[i].x += (dir * o.x) / 2
          moves[j].x -= (dir * o.x) / 2
        } else {
          const dir = ci.y < cj.y || (ci.y === cj.y && i < j) ? -1 : 1
          moves[i].y += (dir * o.y) / 2
          moves[j].y -= (dir * o.y) / 2
        }
      }
      // Off the route: the deepest point inside the label decides each way.
      const s = samples[i]
      let px = 0
      let py = 0
      for (let k = 0; k < s.length; k += 2) {
        const p = pushOff(rects[i], s[k], s[k + 1], gap)
        if (!p) continue
        if (Math.abs(p.x) > Math.abs(px)) px = p.x
        if (Math.abs(p.y) > Math.abs(py)) py = p.y
      }
      // The shorter way is enough; both only when one way is blocked by nothing (both small).
      if (px && py) {
        if (Math.abs(px) < Math.abs(py)) py = 0
        else px = 0
      }
      moves[i].x += px
      moves[i].y += py
    }
    for (let i = 0; i < items.length; i++) {
      pos[i].dx += moves[i].x
      pos[i].dy += moves[i].y
      clampInto(i)
    }
    const score = crowdedCount(items, pos, samples)
    if (score.count < bestScore.count || (score.count === bestScore.count && score.score < bestScore.score)) {
      best = pos.map((p) => ({ ...p }))
      bestScore = score
    }
  }

  const offsets = new Map(items.map((it, i) => [it.id, { dx: Math.round(best[i].dx), dy: Math.round(best[i].dy) }]))
  return { offsets, crowded: bestScore.count }
}
