import { useTranslation } from 'react-i18next'
import BackgroundTab from './BackgroundTab'
import PhotoPaletteSection from './PhotoPaletteSection'
import StickerColorSection from './StickerColorSection'
import ColorField from '../fields/ColorField'
import Section from '../ui/Section'
import { useAppStore } from '../../store/useAppStore'

// The style's own colours, always there to change: the route, every text, and the outline when it has its own.
// The ground is the background's, set just below with its kind.
function StyleColorsSection() {
  const { t } = useTranslation()
  const route = useAppStore((s) => s.routeStyle)
  const text = useAppStore((s) => s.statsStyle.color)
  const updateRouteStyle = useAppStore((s) => s.updateRouteStyle)
  const setTextColor = useAppStore((s) => s.setTextColor)
  return (
    <Section title={t('colorsPage.styleColors')}>
      <ColorField label={t('colorsPage.route')} value={route.color} onChange={(color) => updateRouteStyle({ color })} />
      <ColorField label={t('colorsPage.text')} value={text} onChange={setTextColor} />
      {route.glowColor != null && <ColorField label={t('colorsPage.accent')} value={route.glowColor} onChange={(glowColor) => updateRouteStyle({ glowColor })} />}
    </Section>
  )
}

// Colours and background on one page: the colours to change first, ideas from the photos when there are any,
// then what the card lies on. The sticker colour shows only with a sticker style.
export default function ColorsPage() {
  const hasPhotos = useAppStore((s) => s.photos.length > 0)
  const sticker = useAppStore((s) => s.sticker != null)
  return (
    <>
      <StyleColorsSection />
      {hasPhotos && <PhotoPaletteSection />}
      <BackgroundTab />
      {sticker && <StickerColorSection />}
    </>
  )
}
