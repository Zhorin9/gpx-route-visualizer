import { useAppStore } from '../../store/useAppStore'
import { legInfo, type BoardingPass } from './model'

// The pass's leg as the route has it now, with its points; null when it was filled in by hand or its leg is gone.
export function usePassLeg(pass: BoardingPass) {
  const part = useAppStore((s) => s.routeSource?.parts.find((p) => p.id === pass.partId) ?? null)
  const points = useAppStore((s) => (part ? s.trackCache[part.sourceKey] : undefined))
  return part && points ? legInfo(part, points) : null
}
