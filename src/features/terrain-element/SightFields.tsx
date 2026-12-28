import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconType } from '../../components/icons'
import Button from '../../components/ui/Button'
import Section from '../../components/ui/Section'
import type { SightChoice, TerrainSettings } from '../../core/model/terrainModel'
import { formatDistance } from '../../core/units'
import { useAppStore } from '../../store/useAppStore'
import { samePlace } from '../../utils/samePlace'
import type { FoundSight } from '../terrain-model'
import { pictures } from './pictures'
import { selectModelRoute } from './route'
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
function useSights(sceneKey: string, area: number, choices: readonly SightChoice[]) {
  const route = useAppStore(selectModelRoute)
  const tries = useModelStates((s) => s.tries[sceneKey] ?? 0)
  const [found, setFound] = useState<Found | null>(null)
  useEffect(() => {
    if (!route) return
    let over = false
    pictures.sights(route, area, choices).then(
      (sights) => !over && setFound({ route: route.key, area, choices, sights }),
      // The slide itself says what went wrong.
      () => {},
    )
    return () => void (over = true)
  }, [route, area, choices, tries])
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

export default function SightFields({ sceneKey, settings: { area, sights: choices } }: { sceneKey: string; settings: TerrainSettings }) {
  const { t } = useTranslation()
  const units = useAppStore((s) => s.statsContent.units)
  const choose = useAppStore((s) => s.chooseSight)
  const failed = useModelStates((s) => !!s.problems[sceneKey])
  const found = useSights(sceneKey, area, choices)
  const [all, setAll] = useState(false)
  if (!found && failed) return null
  const rows = (found?.sights ?? []).map((sight) => {
    const choice = choices.find((c) => samePlace(c, sight))
    const shown = choice?.shown ?? sight.usual
    return { sight, shown, labelled: choice?.labelled ?? sight.labelled, text: choice?.text ?? sight.text, noRoom: found!.choices === choices && shown && !sight.standing }
  })
  const first = rows.filter(({ sight, shown }, i) => i < FEWEST || shown || sight.usual)
  const seen = all ? rows : first
  const away = rows.find(({ sight }) => sight.km >= BESIDE_KM)
  return (
    <Section title={t('terrainModel.sights')}>
      {!rows.length ? (
        <p className="hint" role="status">
          {t(found ? 'terrainModel.sightsNone' : 'terrainModel.sightsWait')}
        </p>
      ) : (
        <>
          <ul className="sights">
            {seen.map((row) => {
              const { sight, shown, labelled, text, noRoom } = row
              const km = formatDistance(sight.km, units, 1)
              const where = sight.km < BESIDE_KM ? t('terrainModel.sightBeside') : row === away ? t('terrainModel.sightAway', { km }) : km
              return (
                <li key={`${sight.name}|${sight.lat}|${sight.lon}`}>
                  <input type="checkbox" checked={shown} aria-label={t('terrainModel.sightShow', { name: text })} onChange={(e) => choose(sceneKey, sight, { shown: e.target.checked === sight.usual ? undefined : e.target.checked })} />
                  <div>
                    <SightName text={text} usual={sight.text} off={!shown} onChange={(next) => choose(sceneKey, sight, { text: next })} />
                    <small>
                      {t(`terrainModel.sightKinds.${sight.kind}`)} · {where}
                    </small>
                    {noRoom && (
                      <small className="sight-problem" role="status">
                        {t('terrainModel.sightNoRoom')}
                      </small>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant={shown && labelled ? 'secondary' : 'ghost'}
                    pressed={shown && labelled}
                    aria-label={t('terrainModel.sightLabel', { name: text })}
                    title={t('terrainModel.sightLabel', { name: text })}
                    onClick={() => {
                      const on = !(shown && labelled)
                      choose(sceneKey, sight, { labelled: on === sight.labelled ? undefined : on, ...(on && !shown && { shown: sight.usual ? undefined : true }) })
                    }}
                  >
                    <IconType />
                  </Button>
                </li>
              )
            })}
          </ul>
          {rows.length > first.length && (
            <Button size="sm" variant="ghost" block aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? t('terrainModel.sightsLess') : t('terrainModel.sightsMore', { n: rows.length - first.length })}
            </Button>
          )}
          <p className="hint">{t('terrainModel.sightsHint')}</p>
        </>
      )}
    </Section>
  )
}
