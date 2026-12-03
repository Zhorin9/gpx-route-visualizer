import { GRADIENT_PRESETS } from '../../utils/gradients'
import './BackgroundTab.css'

// The ready-made gradients as swatches; the one matching the current colours is pressed.
export default function GradientPresetGrid({ value, onPick }: { value: { from: string; to: string }; onPick: (colors: { from: string; to: string }) => void }) {
  return (
    <div className="gradient-grid" role="group" aria-label="Gotowe gradienty">
      {GRADIENT_PRESETS.map((preset) => {
        const active = preset.from === value.from && preset.to === value.to
        return (
          <button
            key={preset.name}
            type="button"
            className={active ? 'gradient-preset active' : 'gradient-preset'}
            aria-pressed={active}
            onClick={() => onPick({ from: preset.from, to: preset.to })}
          >
            <span className="gradient-swatch" style={{ background: `linear-gradient(172deg, ${preset.from}, ${preset.to})` }} />
            <span>{preset.name}</span>
          </button>
        )
      })}
    </div>
  )
}
