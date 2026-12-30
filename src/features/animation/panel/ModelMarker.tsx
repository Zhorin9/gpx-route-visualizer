import { useTranslation } from 'react-i18next'
import SelectField from '../../../components/fields/SelectField'
import Section from '../../../components/ui/Section'
import { selectRouteParts } from '../../../store/derived'
import { useAppStore } from '../../../store/useAppStore'
import type { VehicleId } from '../../../types'
import { artUrl, DOT_THUMB } from '../vehicleArt'
import { MODEL_RIDERS, ridesOnModel, VEHICLES } from '../vehicles'
import { RIDER_THUMBS } from './riderThumbs'

const CHOICES = ['dot', ...MODEL_RIDERS] as const

const labelOf = (id: VehicleId) => VEHICLES.find((v) => v.id === id)!.label

// On a 3D model a small figure rides along the route, in the colours of the model itself.
export default function ModelMarker() {
  const { t } = useTranslation()
  const vehicle = useAppStore((s) => s.animation.vehicle)
  const parts = useAppStore(selectRouteParts)
  const { updatePart, updateAnimation } = useAppStore.getState()
  const only = parts.length === 1 && parts[0].vehicle ? parts[0] : null
  const picked = only?.vehicle ?? vehicle
  const shown = ridesOnModel(picked) ? picked : 'dot'
  const pick = (id: VehicleId) => (only ? updatePart(only.id, { vehicle: id }) : updateAnimation({ vehicle: id }))

  return (
    <Section title={t('animation.panel.markerSection')}>
      <div className="marker-grid" role="radiogroup" aria-label={t('animation.panel.markerLook')}>
        {CHOICES.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={shown === id} className={shown === id ? 'marker-opt active' : 'marker-opt'} onClick={() => pick(id)}>
            <img src={artUrl(id === 'dot' ? DOT_THUMB : RIDER_THUMBS[id])} alt="" />
            {t(labelOf(id))}
          </button>
        ))}
      </div>
      {parts.length > 1 &&
        parts.map((part) => {
          // A leg may already have one without a figure, like a plane: it stays in sight.
          const ids: VehicleId[] = part.vehicle && !(CHOICES as readonly VehicleId[]).includes(part.vehicle) ? [...CHOICES, part.vehicle] : [...CHOICES]
          return (
            <SelectField
              key={part.id}
              label={part.name}
              value={part.vehicle ?? ''}
              options={[{ value: '' as const, label: t('animation.panel.sameAsAbove') }, ...ids.map((id) => ({ value: id, label: t(labelOf(id)) }))]}
              onChange={(v: VehicleId | '') => updatePart(part.id, { vehicle: v || undefined })}
            />
          )
        })}
      <p className="hint">{t('animation.panel.modelMarkerHint')}</p>
    </Section>
  )
}
