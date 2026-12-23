import { useTranslation } from 'react-i18next'
import ColorField from './ColorField'
import Segmented from '../ui/Segmented'
import { STICKER_COLORS } from '../../utils/sticker'
import { badgeOutline } from '../../utils/badge'
import type { BadgeShape, TextBadge } from '../../types'
import type { TKey } from '../../i18n'
import './fields.css'

type Choice = BadgeShape | 'none'

const OPTIONS: { value: Choice; label: TKey }[] = [
  { value: 'none', label: 'badgeField.none' },
  { value: 'burst', label: 'badgeField.burst' },
  { value: 'star', label: 'badgeField.star' },
  { value: 'circle', label: 'badgeField.circle' },
  { value: 'ribbon', label: 'badgeField.ribbon' },
]

// The shape itself, drawn from the same outline the canvas uses, so the choice reads at a glance.
function ShapePreview({ shape }: { shape: BadgeShape }) {
  const points = badgeOutline(shape, 10, 6)
  const xs = points.filter((_, i) => i % 2 === 0)
  const ys = points.filter((_, i) => i % 2 === 1)
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(...xs) - minX, Math.max(...ys) - minY]
  const pad = Math.max(w, h) * 0.08
  return (
    <svg className="badge-preview" viewBox={`${minX - pad} ${minY - pad} ${w + pad * 2} ${h + pad * 2}`} aria-hidden="true">
      <polygon points={points.join(' ')} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// A sticker shape under a text or an icon; `label` names what it sits under.
export default function BadgeField({ value, onChange, label = 'badgeField.shape' }: { value: TextBadge | undefined; onChange: (badge: TextBadge | undefined) => void; label?: TKey }) {
  const { t } = useTranslation()
  return (
    <>
      <Segmented
        label={t(label)}
        showLabel
        wrap
        value={value?.shape ?? 'none'}
        options={OPTIONS.map((o) => ({ ...o, label: t(o.label), icon: o.value === 'none' ? undefined : <ShapePreview shape={o.value} /> }))}
        onChange={(shape) => onChange(shape === 'none' ? undefined : { color: STICKER_COLORS[0].hex, ...value, shape })}
      />
      {value && (
        <>
          <ColorField label={t('badgeField.color')} value={value.color} onChange={(color) => onChange({ ...value, color })} />
          <p className="hint">{t('badgeField.hint')}</p>
        </>
      )}
    </>
  )
}
