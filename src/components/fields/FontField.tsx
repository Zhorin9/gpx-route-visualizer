import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import useDismiss from '../../hooks/useDismiss'
import useMediaQuery, { PHONE_QUERY } from '../../hooks/useMediaQuery'
import { useAppStore } from '../../store/useAppStore'
import { FONT_GROUPS, ensureFontLoaded, fontWeight, type FontGroup } from '../../utils/fonts'
import UserFontsPanel, { useFontChoices } from '../../features/user-fonts/UserFontsPanel'
import { foldText } from '../../utils/foldText'
import { IconCheck, IconChevron, IconSearch } from '../icons'
import './FontField.css'

const PICKER_MIN_WIDTH = 372
const PICKER_MAX_HEIGHT = 520
const PICKER_ROOM_BELOW = 340
const EDGE = 8
const GAP = 6
const SAMPLE_MAX = 32

type Category = FontGroup | 'all'

const fontStyle = (family: string): CSSProperties => ({ fontFamily: `"${family}", var(--font-ui)`, fontWeight: fontWeight(family) })

// The first line of the user's own text, short enough for a row; nothing to show falls back to the family name.
function sampleLine(text: string | undefined): string {
  const line = (text ?? '').split('\n').find((l) => l.trim())?.trim() ?? ''
  return line.length > SAMPLE_MAX ? `${line.slice(0, SAMPLE_MAX - 1).trimEnd()}…` : line
}

const samePlace = (a: CSSProperties, b: CSSProperties) => a.left === b.left && a.width === b.width && a.top === b.top && a.bottom === b.bottom && a.maxHeight === b.maxHeight

function placeBelowOrAbove(trigger: DOMRect): CSSProperties {
  const width = Math.min(Math.max(trigger.width, PICKER_MIN_WIDTH), window.innerWidth - EDGE * 2)
  const left = Math.min(Math.max(trigger.left, EDGE), window.innerWidth - width - EDGE)
  const below = window.innerHeight - trigger.bottom - GAP - EDGE
  const above = trigger.top - GAP - EDGE
  if (below >= PICKER_ROOM_BELOW || below >= above) return { left, width, top: trigger.bottom + GAP, maxHeight: Math.min(PICKER_MAX_HEIGHT, below) }
  return { left, width, bottom: window.innerHeight - trigger.top + GAP, maxHeight: Math.min(PICKER_MAX_HEIGHT, above) }
}

// Memoised with stable handlers: scrolling or moving the pointer re-renders only the rows whose state changed.
const FontOption = memo(function FontOption({ family, sample, id, index, selected, active, onPick, onPoint }: { family: string; sample: string; id: string; index: number; selected: boolean; active: boolean; onPick: (family: string) => void; onPoint: (family: string) => void }) {
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    const row = ref.current
    if (!row) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      void ensureFontLoaded(family)
      observer.disconnect()
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [family])
  return (
    <li ref={ref} id={id} data-index={index} role="option" aria-selected={selected} className={['font-option', selected && 'is-selected', active && 'is-active'].filter(Boolean).join(' ')} onPointerMove={() => onPoint(family)} onClick={() => onPick(family)}>
      <span className="font-option-face" style={fontStyle(family)} aria-hidden={sample ? true : undefined}>
        {sample || family}
      </span>
      {sample && <span className="font-option-name">{family}</span>}
      {selected && <IconCheck className="font-option-check" />}
    </li>
  )
})

// `reset`: a way back to the font the field follows (the card style's), beside the label.
export default function FontField({ value, onChange, sample, reset, label, preview }: { value: string; onChange: (font: string) => void; sample?: string; reset?: { label: string; onReset: () => void } | null; label?: string; preview?: string }) {
  const { t } = useTranslation()
  const labelId = useId()
  const listId = useId()
  const phone = useMediaQuery(PHONE_QUERY)
  const touch = useMediaQuery('(pointer: coarse)')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category>('all')
  // Tracked by family, not index: changing the category shifts the indexes.
  const [activeFamily, setActiveFamily] = useState('')
  // Only keyboard moves, opening and searching bring the active row into view; a row under the
  // pointer is already visible, and scrolling it "into view" fought the user's own scrolling.
  const revealActive = useRef(false)
  const [place, setPlace] = useState<CSSProperties>({})
  const triggerRef = useRef<HTMLButtonElement>(null)
  const pickerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const text = sampleLine(sample)

  // Callers pass a new onChange on every render; the ref keeps the handlers stable so the memoised rows stay put.
  const onChangeRef = useRef(onChange)
  useLayoutEffect(() => {
    onChangeRef.current = onChange
  })

  // Live preview: the font under the pointer or the keyboard goes onto the design while the picker is
  // open, inside a history draft. Picking keeps it as one undo step; anything else puts the original back.
  const original = useRef(value)
  const [originalFamily, setOriginalFamily] = useState(value)
  const shownOnDesign = useRef(value)
  const pending = useRef<string | null>(null)
  const frame = useRef(0)
  const kept = useRef(false)

  const show = useCallback((family: string) => {
    pending.current = family
    void ensureFontLoaded(family).then(() => {
      if (pending.current !== family || frame.current) return
      // One canvas update per frame however fast the pointer sweeps the list.
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        const next = pending.current
        if (next === null || next === shownOnDesign.current) return
        shownOnDesign.current = next
        onChangeRef.current(next)
      })
    })
  }, [])

  useEffect(() => {
    if (!open) return
    const { startDraft, endDraft } = useAppStore.getState()
    kept.current = false
    startDraft()
    return () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      pending.current = null
      if (!kept.current && shownOnDesign.current !== original.current) {
        shownOnDesign.current = original.current
        onChangeRef.current(original.current)
      }
      endDraft(kept.current)
    }
  }, [open])

  const close = useCallback(() => {
    if (pickerRef.current?.contains(document.activeElement)) triggerRef.current?.focus()
    setOpen(false)
  }, [])
  useDismiss(open, pickerRef, close)

  useEffect(() => {
    void ensureFontLoaded(value)
  }, [value])

  const choices = useFontChoices()
  const groupName = useCallback((group: FontGroup) => t(`fontField.groups.${group}`), [t])
  const presentGroups = useMemo(() => FONT_GROUPS.filter((g) => choices.some((f) => f.group === g.key)), [choices])

  const searching = query.trim() !== ''
  const groups = useMemo(() => {
    const wanted = foldText(query.trim())
    return presentGroups
      .filter((g) => searching || category === 'all' || g.key === category)
      .map((g) => ({
        key: g.key,
        label: t(g.label),
        fonts: choices.filter((f) => f.group === g.key && (!wanted || foldText(f.family).includes(wanted) || foldText(t(g.label)).includes(wanted) || foldText(groupName(g.key)).includes(wanted))),
      }))
      .filter((g) => g.fonts.length)
  }, [choices, presentGroups, query, searching, category, t, groupName])
  const shown = useMemo(() => groups.flatMap((g) => g.fonts), [groups])
  const found = shown.findIndex((f) => f.family === activeFamily)
  const active = found < 0 ? 0 : found
  const headed = searching || category === 'all'

  const optionId = (index: number) => `${listId}-${index}`

  function openPicker() {
    original.current = value
    setOriginalFamily(value)
    shownOnDesign.current = value
    setQuery('')
    setCategory('all')
    setActiveFamily(value)
    revealActive.current = true
    setOpen(true)
  }

  const pick = useCallback((family: string) => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    pending.current = null
    kept.current = true
    if (family !== shownOnDesign.current) {
      shownOnDesign.current = family
      onChangeRef.current(family)
    }
    triggerRef.current?.focus()
    setOpen(false)
  }, [])
  const point = useCallback(
    (family: string) => {
      setActiveFamily(family)
      show(family)
    },
    [show],
  )

  // Stepping straight from the field: every press lands on the design (a quick run of them is one undo step).
  function step(by: 1 | -1) {
    const from = choices.findIndex((f) => f.family === value)
    const next = choices[(from + by + choices.length) % choices.length]
    if (!next) return
    void ensureFontLoaded(next.family).then(() => onChangeRef.current(next.family))
  }

  useLayoutEffect(() => {
    if (!open || phone) return
    const follow = (e?: Event) => {
      // Scrolling the list itself doesn't move the trigger: no new position, no re-render.
      if (e?.target instanceof Node && pickerRef.current?.contains(e.target)) return
      if (!triggerRef.current) return
      const next = placeBelowOrAbove(triggerRef.current.getBoundingClientRect())
      setPlace((prev) => (samePlace(prev, next) ? prev : next))
    }
    follow()
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, true)
    return () => {
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, true)
    }
  }, [open, phone])

  useEffect(() => {
    if (!open || !revealActive.current) return
    revealActive.current = false
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, shown])

  function moveTo(index: number) {
    const next = shown[Math.min(Math.max(index, 0), shown.length - 1)]
    if (!next) return
    revealActive.current = true
    setActiveFamily(next.family)
    show(next.family)
  }

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      moveTo(active + (e.key === 'ArrowDown' ? 1 : -1))
    } else if ((e.key === 'PageDown' || e.key === 'PageUp') && shown.length) {
      e.preventDefault()
      moveTo(active + (e.key === 'PageDown' ? 6 : -6))
    } else if (e.key === 'Enter' && shown[active]) {
      e.preventDefault()
      pick(shown[active].family)
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  function search(text: string) {
    setQuery(text)
    revealActive.current = true
    setActiveFamily('')
  }

  function choose(next: Category) {
    setCategory(next)
    setQuery('')
    revealActive.current = true
    listRef.current?.scrollTo({ top: 0 })
  }

  const current = choices.find((f) => f.family === value)

  return (
    <div className="field">
      <div className="field-head">
        <span id={labelId} className="field-label">
          {label ?? t('fontField.font')}
        </span>
        {reset && (
          <button type="button" className="field-reset" onClick={reset.onReset}>
            {reset.label}
          </button>
        )}
      </div>
      <div className="font-field">
        <button
          ref={triggerRef}
          type="button"
          className="font-trigger"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={labelId}
          aria-describedby={`${labelId}-value`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => (open ? close() : openPicker())}
        >
          {/* `preview`: the person's own words in the font, with its name beside them. */}
          <span id={`${labelId}-value`} className="font-trigger-name" style={fontStyle(value)} aria-label={preview ? value : undefined}>
            {preview || value}
          </span>
          {preview && (
            <span className="font-trigger-family" aria-hidden="true">
              {value}
            </span>
          )}
          <IconChevron className="font-trigger-chevron" />
        </button>
        <div className="font-step">
          <button type="button" className="font-step-btn" aria-label={t('fontField.previous')} title={t('fontField.previous')} disabled={open} onClick={() => step(-1)}>
            <IconChevron className="font-step-prev" />
          </button>
          <button type="button" className="font-step-btn" aria-label={t('fontField.next')} title={t('fontField.next')} disabled={open} onClick={() => step(1)}>
            <IconChevron className="font-step-next" />
          </button>
        </div>
      </div>
      {!current && <p className="hint">{t('userFonts.notHere', { family: value })}</p>}

      {open &&
        createPortal(
          <div ref={pickerRef} className={phone ? 'font-picker is-sheet' : 'font-picker'} style={phone ? undefined : place} role="dialog" aria-label={t('fontField.font')}>
            <label className="font-picker-search">
              <IconSearch className="font-picker-search-icon" />
              <input
                type="search"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={shown[active] ? optionId(active) : undefined}
                aria-label={t('fontField.search')}
                placeholder={t('fontField.search')}
                autoFocus={!touch}
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={(e) => search(e.target.value)}
                onKeyDown={onSearchKey}
              />
            </label>

            <div className="font-picker-categories" role="radiogroup" aria-label={t('fontField.category')}>
              {(['all', ...presentGroups.map((g) => g.key)] as Category[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={!searching && category === key}
                  tabIndex={-1}
                  className="font-category"
                  onClick={() => choose(key)}
                >
                  {key === 'all' ? t('fontField.all') : groupName(key)}
                </button>
              ))}
            </div>

            {groups.length ? (
              <div ref={listRef} id={listId} className="font-picker-list" role="listbox" aria-label={t('fontField.fonts')} onPointerLeave={() => !touch && show(original.current)}>
                {groups.map((group) => {
                  const first = shown.indexOf(group.fonts[0])
                  return (
                    <ul key={group.key} role="group" aria-label={group.label} className="font-group">
                      {headed && (
                        <li role="presentation" className="font-group-heading">
                          <span>{group.label}</span>
                          <span className="font-group-count">{group.fonts.length}</span>
                        </li>
                      )}
                      {group.fonts.map((font, i) => (
                        <FontOption
                          key={font.family}
                          family={font.family}
                          sample={text}
                          id={optionId(first + i)}
                          index={first + i}
                          selected={font.family === originalFamily}
                          active={first + i === active}
                          onPick={pick}
                          onPoint={point}
                        />
                      ))}
                    </ul>
                  )
                })}
              </div>
            ) : (
              <p className="font-picker-empty" role="status">
                {t('fontField.noMatch', { query: query.trim() })}
              </p>
            )}

            <footer className="font-picker-foot">
              {!touch && <p className="font-picker-hint">{t('fontField.liveHint')}</p>}
              <UserFontsPanel onAdded={pick} manage={category === 'user'} />
            </footer>
          </div>,
          document.body,
        )}
    </div>
  )
}
