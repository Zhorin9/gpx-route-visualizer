import { IconPalette, IconCalendar } from '../../../components/icons'
import SubTabs, { type OwnPage } from '../../../core/panel/SubTabs'
import { useAppStore } from '../../../store/useAppStore'
import { showsDaysTab } from '../../../utils/series'
import DayFocus from './DayFocus'
import DaysList from './DaysList'
import DaysLook from './DaysLook'
import useDays from './useDays'
import './DaysTab.css'

const PAGES: OwnPage[] = [
  { id: 'list', label: 'daysTab.list', Component: DaysList, icon: <IconCalendar />, family: 'text' },
  { id: 'look', label: 'daysTab.look', Component: DaysLook, icon: <IconPalette />, family: 'route' },
]

function OpenDay({ id }: { id: string }) {
  const days = useDays()
  const row = days.rows.find((r) => r.key === id)
  return row ? <DayFocus row={row} days={days} /> : <SubTabs tab="days" own={PAGES} />
}

export default function DaysTab() {
  const shown = useAppStore(showsDaysTab)
  const openDay = useAppStore((s) => s.openDay)
  if (!shown) return null
  return openDay ? <OpenDay id={openDay} /> : <SubTabs tab="days" own={PAGES} />
}
