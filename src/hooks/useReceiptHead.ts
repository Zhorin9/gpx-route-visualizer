import { selectTrack } from '../store/derived'
import { useAppStore } from '../store/useAppStore'
import { formatDateSpan } from '../utils/wrappers/routeFields'

const pad = (n: number) => String(n).padStart(2, '0')

// The receipt's automatic heading: the place, then the date and the start time from the track. The start
// is the first point that has a time, as on the stamp: an edited GPX often has none on its first point.
export default function useReceiptHead(): string {
  const start = useAppStore((s) => selectTrack(s)?.points.find((p) => p.time != null)?.time ?? null)
  const title = useAppStore((s) => s.wrapper.fields.title || s.wrapper.fields.place)
  const fieldDate = useAppStore((s) => s.wrapper.fields.date)
  const when = start != null ? new Date(start) : null
  const clock = when ? `${pad(when.getHours())}:${pad(when.getMinutes())}` : ''
  const date = fieldDate || (when ? formatDateSpan(when, when) : '')
  return [title, [date, clock].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
}
