import { useTranslation } from 'react-i18next'
import CheckboxField from '../../../components/fields/CheckboxField'
import Section from '../../../components/ui/Section'
import { useAppStore } from '../../../store/useAppStore'
import { sceneryOf, type Scenery } from '../../../core/model/scenery'
import { useSceneryData } from '../useScenery'
import { ColorFields, StyleFields } from './SceneryFields'

export default function SceneryPanel() {
  const { t } = useTranslation()
  const collage = useAppStore((s) => s.collage)
  const updateBackground = useAppStore((s) => s.updateBackground)
  const scenery = sceneryOf(collage)
  const update = (patch: Partial<Scenery>) => updateBackground({ scenery: patch })
  // The route went away after the mountains were picked: only the sky is left.
  if (!useSceneryData()) return null
  return (
    <>
      <Section title={t('scenery.style')}>
        <StyleFields scenery={scenery} update={update} />
      </Section>
      <Section title={t('scenery.colors')}>
        <ColorFields scenery={scenery} update={update} />
        <CheckboxField label={t('backgroundTab.autoContrast')} checked={collage.autoContrast} onChange={(autoContrast) => updateBackground({ autoContrast })} />
      </Section>
      <Section title={t('scenery.route')}>
        <CheckboxField label={t('scenery.showRoute')} checked={scenery.showRoute} onChange={(showRoute) => update({ showRoute })} />
        <p className="hint">{t('scenery.showRouteHint')}</p>
      </Section>
    </>
  )
}
