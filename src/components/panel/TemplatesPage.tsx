import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import CheckboxField from '../fields/CheckboxField'
import Button from '../ui/Button'
import TemplateThumb from './TemplateThumb'
import { isPlainLook, PHOTO_GRADES } from '../../utils/photoLook'
import { IconMore } from '../icons'
import useDismiss from '../../hooks/useDismiss'
import { useAppStore } from '../../store/useAppStore'
import { deleteTemplate, toggleFavoriteTemplate, usePreferences } from '../../store/preferences'
import { templatePartsFor } from '../../store/slices/templatesSlice'
import useLookChanged from './useLookChanged'
import { useCardLook } from './cardLook'
import { restyle } from './restyle'
import { settlePending } from '../../store/pendingChange'
import { BUILT_IN_TEMPLATES, templateName } from '../../utils/templates'
import type { StyleTemplate, TemplateGroup, TemplateParts } from '../../types'
import type { TKey } from '../../i18n'
import './TemplatesPage.css'

const PART_LABELS: { key: keyof TemplateParts; label: TKey }[] = [
  { key: 'fonts', label: 'templatesPage.partFonts' },
  { key: 'route', label: 'templatesPage.partRoute' },
  { key: 'frame', label: 'templatesPage.partFrame' },
  { key: 'colors', label: 'templatesPage.partColors' },
  { key: 'layout', label: 'templatesPage.partLayout' },
  { key: 'points', label: 'templatesPage.partPoints' },
  { key: 'effects', label: 'templatesPage.partEffects' },
]

// A collage has no route and no places to pin photos to.
const ROUTE_PARTS: (keyof TemplateParts)[] = ['route', 'points']

type Filter = 'recent' | 'favorite' | 'all' | TemplateGroup | 'custom'

const FILTERS: { key: Filter; label: TKey }[] = [
  { key: 'recent', label: 'templatesPage.filterRecent' },
  { key: 'favorite', label: 'templatesPage.filterFavorite' },
  { key: 'all', label: 'templatesPage.filterAll' },
  { key: 'basic', label: 'templatesPage.filterBasic' },
  { key: 'natural', label: 'templatesPage.filterNatural' },
  { key: 'retro', label: 'templatesPage.filterRetro' },
  { key: 'dark', label: 'templatesPage.filterDark' },
  { key: 'sticker', label: 'templatesPage.filterSticker' },
  { key: 'poster', label: 'templatesPage.filterPoster' },
  { key: 'custom', label: 'templatesPage.filterCustom' },
]

// Recent and favourite keep their own order; a group keeps the list's.
function filtered(templates: StyleTemplate[], filter: Filter, recent: string[], favorite: string[]): StyleTemplate[] {
  const byIds = (ids: string[]) => ids.flatMap((id) => templates.find((t) => t.id === id) ?? [])
  if (filter === 'recent') return byIds(recent)
  if (filter === 'favorite') return byIds(favorite)
  if (filter === 'all') return templates
  return templates.filter((t) => (t.custom ? 'custom' : (t.group ?? 'basic')) === filter)
}

function CardMenu({ template, onClose }: { template: StyleTemplate; onClose: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const favorite = usePreferences((p) => p.favoriteTemplates.includes(template.id))
  useDismiss(true, ref, onClose)
  const run = (action: () => void) => () => {
    action()
    onClose()
  }
  return (
    <div ref={ref} className="template-menu" role="menu">
      <button type="button" role="menuitem" onClick={run(() => toggleFavoriteTemplate(template.id))}>
        {favorite ? t('templatesPage.unfavorite') : t('templatesPage.favorite')}
      </button>
      {template.custom && (
        <button type="button" role="menuitem" className="danger" onClick={run(() => deleteTemplate(template.id))}>
          {t('templatesPage.delete')}
        </button>
      )}
    </div>
  )
}

function SaveTemplate({ onSaved }: { onSaved?: () => void }) {
  const { t } = useTranslation()
  const saveTemplate = useAppStore((s) => s.saveTemplate)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  if (!naming)
    return (
      <Button size="sm" onClick={() => setNaming(true)}>
        {t('templatesPage.saveCurrent')}
      </Button>
    )
  return (
    <form
      className="template-name-row"
      onSubmit={(e) => {
        e.preventDefault()
        saveTemplate(name)
        onSaved?.()
        setName('')
        setNaming(false)
      }}
    >
      <div className="field">
        <input type="text" autoFocus placeholder={t('templatesPage.templateName')} value={name} onChange={(e) => setName(e.target.value)} aria-label={t('templatesPage.templateName')} />
      </div>
      <Button variant="primary" type="submit">
        {t('templatesPage.save')}
      </Button>
      <Button type="button" onClick={() => setNaming(false)}>
        {t('common.cancel')}
      </Button>
    </form>
  )
}

function PreviewBar({ template }: { template: StyleTemplate }) {
  const { t } = useTranslation()
  // The preview's base, not the previewed slides, decides whether the layout holds every photo.
  const preferred = usePreferences((p) => p.templateParts)
  const parts = useAppStore(useShallow((s) => templatePartsFor({ ...s, ...s.templatePreview?.base }, template, preferred)))
  const setParts = useAppStore((s) => s.setTemplateParts)
  const keepPreview = useAppStore((s) => s.keepPreview)
  const endPreview = useAppStore((s) => s.endPreview)
  const collageMode = useAppStore((s) => s.mode === 'collage')
  const [choosing, setChoosing] = useState(false)
  const anyPart = Object.values(parts).some(Boolean)
  const grade = template.photoLook && !isPlainLook(template.photoLook) ? PHOTO_GRADES.find((g) => g.value === template.photoLook?.grade)?.label : null
  return (
    <div className="template-preview-bar" role="region" aria-label={t('templatesPage.previewLabel')}>
      <div className="template-preview-head">
        <span>
          {t('templatesPage.preview')} <strong>{templateName(template)}</strong>
        </span>
        <button type="button" className="link-btn" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          {t('templatesPage.chooseParts')}
        </button>
      </div>
      {/* Photos keep their own colours unless asked: the style's film look is opt-in. */}
      {grade && <CheckboxField label={t('templatesPage.applyToPhotos', { grade: t(grade).toLowerCase() })} checked={parts.photo} onChange={(photo) => setParts({ ...parts, photo })} />}
      <div className="button-row">
        <Button variant="primary" size="sm" disabled={!anyPart} onClick={keepPreview}>
          {t('templatesPage.apply')}
        </Button>
        <Button size="sm" onClick={() => restyle(endPreview)}>
          {t('templatesPage.revert')}
        </Button>
      </div>
      {choosing && (
        <div className="template-parts">
          {PART_LABELS.filter(({ key }) => !collageMode || !ROUTE_PARTS.includes(key)).map(({ key, label }) => (
            <CheckboxField key={key} label={t(label)} checked={parts[key]} onChange={(on) => setParts({ ...parts, [key]: on })} />
          ))}
        </div>
      )}
    </div>
  )
}

const GROUPS = FILTERS.filter(({ key }) => !['recent', 'favorite', 'all', 'custom'].includes(key))

type Group = TemplateGroup | 'mine'

// The person's own shelf. A style stands in it once, on the first of these it belongs to.
const MINE: Filter[] = ['favorite', 'custom', 'recent']

function useTemplates() {
  const custom = usePreferences((p) => p.customTemplates)
  const recent = usePreferences((p) => p.recentTemplates)
  const favorite = usePreferences((p) => p.favoriteTemplates)
  const templates = [...BUILT_IN_TEMPLATES, ...custom]
  const current = useAppStore((s) => templates.find((x) => x.id === s.templateId))
  const pick = (filter: Filter) => filtered(templates, filter, recent, favorite)
  return { templates, current, pick }
}

interface CardGridProps {
  items: StyleTemplate[]
  onFrame: string | undefined
  ratio?: string
  // The card whose menu is open, one on the whole page.
  menuOf: string | null
  setMenuOf: (id: string | null) => void
}

function CardGrid({ items, onFrame, ratio, menuOf, setMenuOf }: CardGridProps) {
  const { t } = useTranslation()
  const look = useCardLook()
  const previewTemplate = useAppStore((s) => s.previewTemplate)
  const keepPreview = useAppStore((s) => s.keepPreview)
  return (
    <div className="template-grid">
      {items.map((template) => {
        const active = template.id === onFrame
        return (
          <div key={template.id} className={active ? 'template-card active' : 'template-card'}>
            {/* A click shows it on the frame; a double click applies it straight away. */}
            <button
              type="button"
              className="template-card-body"
              aria-pressed={active}
              title={t('templatesPage.cardTitle', { desc: t(template.desc) })}
              onClick={(e) => {
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                settlePending()
                if (useAppStore.getState().templatePreview?.template.id !== template.id) restyle(() => previewTemplate(template), keepPreview)
              }}
              onDoubleClick={keepPreview}
            >
              <span className="template-card-face">
                <TemplateThumb template={template} look={look} ratio={ratio} />
                {active && <span className="template-ring" />}
              </span>
              <span className="template-card-name">{templateName(template)}</span>
            </button>
            <button
              type="button"
              className="template-card-more"
              aria-label={t('templatesPage.more', { name: templateName(template) })}
              aria-haspopup="menu"
              aria-expanded={menuOf === template.id}
              // The open menu closes on a press elsewhere; its own button toggles it instead.
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setMenuOf(menuOf === template.id ? null : template.id)}
            >
              <IconMore width={12} height={12} />
            </button>
            {menuOf === template.id && <CardMenu template={template} onClose={() => setMenuOf(null)} />}
          </div>
        )
      })}
    </div>
  )
}

// The desktop panel: one group at a time, in large cards.
export function GroupedTemplatesPage() {
  const { t } = useTranslation()
  const { current, pick } = useTemplates()
  const preview = useAppStore((s) => s.templatePreview)
  const onFrame = preview?.template ?? current
  const groupId = useId()
  const cardsRef = useRef<HTMLDivElement>(null)

  // Only once the buttons stand at the foot is there room to scroll the last card clear of them.
  const previewed = preview?.template.id
  useEffect(() => {
    if (previewed) cardsRef.current?.querySelector('.template-card.active .template-card-body')?.scrollIntoView({ block: 'nearest' })
  }, [previewed])

  const mine = MINE.map((key, i) => {
    const before = MINE.slice(0, i).flatMap(pick)
    return { key, items: pick(key).filter((x) => !before.includes(x)) }
  }).filter((shelf) => shelf.items.length)
  const groups: { key: Group; label: TKey }[] = [...(mine.length ? [{ key: 'mine' as const, label: 'templatesPage.groupMine' as const }] : []), ...(GROUPS as { key: TemplateGroup; label: TKey }[])]

  const [chosen, setChosen] = useState<Group>(() => (onFrame?.custom ? 'mine' : (onFrame?.group ?? 'basic')))
  const [from, setFrom] = useState(0)
  const [menuOf, setMenuOf] = useState<string | null>(null)
  const group = groups.some((g) => g.key === chosen) ? chosen : 'basic'
  const index = groups.findIndex((g) => g.key === group)
  const open = (next: number) => {
    setMenuOf(null)
    setFrom(Math.sign(next - index))
    setChosen(groups[next].key)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const next = { ArrowRight: (index + 1) % groups.length, ArrowLeft: (index - 1 + groups.length) % groups.length, Home: 0, End: groups.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    // The window's shortcuts would move what is selected on the post.
    e.stopPropagation()
    open(next)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <div className="templates-page is-grouped">
      <div className="template-groups" role="tablist" aria-label={t('templatesPage.groupLabel')} onKeyDown={handleKeyDown}>
        {groups.map(({ key, label }, i) => (
          <button key={key} type="button" role="tab" id={`${groupId}-${key}`} aria-selected={key === group} aria-controls={`${groupId}-cards`} tabIndex={key === group ? 0 : -1} className="template-group-tab" onClick={() => open(i)}>
            {t(label)}
          </button>
        ))}
      </div>

      <div key={group} ref={cardsRef} id={`${groupId}-cards`} role="tabpanel" aria-labelledby={`${groupId}-${group}`} className="template-shelves" style={{ '--from': from } as CSSProperties}>
        {group === 'mine' ? (
          mine.map(({ key, items }) => (
            <section key={key} className="template-shelf">
              <h3>{t(FILTERS.find((f) => f.key === key)!.label)}</h3>
              <CardGrid items={items} onFrame={onFrame?.id} ratio="1" menuOf={menuOf} setMenuOf={setMenuOf} />
            </section>
          ))
        ) : (
          <CardGrid items={pick(group)} onFrame={onFrame?.id} ratio="1" menuOf={menuOf} setMenuOf={setMenuOf} />
        )}
      </div>

      <div className="template-footer">
        <SaveTemplate onSaved={() => setChosen('mine')} />
      </div>

      {preview && <PreviewBar template={preview.template} />}
    </div>
  )
}

export default function TemplatesPage() {
  const { t } = useTranslation()
  const { templates, current, pick } = useTemplates()
  const preview = useAppStore((s) => s.templatePreview)
  const changed = useLookChanged(preview ? undefined : current)
  const [filter, setFilter] = useState<Filter>('all')
  const [menuOf, setMenuOf] = useState<string | null>(null)
  const shown = pick(filter)
  const filters = FILTERS.filter(({ key }) => key === 'recent' || key === 'favorite' || pick(key).length)

  return (
    <div className="templates-page">
      <div className="template-current">
        <span>
          {t('templatesPage.now')} <strong>{(current && templateName(current)) ?? t('templatesPage.customLook')}</strong>
        </span>
        {changed && <span className="template-changed">{t('templatesPage.changed')}</span>}
      </div>

      <div className="template-filters" role="radiogroup" aria-label={t('templatesPage.groupLabel')}>
        {filters.map(({ key, label }) => (
          <button key={key} type="button" role="radio" aria-checked={key === filter} className={key === filter ? 'template-filter active' : 'template-filter'} onClick={() => setFilter(key)}>
            {t(label)}
          </button>
        ))}
      </div>

      {shown.length ? <CardGrid items={shown} onFrame={preview?.template.id ?? current?.id} menuOf={menuOf} setMenuOf={setMenuOf} /> : <p className="hint">{filter === 'favorite' ? t('templatesPage.noFavorites') : t('templatesPage.noRecent')}</p>}

      {preview && <PreviewBar template={preview.template} />}

      <div className="template-footer">
        <span className="hint">{t('templatesPage.count', { shown: shown.length, count: templates.length })}</span>
        <SaveTemplate />
      </div>
    </div>
  )
}
