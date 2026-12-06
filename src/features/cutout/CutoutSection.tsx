import { useTranslation } from 'react-i18next'
import Button from '../../components/ui/Button'
import Section from '../../components/ui/Section'
import CheckboxField from '../../components/fields/CheckboxField'
import SelectField from '../../components/fields/SelectField'
import { useAppStore } from '../../store/useAppStore'
import { CUTOUT_QUALITIES, setCutoutQuality, useCutoutQuality, type CutoutQuality } from './quality'
import { dropMask, useCutoutMask, useCutoutState } from './store'
import { requestCutout } from './runCutout'

// The photos tab's part: pick a level, cut the selected slot's photo out, then choose what the cutout does.
export default function CutoutSection() {
  const { t } = useTranslation()
  const selection = useAppStore((s) => s.selection)
  const target = selection?.kind === 'slot' ? selection : null
  const assignment = useAppStore((s) => (target ? s.slides[target.slide]?.slots[target.index] : undefined))
  const updateSlot = useAppStore((s) => s.updateSlot)
  const photoId = assignment?.photoId
  const mask = useCutoutMask(photoId)
  const state = useCutoutState(photoId)
  const quality = useCutoutQuality()

  if (!target || !assignment || photoId == null) {
    return (
      <Section title={t('cutout.title')}>
        <p className="hint">{t('cutout.pickPhoto')}</p>
      </Section>
    )
  }
  const { slide, index } = target
  const cut = () => requestCutout(photoId, quality, { slide, index })
  const levels = CUTOUT_QUALITIES.map((q) => ({ value: q, label: t(`cutout.level.${q}`) }))
  const running = state?.status === 'running'
  const on = !!assignment.cutout

  return (
    <Section title={t('cutout.title')}>
      <SelectField<CutoutQuality> label={t('cutout.quality')} value={quality} options={levels} onChange={setCutoutQuality} />
      {running ? (
        <Button block disabled>
          {t('cutout.running')}
          {state.progress == null ? '' : ` ${Math.round(state.progress * 100)}%`}
        </Button>
      ) : !mask ? (
        <Button block variant="primary" onClick={cut}>
          {t(state?.status === 'error' ? 'cutout.retry' : 'cutout.cut')}
        </Button>
      ) : (
        <>
          <CheckboxField label={t('cutout.front')} checked={on} onChange={(cutout) => updateSlot(slide, index, { cutout })} />
          <CheckboxField label={t('cutout.bleed')} checked={!!assignment.cutoutBleed} disabled={!on} onChange={(cutoutBleed) => updateSlot(slide, index, { cutoutBleed })} />
          {quality !== mask.quality && (
            <Button block onClick={cut}>
              {t('cutout.recut')}
            </Button>
          )}
          <Button
            block
            variant="ghost"
            onClick={() => {
              updateSlot(slide, index, { cutout: false, cutoutBleed: false })
              // The mask belongs to the photo: it goes only when no other slot still shows this photo cut out.
              const stillUsed = useAppStore.getState().slides.some((sl) => Object.values(sl.slots).some((a) => a.photoId === photoId && a.cutout))
              if (!stillUsed) dropMask(photoId)
            }}
          >
            {t('cutout.remove')}
          </Button>
        </>
      )}
      <p className="hint">{mask ? t('cutout.frontHint') : t('cutout.hint')}</p>
    </Section>
  )
}
