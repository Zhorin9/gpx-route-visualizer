import { useTranslation } from 'react-i18next'
import Button from '../../../components/ui/Button'
import Section from '../../../components/ui/Section'
import { useAppStore } from '../../../store/useAppStore'
import MapPanel from './MapPanel'

export default function MapPage() {
  const { t } = useTranslation()
  const shown = useAppStore((s) => s.collage.bgKind === 'map')
  const showMapBackground = useAppStore((s) => s.showMapBackground)
  if (shown) return <MapPanel />
  return (
    <Section title={t('map.label')}>
      <p className="hint">{t('map.offHint')}</p>
      <div>
        <Button onClick={showMapBackground}>{t('map.show')}</Button>
      </div>
    </Section>
  )
}

export function MapSettingsLink() {
  const { t } = useTranslation()
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const setSubTab = useAppStore((s) => s.setSubTab)
  function open() {
    setActiveTab('route')
    setSubTab('route', 'map')
  }
  return (
    <div>
      <Button onClick={open}>{t('map.openSettings')}</Button>
    </div>
  )
}
