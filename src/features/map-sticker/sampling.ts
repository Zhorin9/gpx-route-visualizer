import type { LonLat } from './countries'

const EARTH_RADIUS_KM = 6371

function haversineKm([lon1, lat1]: LonLat, [lon2, lat2]: LonLat): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

// Evenly by length, not by GPS point: a long stop must not outweigh a fast drive.
export function sampledByDistance(route: LonLat[], count: number): LonLat[] {
  if (!route.length) return []
  const along = [0]
  for (let i = 1; i < route.length; i++) along.push(along[i - 1] + haversineKm(route[i - 1], route[i]))
  const total = along[along.length - 1]
  if (route.length === 1 || total === 0 || count < 2) return [route[0]]
  const out: LonLat[] = []
  let seg = 0
  for (let k = 0; k < count; k++) {
    const target = (total * k) / (count - 1)
    while (seg < route.length - 2 && along[seg + 1] < target) seg++
    const span = along[seg + 1] - along[seg]
    const t = span > 0 ? (target - along[seg]) / span : 0
    const [x0, y0] = route[seg]
    const [x1, y1] = route[seg + 1]
    out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
  }
  return out
}
