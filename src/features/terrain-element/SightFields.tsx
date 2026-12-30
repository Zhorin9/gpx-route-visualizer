import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { IconChevron, IconType } from '../../components/icons'
import Button from '../../components/ui/Button'
import Section from '../../components/ui/Section'
import type { SightChoice, TerrainSettings } from '../../core/model/terrainModel'
import { formatDistance } from '../../core/units'
import { useAppStore } from '../../store/useAppStore'
import { samePlace } from '../../utils/samePlace'
import type { FoundSight } from '../terrain-model'
import { stands } from '../terrain-model/data/standing'
import { pictures } from './pictures'
import { selectModelRoute } from './route'
import { decide, groupSights, type SightGroup } from './sightGroups'
import { useModelStates } from './useModelPicture'
import './sights.css'

const FEWEST = 6
const BESIDE_KM = 0.05

interface Found {
  route: string
  area: number
  choices: readonly SightChoice[]
  sights: FoundSight[]
}

// The last answer stays while a new one for the same land is worked out.
function useSights(sceneKey: string, area: number, look: TerrainSettings['look'], choices: readonly SightChoice[]) {
  const route = useAppStore(selectModelRoute)
  const tries = useModelStates((s) => s.tries[sceneKey] ?? 0)
  const [found, setFound] = useState<Found | null>(null)
  useEffect(() => {
    if (!route) return
    let over = false
    pictures.sights(route, area, look, choices).then(
      (sights) => !over && setFound({ route: route.key, area, choices, sights }),
      // The slide itself says what went wrong.
      () => {},
    )
    return () => void (over = true)
  }, [route, area, look, choices, tries])
  return found && found.route === route?.key && found.area === area ? found : null
}

function SightName({ text, usual, off, onChange }: { text: string; usual: string; off: boolean; onChange: (text: string | undefined) => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null) {
    return (
      <button type="button" className={off ? 'sight-name is-off' : 'sight-name'} title={t('terrainModel.sightRename')} onClick={() => setDraft(text)}>
        {text}
      </button>
    )
  }
  const keep = () => {
    const next = draft.trim()
    setDraft(null)
    if (next !== text) onChange(next && next !== usual ? next : undefined)
  }
  return (
    <div className="field">
      <input
        type="text"
        autoFocus
        aria-label={t('terrainModel.sightRename')}
        placeholder={usual}
        maxLength={60}
        value={draft}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={keep}
        onKeyDown={(e) => {
          if (e.key === 'Enter') keep()
          else if (e.key === 'Escape') {
            e.stopPropagation()
            setDraft(null)
          }
        }}
      />
    </div>
  )
}

interface Row {
  id: string
  sight: FoundSight
  choice?: SightChoice
  shown: boolean
  text: string
  noRoom: boolean
}

type Hold = (el: HTMLElement) => void

// What was clicked stays under the pointer while the lists above it grow or shrink.
function useHold(): Hold {
  const held = useRef<{ el: HTMLElement; top: number } | null>(null)
  useLayoutEffect(() => {
    if (!held.current) return
    const { el, top } = held.current
    held.current = null
    const moved = el.getBoundingClientRect().top - top
    if (!moved) return
    let box = el.parentElement
    while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
    box?.scrollBy({ top: moved, behavior: 'instant' })
  })
  return (el) => void (held.current = { el, top: el.getBoundingClientRect().top })
}

function useWhere(rows: readonly Row[]) {
  const { t } = useTranslation()
  const units = useAppStore((s) => s.statsContent.units)
  const away = rows.find(({ sight }) => sight.km >= BESIDE_KM)
  return (row: Row) => {
    const km = formatDistance(row.sight.km, units, 1)
    const where = row.sight.km < BESIDE_KM ? t('terrainModel.sightBeside') : row === away ? t('terrainModel.sightAway', { km }) : km
    return `${t(`terrainModel.sightKinds.${row.sight.kind}`)} · ${where}`
  }
}

function Group({ group, rows, hold, onShow }: { group: SightGroup; rows: readonly Row[]; hold: Hold; onShow: (row: Row, shown: boolean) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const name = group === 'views' && rows.some(({ sight }) => sight.kind === 'sailship') ? 'viewsShip' : group
  return (
    <div className="sight-group">
      <h3>
        <button type="button" className="section-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t(`terrainModel.sightGroups.${name}`)}
          <span className="section-summary" aria-hidden="true">
            {rows.length}
          </span>
          <span className="visually-hidden">, {t('terrainModel.sightsCount', { count: rows.length })}</span>
          <IconChevron className={open ? 'chevron' : 'chevron collapsed'} />
        </button>
      </h3>
      {open && <GroupList rows={rows} hold={hold} onShow={onShow} />}
    </div>
  )
}

function GroupList({ rows, hold, onShow }: { rows: readonly Row[]; hold: Hold; onShow: (row: Row, shown: boolean) => void }) {
  const { t } = useTranslation()
  const where = useWhere(rows)
  const [all, setAll] = useState(false)
  return (
    <>
      <ul className="sights">
        {(all ? rows : rows.slice(0, FEWEST)).map((row, i) => (
          <li key={row.id}>
            <label className="sight-pick">
              <input
                type="checkbox"
                // The rows that "show more" brings in stand where its button was.
                autoFocus={i === FEWEST}
                checked={row.shown}
                onChange={(e) => {
                  hold(e.target)
                  onShow(row, e.target.checked)
                }}
              />
              <span className="sight-text">
                {row.text}
                <small>{where(row)}</small>
                {row.noRoom && <small className="sight-problem">{t('terrainModel.sightNoRoom')}</small>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {rows.length > FEWEST && (
        <Button
          size="sm"
          variant="ghost"
          block
          aria-expanded={all}
          onClick={(e) => {
            if (all) hold(e.currentTarget)
            setAll(!all)
          }}
        >
          {all ? t('terrainModel.sightsLess') : t('terrainModel.sightsMore', { n: rows.length - FEWEST })}
        </Button>
      )}
    </>
  )
}

function Standing({ rows, children, onShow, onDecide }: { rows: readonly Row[]; children: ReactNode; onShow: (row: Row, shown: boolean) => void; onDecide: (row: Row, patch: Parameters<typeof decide>[2]) => void }) {
  const { t } = useTranslation()
  const where = useWhere(rows)
  const count = rows.filter((r) => r.shown).length
  return (
    <div className="sight-group">
      <h3>
        {t('terrainModel.sightsOn')}
        <span className="section-summary" aria-hidden="true">
          {count}
        </span>
        <span className="visually-hidden">, {t('terrainModel.sightsCount', { count })}</span>
      </h3>
      {!rows.length && <p className="hint">{t('terrainModel.sightsOnNone')}</p>}
      <ul className="sights">
        {rows.map((row) => {
          const { sight, choice, shown, text } = row
          const labelled = shown && (choice?.labelled ?? sight.labelled)
          return (
            <li key={row.id}>
              <input type="checkbox" checked={shown} aria-label={t('terrainModel.sightShow', { name: text })} onChange={(e) => onShow(row, e.target.checked)} />
              <div>
                <SightName text={text} usual={sight.text} off={!shown} onChange={(next) => onDecide(row, { text: next })} />
                <small>{where(row)}</small>
                {row.noRoom && (
                  <small className="sight-problem" role="status">
                    {t('terrainModel.sightNoRoom')}
                  </small>
                )}
              </div>
              <Button
                size="icon"
                variant={labelled ? 'secondary' : 'ghost'}
                pressed={labelled}
                aria-label={t('terrainModel.sightLabel', { name: text })}
                title={t('terrainModel.sightLabel', { name: text })}
                onClick={() => onDecide(row, { labelled: !labelled === sight.labelled ? undefined : !labelled, ...(!labelled && { shown: true }) })}
              >
                <IconType />
              </Button>
            </li>
          )
        })}
      </ul>
      {rows.length > 0 && children}
    </div>
  )
}

export default function SightFields({ sceneKey, settings: { area, look, sights: choices } }: { sceneKey: string; settings: TerrainSettings }) {
  const { t } = useTranslation()
  const choose = useAppStore((s) => s.chooseSight)
  const failed = useModelStates((s) => !!s.problems[sceneKey])
  const found = useSights(sceneKey, area, look, choices)
  const hold = useHold()
  // Unticked at the top: they stay there, so the next row doesn't slide under the pointer.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  if (!found && failed) return null
  const rows = (found?.sights ?? []).map((sight): Row => {
    const choice = choices.find((c) => samePlace(c, sight))
    const shown = stands(sight, choice)
    return { id: `${sight.name}|${sight.lat}|${sight.lon}`, sight, choice, shown, text: choice?.text ?? sight.text, noRoom: found!.choices === choices && shown && !sight.standing }
  })
  const onDecide = ({ sight, choice }: Row, patch: Parameters<typeof decide>[2]) => choose(sceneKey, sight, decide(sight, choice, patch))
  const show = (row: Row, shown: boolean, keep: boolean) => {
    const next = new Set(kept)
    if (keep) next.add(row.id)
    else next.delete(row.id)
    setKept(next)
    onDecide(row, { shown })
  }
  return (
    <Section title={t('terrainModel.sights')}>
      {!rows.length ? (
        <p className="hint" role="status">
          {t(found ? 'terrainModel.sightsNone' : 'terrainModel.sightsWait')}
        </p>
      ) : (
        <div>
          <Standing rows={rows.filter((r) => r.shown || kept.has(r.id))} onShow={(row, shown) => show(row, shown, true)} onDecide={onDecide}>
            <p className="hint">{t('terrainModel.sightsHint')}</p>
          </Standing>
          {groupSights(rows).map(({ group, rows }) => (
            <Group key={group} group={group} rows={rows} hold={hold} onShow={(row, shown) => show(row, shown, false)} />
          ))}
        </div>
      )}
    </Section>
  )
}
