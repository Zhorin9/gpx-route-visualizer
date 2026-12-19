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

// The open page is remembered per tab, so leaving and coming back keeps it.
// `first`: the page that leads and opens by default. `moved`: old page ids folded into another page.
export default function SubTabs({ tab, own, first, moved }: { tab: TabKey; own: OwnPage[]; first?: string; moved?: Record<string, string> }) {
  const { t } = useTranslation()
  const mode = useAppStore((s) => s.mode)
  const leads = (page: OwnPage) => Number(page.id === first)
  const groups = [own, panelSections(tab, mode).filter((s) => !s.insidePage)]
    .map((group) => [...group].sort((a, b) => leads(b) - leads(a)))
    .sort((a, b) => Math.max(0, ...b.map(leads)) - Math.max(0, ...a.map(leads)))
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
              {row.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  role="tab"
                  aria-selected={page.id === active.id}
                  data-family={'family' in page ? page.family : undefined}
                  className={page.id === active.id ? 'subtab active' : 'subtab'}
                  onClick={() => setSubTab(tab, page.id)}
                >
                  {'icon' in page && page.icon && <span className="subtab-icon">{page.icon}</span>}
                  {t(page.label)}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      <div role="tabpanel" aria-label={t(active.label)}>
        <active.Component />
      </div>
    </>
  )
}
