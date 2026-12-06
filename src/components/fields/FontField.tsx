import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import useDismiss from '../../hooks/useDismiss'
import useMediaQuery, { PHONE_QUERY } from '../../hooks/useMediaQuery'
import { FONT_GROUPS, ensureFontLoaded, fontWeight, type FontGroup } from '../../utils/fonts'
import UserFontsPanel, { useFontChoices } from '../../features/user-fonts/UserFontsPanel'
import { foldText } from '../../utils/foldText'
import { IconCheck, IconChevron, IconSearch } from '../icons'
import './FontField.css'

const PICKER_MIN_WIDTH = 320
const PICKER_MAX_HEIGHT = 460
const PICKER_ROOM_BELOW = 300
const EDGE = 8
const GAP = 6

const fontStyle = (family: string): CSSProperties => ({ fontFamily: `"${family}", var(--font-ui)`, fontWeight: fontWeight(family) })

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
const FontOption = memo(function FontOption({ family, id, index, selected, active, onPick, onPoint }: { family: string; id: string; index: number; selected: boolean; active: boolean; onPick: (family: string) => void; onPoint: (family: string) => void }) {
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
      <span className="font-option-name" style={fontStyle(family)}>
        {family}
      </span>
      {selected && <IconCheck className="font-option-check" />}
    </li>
  )
})

export default function FontField({ value, onChange }: { value: string; onChange: (font: string) => void }) {
  const { t } = useTranslation()
  const labelId = useId()
  const listId = useId()
  const phone = useMediaQuery(PHONE_QUERY)
  const touch = useMediaQuery('(pointer: coarse)')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  // Collapsed groups keep a long list short; a search looks through all of them anyway.
  const [expanded, setExpanded] = useState<ReadonlySet<FontGroup>>(new Set())
  // Tracked by family, not index: opening or closing a group shifts the indexes of the rows below it.
  const [activeFamily, setActiveFamily] = useState('')
  // Only keyboard moves, opening and searching bring the active row into view; a row under the
  // pointer is already visible, and scrolling it "into view" fought the user's own scrolling.
  const revealActive = useRef(false)
  const [place, setPlace] = useState<CSSProperties>({})
  const triggerRef = useRef<HTMLButtonElement>(null)
  const pickerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    if (pickerRef.current?.contains(document.activeElement)) triggerRef.current?.focus()
    setOpen(false)
  }, [])
  useDismiss(open, pickerRef, close)

  useEffect(() => {
    void ensureFontLoaded(value)
  }, [value])

  const choices = useFontChoices()
  const groupLabel = useCallback((group: FontGroup) => t(FONT_GROUPS.find((g) => g.key === group)?.label ?? 'fontField.font'), [t])

  const searching = query.trim() !== ''
  const groups = useMemo(() => {
    const wanted = foldText(query.trim())
    return FONT_GROUPS.map((g) => ({
      key: g.key,
      label: t(g.label),
      fonts: choices.filter((f) => f.group === g.key && (!wanted || foldText(f.family).includes(wanted) || foldText(t(g.label)).includes(wanted))),
    })).filter((g) => g.fonts.length)
  }, [choices, query, t])
  const isOpen = useCallback((group: FontGroup) => searching || expanded.has(group), [searching, expanded])
  const shown = useMemo(() => groups.flatMap((g) => (isOpen(g.key) ? g.fonts : [])), [groups, isOpen])
  const found = shown.findIndex((f) => f.family === activeFamily)
  const active = found < 0 ? 0 : found

  const optionId = (index: number) => `${listId}-${index}`

  function openPicker() {
    const group = choices.find((f) => f.family === value)?.group ?? choices[0]?.group
    setQuery('')
    setExpanded(new Set(group ? [group] : []))
    setActiveFamily(value)
    revealActive.current = true
    setOpen(true)
  }

  function toggleGroup(group: FontGroup) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(group)) next.delete(group)
      else next.add(group)
      return next
    })
  }

  // Callers pass a new onChange on every render; the ref keeps pick stable so the memoised rows stay put.
  const onChangeRef = useRef(onChange)
  useLayoutEffect(() => {
    onChangeRef.current = onChange
  })
  const pick = useCallback((family: string) => {
    onChangeRef.current(family)
    triggerRef.current?.focus()
    setOpen(false)
  }, [])
  const point = useCallback((family: string) => setActiveFamily(family), [])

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



  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      // Walks every font, not just the open groups, and opens the group it steps into.
      const all = groups.flatMap((g) => g.fonts)
      const from = all.findIndex((f) => f.family === shown[active]?.family)
      const next = all[Math.min(Math.max(from + step, 0), all.length - 1)]
      if (!next) return
      if (!isOpen(next.group)) setExpanded((prev) => new Set(prev).add(next.group))
      revealActive.current = true
      setActiveFamily(next.family)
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

  const current = choices.find((f) => f.family === value)

  return (
    <div className="field">
      <span id={labelId} className="field-label">
        {t('fontField.font')}
      </span>
      <button
        ref={triggerRef}
        type="button"
        className="font-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={labelId}
        aria-describedby={`${labelId}-value`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <span id={`${labelId}-value`} className="font-trigger-name" style={fontStyle(value)}>
          {value}
        </span>
        {current && <span className="font-trigger-group">{groupLabel(current.group)}</span>}
        <IconChevron className="font-trigger-chevron" />
      </button>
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

            <UserFontsPanel onAdded={pick} />

            {groups.length ? (
              <div ref={listRef} id={listId} className="font-picker-list" aria-label={t('fontField.fonts')}>
                {groups.map((group) => {
                  const groupOpen = isOpen(group.key)
                  const groupId = `${listId}-${group.key}`
                  const first = shown.indexOf(group.fonts[0])
                  return (
                    <section key={group.key} className="font-group">
                      <button
                        type="button"
                        className="font-group-toggle"
                        aria-expanded={groupOpen}
                        aria-controls={groupId}
                        disabled={searching}
                        tabIndex={-1}
                        onClick={() => toggleGroup(group.key)}
                      >
                        <IconChevron className="font-group-chevron" />
                        <span className="font-group-label">{group.label}</span>
                        <span className="font-group-count">{group.fonts.length}</span>
                      </button>
                      {groupOpen && (
                        <ul id={groupId} role="listbox" aria-label={group.label} className="font-group-list">
                          {group.fonts.map((font, i) => (
                            <FontOption key={font.family} family={font.family} id={optionId(first + i)} index={first + i} selected={font.family === value} active={first + i === active} onPick={pick} onPoint={point} />
                          ))}
                        </ul>
                      )}
                    </section>
                  )
                })}
              </div>
            ) : (
              <p className="font-picker-empty" role="status">
                {t('fontField.noMatch', { query: query.trim() })}
              </p>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}
