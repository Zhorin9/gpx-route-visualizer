import { useTranslation } from 'react-i18next'
import { GRADIENT_PRESETS } from '../../utils/gradients'
import './BackgroundTab.css'

// The ready-made gradients as swatches; the one matching the current colours is pressed.
export default function GradientPresetGrid({ value, onPick }: { value: { from: string; to: string }; onPick: (colors: { from: string; to: string }) => void }) {
  const { t } = useTranslation()
  return (
    <div className="preset-grid" role="group" aria-label={t('backgroundTab.gradientPresets')}>
      {GRADIENT_PRESETS.map((preset) => {
        const active = preset.from === value.from && preset.to === value.to
        return (
          <button
            key={preset.name}
            type="button"
            className={active ? 'preset-tile active' : 'preset-tile'}
            aria-pressed={active}
            onClick={() => onPick({ from: preset.from, to: preset.to })}
          >
            <span className="preset-swatch" style={{ background: `linear-gradient(172deg, ${preset.from}, ${preset.to})` }} />
            <span>{t(preset.name)}</span>
          </button>
        )
      })}
    </div>
  )
}
