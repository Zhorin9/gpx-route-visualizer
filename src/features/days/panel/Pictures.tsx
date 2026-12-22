import type { RouteShape } from '../model'
import type { DayRoles } from '../roles'
import { readable } from '../roles'
import { IconImage } from '../../../components/icons'
import { useAppStore } from '../../../store/useAppStore'

export function ShapeThumb({ shape, roles }: { shape: RouteShape; roles: DayRoles }) {
  const k = Math.min(60 / (shape.w || 1e-6), 34 / (shape.h || 1e-6))
  const x0 = (100 - shape.w * k) / 2
  const y0 = (62 - shape.h * k) / 2
  const points = Array.from({ length: shape.xy.length / 2 }, (_, i) => `${(x0 + shape.xy[i * 2] * k).toFixed(1)},${(y0 + shape.xy[i * 2 + 1] * k).toFixed(1)}`)
  return (
    <svg className="days-thumb" viewBox="0 0 100 62" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="100" height="62" fill={roles.accent} />
      <polyline points={points.join(' ')} fill="none" stroke={readable(roles.paper, roles.accent, 3)} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PictureThumb({ picture, shape, roles }: { picture: number | 'route' | null; shape: RouteShape | null; roles: DayRoles }) {
  const thumb = useAppStore((s) => (typeof picture === 'number' ? s.photos.find((p) => p.id === picture)?.thumb : undefined))
  if (thumb) return <img className="days-thumb" src={thumb} alt="" draggable={false} />
  if (picture === 'route' && shape) return <ShapeThumb shape={shape} roles={roles} />
  return (
    <span className="days-thumb is-empty" aria-hidden="true">
      <IconImage />
    </span>
  )
}
