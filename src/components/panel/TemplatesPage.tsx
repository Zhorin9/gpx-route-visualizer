import { useRef, useState } from 'react'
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

function SaveTemplate() {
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
        <span className="hint">{t('templatesPage.previewHint')}</span>
      </div>
      {/* Photos keep their own colours unless asked: the style's film look is opt-in. */}
      {grade && <CheckboxField label={t('templatesPage.applyToPhotos', { grade: t(grade).toLowerCase() })} checked={parts.photo} onChange={(photo) => setParts({ ...parts, photo })} />}
      <div className="button-row">
        <Button variant="primary" size="sm" disabled={!anyPart} onClick={keepPreview}>
          {t('templatesPage.apply')}
        </Button>
        <Button size="sm" onClick={endPreview}>
          {t('templatesPage.revert')}
        </Button>
        <Button size="sm" variant="ghost" className="template-only" pressed={choosing} onClick={() => setChoosing(!choosing)}>
          {t('templatesPage.chooseParts')}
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

const GROUPS = FILTERS.filter(({ key }) => key !== 'recent' && key !== 'favorite' && key !== 'all')

// `grouped`: the desktop panel, where the head already names the style; all styles then stand in their groups.
export default function TemplatesPage({ grouped = false }: { grouped?: boolean }) {
  const { t } = useTranslation()
  const customTemplates = usePreferences((p) => p.customTemplates)
  const recent = usePreferences((p) => p.recentTemplates)
  const favorite = usePreferences((p) => p.favoriteTemplates)
  const preview = useAppStore((s) => s.templatePreview)
  const previewTemplate = useAppStore((s) => s.previewTemplate)
  const keepPreview = useAppStore((s) => s.keepPreview)
  const templates = [...BUILT_IN_TEMPLATES, ...customTemplates]
  const current = useAppStore((s) => templates.find((x) => x.id === s.templateId))
  const changed = useLookChanged(preview ? undefined : current)
  const [filter, setFilter] = useState<Filter>('all')
  const [menuOf, setMenuOf] = useState<string | null>(null)

  const shown = filtered(templates, filter, recent, favorite)
  const filters = FILTERS.filter(({ key }) => key === 'recent' || key === 'favorite' || filtered(templates, key, recent, favorite).length)
  const onFrame = preview?.template.id ?? current?.id
  const groups = grouped && filter === 'all' ? GROUPS.map((g) => ({ ...g, items: filtered(templates, g.key, recent, favorite) })).filter((g) => g.items.length) : null

  const card = (template: StyleTemplate) => (
            <div key={template.id} className={template.id === onFrame ? 'template-card active' : 'template-card'}>
              {/* A click shows it on the frame; a double click applies it straight away. */}
              <button
                type="button"
                className="template-card-body"
                aria-pressed={template.id === onFrame}
                title={t('templatesPage.cardTitle', { desc: t(template.desc) })}
                onClick={() => previewTemplate(template)}
                onDoubleClick={keepPreview}
              >
                <TemplateThumb template={template} ratio={grouped ? '3 / 4' : undefined} />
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

  return (
    <div className={grouped ? 'templates-page is-grouped' : 'templates-page'}>
      {!grouped && (
      <div className="template-current">
        <span>
          {t('templatesPage.now')} <strong>{(current && templateName(current)) ?? t('templatesPage.customLook')}</strong>
        </span>
        {changed && <span className="template-changed">{t('templatesPage.changed')}</span>}
      </div>
      )}

      <div className="template-filters" role="radiogroup" aria-label={t('templatesPage.groupLabel')}>
        {filters.map(({ key, label }) => (
          <button key={key} type="button" role="radio" aria-checked={key === filter} className={key === filter ? 'template-filter active' : 'template-filter'} onClick={() => setFilter(key)}>
            {t(label)}
          </button>
        ))}
      </div>

      {groups ? (
        groups.map((g) => (
          <section key={g.key} className="template-group" aria-label={t(g.label)}>
            <h3 className="template-group-name">{t(g.label)}</h3>
            <div className="template-grid">{g.items.map(card)}</div>
          </section>
        ))
      ) : shown.length ? (
        <div className="template-grid">
          {shown.map(card)}
        </div>
      ) : (
        <p className="hint">{filter === 'favorite' ? t('templatesPage.noFavorites') : t('templatesPage.noRecent')}</p>
      )}

      {preview && <PreviewBar template={preview.template} />}

      <div className="template-footer">
        <span className="hint">{t('templatesPage.count', { shown: shown.length, count: templates.length })}</span>
        <SaveTemplate />
      </div>
    </div>
  )
}
