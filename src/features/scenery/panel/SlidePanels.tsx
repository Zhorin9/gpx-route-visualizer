import { useTranslation } from 'react-i18next'
import CheckboxField from '../../../components/fields/CheckboxField'
import TextField from '../../../components/fields/TextField'
import Section from '../../../components/ui/Section'
import useSlideScene from '../../../hooks/useSlideScene'
import { useAppStore } from '../../../store/useAppStore'
import type { ProfileSlide } from '../../../types'
import { autoCaption, slideSceneryText } from '../slide'
import { sceneryOf, type Scenery, type SceneryText } from '../../../core/model/scenery'
import { ColorFields, StyleFields } from './SceneryFields'

interface Props {
  slide: ProfileSlide
  index: number
}

export function MountainSlideFields({ slide, index }: Props) {
  const { t } = useTranslation()
  const updateSlide = useAppStore((s) => s.updateSlide)
  const scene = useSlideScene()
  const text = slideSceneryText(slide)
  const setText = (patch: Partial<SceneryText>) => updateSlide(index, { sceneryText: { ...text, ...patch } })
  const scenery = sceneryOf(slide)
  return (
    <>
      <StyleFields scenery={scenery} update={(patch) => updateSlide(index, { scenery: { ...scenery, ...patch } })} />
      <CheckboxField label={t('scenery.text')} checked={text.shown} onChange={(shown) => setText({ shown })} />
      {text.shown && (
        <>
          <TextField label={t('scenery.title')} value={text.title ?? ''} placeholder={scene.mountains.name} onChange={(title) => setText({ title })} />
          <TextField label={t('scenery.caption')} value={text.caption ?? ''} placeholder={autoCaption(scene)} onChange={(caption) => setText({ caption })} />
          <p className="hint">{t('scenery.textHint')}</p>
        </>
      )}
    </>
  )
}

export function MountainSlideStyle({ slide, index }: Props) {
  const { t } = useTranslation()
  const updateSlide = useAppStore((s) => s.updateSlide)
  const scenery = sceneryOf(slide)
  const update = (patch: Partial<Scenery>) => updateSlide(index, { scenery: { ...scenery, ...patch } })
  return (
    <>
      <Section title={t('scenery.style')}>
        <StyleFields scenery={scenery} update={update} />
      </Section>
      <Section title={t('scenery.colors')}>
        <ColorFields scenery={scenery} update={update} />
      </Section>
    </>
  )
}
