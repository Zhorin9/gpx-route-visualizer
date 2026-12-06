import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import useDismiss from '../hooks/useDismiss'
import { useAppStore } from '../store/useAppStore'
import { IconChevron, IconRedo, IconSettings, IconUndo } from './icons'
import ChangeModeDialog from './ChangeModeDialog'
import ExportDialog from './ExportDialog'
import { exportedSlides } from '../utils/series'
import { MODE_LABELS } from '../utils/modeChange'
import type { TKey } from '../i18n'
import Button from './ui/Button'
import SettingsMenu from './SettingsMenu'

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

export default function TopBar() {
  const { t } = useTranslation()
  const name = useAppStore((s) => s.texts.find((n) => n.role === 'title')?.text || s.routeSource?.name || t('topBar.newProject'))
  const canUndo = useAppStore((s) => s.past.length > 0)
  const canRedo = useAppStore((s) => s.future.length > 0)
  const undo = useAppStore((s) => s.undo)
  const redo = useAppStore((s) => s.redo)
  // A series names how many slides go to the files.
  const seriesCount = useAppStore((s) => (s.carouselKind === 'slides' && s.slides.length > 1 ? exportedSlides(s.slides).length : 0))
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
        <div className="settings" ref={menuRef}>
          <button type="button" className={open ? 'settings-toggle open' : 'settings-toggle'} aria-label={t('topBar.settings')} aria-expanded={open} onClick={() => setOpen(!open)}>
            <IconSettings />
          </button>
          {open && <SettingsMenu />}
        </div>
        <Button variant="primary" onClick={() => setExporting(true)}>
          {seriesCount ? t('topBar.exportSeries', { count: seriesCount }) : t('topBar.download')}
        </Button>
      </div>
      {exporting && <ExportDialog onClose={closeExport} />}
    </header>
  )
}
