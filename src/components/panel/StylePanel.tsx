import ColorsBackgroundPage from './ColorsPage'
import TemplatesPage from './TemplatesPage'
import WrapperSection from './WrapperSection'
import SlideStylePage from './SlideStylePage'
import StyleHead from './StyleHead'
import SubTabs, { type OwnPage } from '../../core/panel/SubTabs'
import { IconFrame, IconLayers, IconPalette, IconSlides } from '../icons'
import { useAppStore } from '../../store/useAppStore'

// On the desktop the head names the style, so the page does not, and the styles stand in their groups.
function GroupedTemplates() {
  return <TemplatesPage grouped />
}

// Colours and background were two short pages; old projects that had either open land on the one.
const MOVED = { background: 'colors' }

export default function StylePanel({ withTemplates = true }: { withTemplates?: boolean }) {
  const series = useAppStore((s) => s.slides.length > 1 && s.carouselKind === 'slides')
  const own: OwnPage[] = [
    ...(withTemplates ? [{ id: 'presets', label: 'controlPanel.templates', family: 'text', icon: <IconLayers />, Component: GroupedTemplates } as const] : []),
    { id: 'colors', label: 'controlPanel.colorsAndBackground', family: 'data', icon: <IconPalette />, Component: ColorsBackgroundPage },
    { id: 'wrapper', label: 'controlPanel.wrapper', family: 'map', icon: <IconFrame />, Component: WrapperSection },
    ...(series ? [{ id: 'slide', label: 'controlPanel.thisSlide', family: 'photo', icon: <IconSlides />, Component: SlideStylePage } as const] : []),
  ]
  return (
    <>
      {withTemplates && <StyleHead />}
      <SubTabs tab="style" own={own} moved={MOVED} />
    </>
  )
}
