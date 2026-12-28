import { landAt, type Land } from '../../data/land'
import { hash } from '../../data/noise'

interface Spot {
  x: number
  z: number
  // Numbers of this very spot, so nothing that changes elsewhere moves it.
  random: (k: number) => number
}

export function spots({ block: { hx, hz } }: Pick<Land, 'block'>, dx: number, dz: number, loose: number, edge: number, salt: number, shift = 0): Spot[] {
  const out: Spot[] = []
  for (let j = Math.floor(-hz / dz); j * dz < hz; j++) {
    for (let i = Math.floor(-hx / dx); i * dx < hx; i++) {
      const random = (k: number) => hash(i, j, salt + k)
      const x = (i + shift) * dx + dx * loose * (random(0) - 0.5)
      const z = (j + shift) * dz + dz * loose * (random(1) - 0.5)
      if (Math.abs(x) < hx - edge && Math.abs(z) < hz - edge) out.push({ x, z, random })
    }
  }
  return out
}

export function nearest(points: ArrayLike<number>, reach: number) {
  const cells = new Map<string, number[]>()
  for (let i = 0; i < points.length; i += 2) {
    const key = `${Math.floor(points[i] / reach)},${Math.floor(points[i + 1] / reach)}`
    const list = cells.get(key)
    if (list) list.push(i)
    else cells.set(key, [i])
  }
  // Infinity past `reach`.
  return (x: number, z: number) => {
    let best = Infinity
    const [a, b] = [Math.floor(x / reach), Math.floor(z / reach)]
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const k of cells.get(`${i},${j}`) ?? []) best = Math.min(best, Math.hypot(points[k] - x, points[k + 1] - z))
    return best <= reach ? best : Infinity
  }
}

export const ring = (x: number, z: number, r: number) => Array.from({ length: 8 }, (_, k): [number, number] => [x + r * Math.cos((k * Math.PI) / 4), z + r * Math.sin((k * Math.PI) / 4)])

export const onStream = (land: Land, x: number, z: number, r: number) => [[x, z], ...ring(x, z, r)].some(([a, b]) => landAt(land, land.streams, a, b) > 60)
