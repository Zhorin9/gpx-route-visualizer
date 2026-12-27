import { useTranslation } from 'react-i18next'
import CheckboxField from '../../components/fields/CheckboxField'
import ColorField from '../../components/fields/ColorField'
import RotationField from '../../components/fields/RotationField'
import SelectField from '../../components/fields/SelectField'
import SliderField from '../../components/fields/SliderField'
import TextField from '../../components/fields/TextField'
import ElementPngSection from '../../components/panel/ElementPngSection'
import { IconCopy, IconTrash } from '../../components/icons'
import Button from '../../components/ui/Button'
import Segmented from '../../components/ui/Segmented'
import { formatDistance } from '../../core/units'
import { useAppStore } from '../../store/useAppStore'
import { legName } from '../travel/model/journey'
import { usePassLeg } from './hooks'
import { EMPTY_FIELDS, resolveFields, variantOf, type BoardingFields as Fields, type BoardingPass, type BoardingVariant } from './model'
import { boardingIdOf, boardingKind } from '../../core/model/boarding'
import type { TrackPart } from '../../types'

const MANUAL = 'manual'
// One and the same list every time: a new one on each read would render without end.
const NO_PARTS: TrackPart[] = []

export default function BoardingFields() {
  const pass = useAppStore((s) => {
    const id = s.selection?.kind === 'element' ? boardingIdOf(s.selection.element) : null
    return s.boardingPasses.find((p) => p.id === id)
  })
  return pass ? <BoardingEditor pass={pass} /> : null
}

function BoardingEditor({ pass }: { pass: BoardingPass }) {
  const { t } = useTranslation()
  const update = useAppStore((s) => s.updateBoardingPass)
  const duplicate = useAppStore((s) => s.duplicateBoardingPass)
  const remove = useAppStore((s) => s.removeBoardingPass)
  const parts = useAppStore((s) => s.routeSource?.parts ?? NO_PARTS)
  const units = useAppStore((s) => s.statsContent.units)
  const set = (patch: Partial<BoardingPass>) => update(pass.id, patch)
  const leg = usePassLeg(pass)
  // What an empty field shows instead: the leg's value, as a hint in the field.
  const auto = resolveFields(EMPTY_FIELDS, leg, (km) => formatDistance(km, units, 0))
  const field = (key: keyof Fields, label: string) => (
    <TextField label={label} value={pass.fields[key]} placeholder={auto[key]} onChange={(value) => set({ fields: { ...pass.fields, [key]: value } })} />
  )
  const legs = parts.filter((p) => p.plan)
  const gone = pass.partId != null && !legs.some((p) => p.id === pass.partId)
  const rail = pass.variant === 'rail'
  const variants: BoardingVariant[] = ['plane', 'rail']
  // The plane's jokes don't fit a train ("carriage: freedom"), so untouched samples swap with the look.
  const switchVariant = (variant: BoardingVariant) => {
    const plane = { seat: t('boarding.sample.seat'), gate: t('boarding.sample.gate') }
    const train = { seat: '45', gate: '7' }
    const [was, now] = variant === 'rail' ? [plane, train] : [train, plane]
    const fields = { ...pass.fields }
    if (fields.seat === was.seat) fields.seat = now.seat
    if (fields.gate === was.gate) fields.gate = now.gate
    set({ variant, fields })
  }
  return (
    <>
      {legs.length > 0 && (
        <SelectField
          label={t('boarding.leg')}
          value={pass.partId == null || gone ? MANUAL : String(pass.partId)}
          options={[...legs.map((p) => ({ value: String(p.id), label: p.plan ? legName(p.plan) : p.name })), { value: MANUAL, label: t('boarding.manual') }]}
          onChange={(value) => {
            const part = legs.find((p) => String(p.id) === value)
            set(part?.plan ? { partId: part.id, variant: variantOf(part.plan.mode) } : { partId: null })
          }}
        />
      )}
      <Segmented label={t('boarding.variant')} showLabel value={pass.variant} options={variants.map((value) => ({ value, label: t(`boarding.variants.${value}`) }))} onChange={switchVariant} />
      {gone && <p className="hint">{t('boarding.legGone')}</p>}
      {leg && <p className="hint">{t('boarding.hint')}</p>}
      {field('from', t('boarding.from'))}
      {field('to', t('boarding.to'))}
      {!rail && field('fromCode', t('boarding.fromCode'))}
      {!rail && field('toCode', t('boarding.toCode'))}
      {field('date', t('boarding.date'))}
      {field('distance', t('boarding.distance'))}
      {field('passenger', t('boarding.passenger'))}
      {field('seat', t('boarding.seat'))}
      {field('gate', rail ? t('boarding.carriage') : t('boarding.gate'))}
      {field('klass', t('boarding.klass'))}
      {!rail && field('boarding', t('boarding.boarding'))}
      {!rail && <CheckboxField label={t('boarding.stampOn')} checked={pass.stamp} onChange={(stamp) => set({ stamp })} />}
      <ColorField
        label={t('boarding.color')}
        value={pass.color ?? '#c8553d'}
        onChange={(color) => set({ color })}
        reset={pass.color ? { label: t('boarding.colorReset'), onReset: () => set({ color: null }) } : null}
      />
      <SliderField label={t('boarding.width')} value={pass.width} min={360} max={1060} step={10} defaultValue={rail ? 680 : 820} onChange={(width) => set({ width })} />
      <RotationField value={pass.rotation} onChange={(rotation) => set({ rotation })} />
      <div className="button-row">
        <Button size="sm" variant="ghost" icon={<IconCopy />} onClick={() => duplicate(pass.id)}>
          {t('boarding.duplicate')}
        </Button>
        <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => remove(pass.id)}>
          {t('boarding.delete')}
        </Button>
      </div>
      <ElementPngSection target={{ kind: 'element', element: boardingKind(pass.id) }} />
    </>
  )
}
