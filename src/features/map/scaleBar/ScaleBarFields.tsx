import { useTranslation } from 'react-i18next'
import ColorField from '../../../components/fields/ColorField'
import CheckboxField from '../../../components/fields/CheckboxField'
import SliderField from '../../../components/fields/SliderField'
import Segmented from '../../../components/ui/Segmented'
import { FORMATS } from '../../../core/formats/registry'
import { distanceUnit } from '../../../core/units'
import { useViewTransform } from '../../../core/route/view'
import { useTrackFit } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { DEFAULT_SCALE_BAR, scaleBarOf, type ScaleBarSettings, type ScaleBarVariant } from '../../../core/model/map'
import { LARGE_AREA_SPREAD, scaleSpread, scaleText } from './model'
import { scaleBarHeight, useScaleBarBox, useScaleLength } from './useScaleBar'

const VARIANTS: ScaleBarVariant[] = ['checker', 'ticks', 'segment']

function useUpdateScaleBar() {
  const map = useAppStore((s) => s.map)
  const updateMap = useAppStore((s) => s.updateMap)
  return (patch: Partial<ScaleBarSettings>) => updateMap({ scaleBar: { ...scaleBarOf(map), ...patch } })
}

// Whether the scale changes noticeably over the slide the bar stands on.
function useLargeArea(): boolean {
  const fit = useTrackFit()
  const transform = useViewTransform()
  const aspectKey = useAppStore((s) => s.aspectKey)
  const settings = scaleBarOf(useAppStore((s) => s.map))
  const { x } = useScaleBarBox(settings.width, scaleBarHeight(settings.size))
  if (!fit) return false
  return scaleSpread(fit, transform, x + settings.width / 2, FORMATS[aspectKey].h) > LARGE_AREA_SPREAD
}

export default function ScaleBarFields() {
  const { t } = useTranslation()
  const settings = scaleBarOf(useAppStore((s) => s.map))
  const textColor = useAppStore((s) => s.statsStyle.color)
  const units = useAppStore((s) => s.statsContent.units)
  const update = useUpdateScaleBar()
  const length = useScaleLength()
  const large = useLargeArea()
  return (
    <>
      <p className="hint">
        <strong>{t('map.scaleBar.imagesOnly')}</strong> {t('map.scaleBar.noVideo')}
      </p>
      <Segmented
        label={t('map.scaleBar.variant')}
        showLabel
        value={settings.variant}
        options={VARIANTS.map((value) => ({ value, label: t(`map.scaleBar.variants.${value}`) }))}
        onChange={(variant) => update({ variant })}
      />
      <SliderField label={t('map.scaleBar.width')} unit="px" min={80} max={800} step={10} value={settings.width} defaultValue={DEFAULT_SCALE_BAR.width} onChange={(width) => update({ width })} />
      <SliderField label={t('map.scaleBar.size')} unit="px" min={12} max={60} value={settings.size} defaultValue={DEFAULT_SCALE_BAR.size} onChange={(size) => update({ size })} />
      <ColorField label={t('map.scaleBar.color')} value={settings.color ?? textColor} onChange={(color) => update({ color })} />
      {settings.color != null && settings.color !== textColor && (
        <button type="button" className="link-btn" onClick={() => update({ color: null })}>
          {t('map.scaleBar.colorLikeTexts')}
        </button>
      )}
      <CheckboxField label={t('map.scaleBar.shadow')} checked={settings.shadow} onChange={(shadow) => update({ shadow })} />
      <p className="hint">
        {length ? t('map.scaleBar.now', { length: scaleText(length) }) : null} {t('map.scaleBar.howLong')} {t('map.scaleBar.units', { unit: distanceUnit(units) })}
      </p>
      {large && <p className="hint">{t('map.scaleBar.largeArea')}</p>}
    </>
  )
}
