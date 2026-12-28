import { useTranslation } from 'react-i18next'
import Button from '../../../components/ui/Button'
import Section from '../../../components/ui/Section'
import { landShown } from '../../../store/sceneryData'
import { useAppStore } from '../../../store/useAppStore'
import CheckboxField from '../../../components/fields/CheckboxField'
import MapPanel, { MapCreditFields } from './MapPanel'

export default function MapPage() {
  const { t } = useTranslation()
  const shown = useAppStore((s) => s.collage.bgKind === 'map')
  const showMapBackground = useAppStore((s) => s.showMapBackground)
  const models = useAppStore(landShown)
  if (shown) return <MapPanel />
  return (
    <Section title={t('map.label')}>
      <p className="hint">{t('map.offHint')}</p>
      <div>
        <Button onClick={showMapBackground}>{t('map.show')}</Button>
      </div>
      <CheckboxField label={t('map.scaleBar.label')} checked={false} disabled onChange={() => undefined} />
      <p className="hint">{t('map.scaleBar.needsMap')}</p>
      {models && <MapCreditFields />}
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
