import type { ComponentType, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../store/useAppStore'
import { panelSections } from './registry'
import type { TabKey } from '../../types'
import type { KeyFamily } from '../canvas/registry'
import type { TKey } from '../../i18n'

export interface OwnPage {
  id: string
  label: TKey
  Component: ComponentType
  // With an icon the pill carries it on a tint of its family's colour, like the keys in Teksty.
  icon?: ReactNode
  family?: KeyFamily
}

export type PageLooks = Partial<Record<TKey, { icon: ReactNode; family: KeyFamily }>>

// The open page is remembered per tab, so leaving and coming back keeps it.
// `moved`: old page ids folded into another page.
// `looks`: symbols for the pages that come without one (the registered sections), by label.
export default function SubTabs({ tab, own, moved, looks }: { tab: TabKey; own: OwnPage[]; moved?: Record<string, string>; looks?: PageLooks }) {
  const { t } = useTranslation()
  const mode = useAppStore((s) => s.mode)
  const sections = panelSections(tab, mode).filter((s) => !s.insidePage)
  const hidden = useAppStore((s) => sections.filter((p) => p.shownWhen?.(s) === false).map((p) => p.id).join())
  const groups = [own, sections.filter((p) => !hidden.split(',').includes(p.id))]
  const pages = groups.flat()
  const rows = pages.length > 4 && groups.every((group) => group.length > 0) ? groups : [pages]
  const chosen = useAppStore((s) => s.subTabs[tab])
  const setSubTab = useAppStore((s) => s.setSubTab)
  const wanted = chosen && (moved?.[chosen] ?? chosen)
  const active = pages.find((p) => p.id === wanted) ?? pages[0]
  if (!active) return null

  return (
    <>
      {pages.length > 1 && (
        <div className="subtabs" role="tablist" aria-label={t('subTabs.label')}>
          {rows.map((row) => (
            <div key={row[0].id} className="subtabs-row" role="presentation">
              {row.map((page) => {
                const look: { icon?: ReactNode; family?: KeyFamily } | undefined = 'icon' in page && page.icon ? page : looks?.[page.label]
                return (
                  <button
                    key={page.id}
                    type="button"
                    role="tab"
                    aria-selected={page.id === active.id}
                    data-family={look?.family}
                    className={page.id === active.id ? 'subtab active' : 'subtab'}
                    onClick={() => setSubTab(tab, page.id)}
                  >
                    {look?.icon && <span className="subtab-icon">{look.icon}</span>}
                    {t(page.label)}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}
      <div className="subtab-page" role="tabpanel" aria-label={t(active.label)}>
        <active.Component />
      </div>
    </>
  )
}
