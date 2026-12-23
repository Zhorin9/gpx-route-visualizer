import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import useDismiss from '../hooks/useDismiss'
import { useAppStore } from '../store/useAppStore'
import { IconChevron, IconDownload, IconRedo, IconSave, IconSettings, IconUndo } from './icons'
import ChangeModeDialog from './ChangeModeDialog'
import ExportDialog from './ExportDialog'
import { exportedSlides } from '../utils/series'
import { MODE_LABELS } from '../utils/modeChange'
import type { TKey } from '../i18n'
import Button from './ui/Button'
import SettingsMenu from './SettingsMenu'
import SaveDialog from '../features/session/SaveDialog'
import { useProjectStatus } from '../features/session/projects'
import './TopBar.css'

function useProjectKind(): TKey | null {
  return useAppStore((s) => {
    if (s.mode !== 'map') return s.mode && MODE_LABELS[s.mode]
    const parts = s.routeSource?.parts ?? []
    const trip = parts.length ? parts.every((p) => p.plan) : s.subTabs.route === 'stops'
    return trip ? 'startScreen.tripKicker' : 'startScreen.activityKicker'
  })
}

function ProjectMenu({ name }: { name: string }) {
  const mode = useAppStore((s) => s.mode)
  const kind = useProjectKind()
  const [open, setOpen] = useState(false)
  const [changing, setChanging] = useState(false)
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  const closeDialog = useCallback(() => setChanging(false), [])
  useDismiss(open, ref, close)

  return (
    <div className="project-menu" ref={ref}>
      <button type="button" className="top-bar-name" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {name}
        <IconChevron width={14} height={14} />
      </button>
      {kind && <span className="tag tag-outline">{t(kind)}</span>}
      {open && (
        <div className="project-menu-list" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              setChanging(true)
            }}
          >
            {t('topBar.changeType')}
          </button>
        </div>
      )}
      {changing && mode && <ChangeModeDialog from={mode} onClose={closeDialog} />}
    </div>
  )
}

// Saving is explicit: the button marks changes not yet saved, Ctrl+S opens the same dialog.
function SaveButton() {
  const { t } = useTranslation()
  const { dirty } = useProjectStatus()
  const [saving, setSaving] = useState(false)
  const close = useCallback(() => setSaving(false), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        // Not over another dialog (export, change of type): it would open on top of it.
        if (!document.querySelector('dialog[open]')) setSaving(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const label = dirty ? `${t('session.saveButton')} · ${t('session.unsaved')}` : t('session.saveButton')
  return (
    <>
      <button type="button" className={dirty ? 'settings-toggle save-toggle dirty' : 'settings-toggle save-toggle'} title={`${label} (Ctrl+S)`} aria-label={label} onClick={() => setSaving(true)}>
        <IconSave />
      </button>
      {saving && <SaveDialog onClose={close} />}
    </>
  )
}

export default function TopBar() {
  const { t } = useTranslation()
  const name = useAppStore((s) => s.texts.find((n) => n.role === 'title')?.text || s.routeSource?.name || t('topBar.newProject'))
  const canUndo = useAppStore((s) => s.past.length > 0)
  const canRedo = useAppStore((s) => s.future.length > 0)
  const undo = useAppStore((s) => s.undo)
  const redo = useAppStore((s) => s.redo)
  // A series names how many slides go to the files.
  const seriesCount = useAppStore((s) => (s.carouselKind === 'slides' && s.slides.length > 1 ? exportedSlides(s.slides).length : 0))
  const downloadLabel = seriesCount ? t('topBar.exportSeries', { count: seriesCount }) : t('topBar.download')
  const [open, setOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const closeSettings = useCallback(() => setOpen(false), [])
  const closeExport = useCallback(() => setExporting(false), [])
  useDismiss(open, menuRef, closeSettings)

  return (
    <header className="top-bar">
      <span className="top-bar-brand" aria-hidden="true">
        Tripcard
      </span>
      <ProjectMenu name={name} />
      <div className="top-bar-actions">
        <Button size="icon" variant="ghost" title={`${t('topBar.undo')} (Ctrl+Z)`} aria-label={t('topBar.undo')} onClick={undo} disabled={!canUndo}>
          <IconUndo />
        </Button>
        <Button size="icon" variant="ghost" title={`${t('topBar.redo')} (Ctrl+Shift+Z)`} aria-label={t('topBar.redo')} onClick={redo} disabled={!canRedo}>
          <IconRedo />
        </Button>
        <SaveButton />
        <div className="settings" ref={menuRef}>
          <button type="button" className={open ? 'settings-toggle open' : 'settings-toggle'} aria-label={t('topBar.settings')} aria-expanded={open} onClick={() => setOpen(!open)}>
            <IconSettings />
          </button>
          {open && <SettingsMenu />}
        </div>
        {/* On a phone only the icon shows, so the project's name keeps its room. */}
        <Button variant="primary" className="top-bar-download" icon={<IconDownload />} aria-label={downloadLabel} title={downloadLabel} onClick={() => setExporting(true)}>
          <span className="top-bar-download-label">{downloadLabel}</span>
        </Button>
      </div>
      {exporting && <ExportDialog onClose={closeExport} />}
    </header>
  )
}
