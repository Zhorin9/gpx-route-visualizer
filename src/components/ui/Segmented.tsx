import type { SelectOption } from '../../types'

export interface SegmentedProps<T extends string> {
  label: string
  value: T
  options: SelectOption<T>[]
  onChange: (value: T) => void
  // Shows the label above the control; otherwise it's only exposed to screen readers.
  showLabel?: boolean
  disabled?: boolean
  // Too many options for one row: they wrap in a grid of three.
  wrap?: boolean
  // Four long labels: two rows of two.
  pairs?: boolean
  // Icons stand in for the labels, which stay for screen readers and the tooltip.
  iconOnly?: boolean
}

export default function Segmented<T extends string>({ label, value, options, onChange, showLabel = false, disabled, wrap, pairs, iconOnly }: SegmentedProps<T>) {
  return (
    <div className="field">
      {showLabel && <span className="field-label">{label}</span>}
      <div className={wrap ? 'segmented wrap' : pairs ? 'segmented wrap pairs' : 'segmented'} role="radiogroup" aria-label={label}>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={opt.value === value}
            className={opt.value === value ? 'segment active' : 'segment'}
            onClick={() => onChange(opt.value)}
            disabled={disabled || opt.disabled}
            title={iconOnly ? opt.label : undefined}
          >
            {opt.icon}
            {iconOnly ? <span className="visually-hidden">{opt.label}</span> : opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}
