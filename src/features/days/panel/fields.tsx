import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isIsoDate } from '../dates'
import { plainNumber, readNumber } from './numbers'

interface AutoFieldProps {
  label: string
  // The automatic value as the way back names it; absent when there is nothing to go back to.
  auto?: string
  // Where the automatic value comes from.
  source?: string
  edited: boolean
  onReset: () => void
}

// The label with where the value comes from, or, once it was changed, the way back.
function FieldHead({ id, label, auto, source, edited, onReset }: AutoFieldProps & { id: string }) {
  const { t } = useTranslation()
  const restore = t('daysTab.restore', { value: auto || t('daysTab.restoreEmpty') })
  return (
    <div className="field-head">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {edited ? (
        <button type="button" className="field-reset days-reset" title={restore} onClick={onReset}>
          {restore}
        </button>
      ) : (
        source && <span className="days-source">{source}</span>
      )}
    </div>
  )
}

export function AutoTextField({ value, placeholder, maxLength, focused, onFocused, onChange, ...head }: AutoFieldProps & { value: string; placeholder?: string; maxLength?: number; focused?: boolean; onFocused?: () => void; onChange: (value: string) => void }) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!focused) return
    ref.current?.focus()
    ref.current?.select()
    onFocused?.()
  }, [focused, onFocused])
  return (
    <div className="field">
      <FieldHead id={id} {...head} />
      <input ref={ref} id={id} type="text" value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export function AutoDateField({ value, onChange, ...head }: AutoFieldProps & { value: string; onChange: (iso: string) => void }) {
  const id = useId()
  // A year being typed reads 0002, 0020, 0202 first; putting the old date back would stop it there.
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="field">
      <FieldHead
        id={id}
        {...head}
        onReset={() => {
          setDraft(null)
          head.onReset()
        }}
      />
      <input
        id={id}
        type="date"
        value={draft ?? value}
        onChange={(e) => {
          setDraft(e.target.value)
          if (isIsoDate(e.target.value)) onChange(e.target.value)
        }}
        onBlur={() => setDraft(null)}
      />
    </div>
  )
}

export function AutoNumberField({ value, unit, digits, onChange, ...head }: AutoFieldProps & { value: number | null; unit: string; digits: number; onChange: (value: number | null) => void }) {
  const { t } = useTranslation()
  const id = useId()
  // What is being typed, so "9," isn't rewritten under the cursor.
  const [draft, setDraft] = useState<string | null>(null)
  const bad = draft != null && readNumber(draft) === undefined
  return (
    <div className="field">
      <FieldHead
        id={id}
        {...head}
        onReset={() => {
          setDraft(null)
          head.onReset()
        }}
      />
      <div className="days-unit">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={draft ?? plainNumber(value, digits)}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `${id}-error` : undefined}
          onChange={(e) => {
            setDraft(e.target.value)
            const next = readNumber(e.target.value)
            if (next !== undefined) onChange(next)
          }}
          onBlur={() => setDraft(null)}
        />
        <span aria-hidden="true">{unit}</span>
      </div>
      {bad && (
        <p id={`${id}-error`} className="hint days-error" role="alert">
          {t('daysTab.badNumber')}
        </p>
      )}
    </div>
  )
}
