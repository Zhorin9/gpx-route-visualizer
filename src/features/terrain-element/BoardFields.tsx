import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import SliderField from '../../components/fields/SliderField'
import { IconMapPin } from '../../components/icons'
import PinPhotosButton from '../../components/place/PinPhotosButton'
import Button from '../../components/ui/Button'
import Section from '../../components/ui/Section'
import Segmented from '../../components/ui/Segmented'
import type { TerrainSettings } from '../../core/model/terrainModel'
import { selectTrack } from '../../store/derived'
import { useTrackCumKm } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { planTowns } from './boards'
import { failureOf, pictures } from './pictures'
import { selectModelRoute } from './route'

const SHOWN = ['none', 'names', 'photos', 'both'] as const

function TownsButton({ area, look }: Pick<TerrainSettings, 'area' | 'look'>) {
  const { t } = useTranslation()
  const cum = useTrackCumKm()
  const [busy, setBusy] = useState(false)
  async function add() {
    const before = selectModelRoute(useAppStore.getState())
    if (!before) return
    setBusy(true)
    try {
      const towns = await pictures.towns(before, area, look)
      const s = useAppStore.getState()
      const points = selectTrack(s)?.points
      if (selectModelRoute(s)?.key !== before.key || !points) return
      const { named, added } = planTowns(towns, s.waypoints, points, s.range, cum?.[cum.length - 1] ?? 0)
      const count = named.size + added.length
      if (count) s.addTownPlaces(named, added)
      s.showToast(t(count ? 'terrainModel.townsAdded' : 'terrainModel.townsNone', { count }), count ? 'undo' : undefined)
    } catch (err) {
      useAppStore.getState().showToast(t(`terrainModel.problems.${failureOf(err)}`), undefined, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" block icon={<IconMapPin />} disabled={busy} onClick={() => void add()}>
      {t(busy ? 'terrainModel.townsWait' : 'terrainModel.towns')}
    </Button>
  )
}

// What stands on the posts along the ride: the project's own places, edited where they always are.
export default function BoardFields({ settings, onChange }: { settings: TerrainSettings; onChange: (patch: Partial<TerrainSettings>) => void }) {
  const { t } = useTranslation()
  const count = useAppStore((s) => s.waypoints.length)
  const openPlaces = () => {
    const s = useAppStore.getState()
    const first = [...s.waypoints].sort((a, b) => a.trackPos - b.trackPos)[0]
    if (first) s.select({ kind: 'waypoint', id: first.id })
  }
  return (
    <Section title={t('terrainModel.boards')}>
      <Segmented label={t('terrainModel.boards')} value={settings.boards} options={SHOWN.map((value) => ({ value, label: t(`terrainModel.boardKinds.${value}`) }))} onChange={(boards) => onChange({ boards })} />
      {settings.boards !== 'none' && (
        <>
          {count > 0 && (
            <SliderField
              label={t('terrainModel.boardSize')}
              unit="%"
              step={5}
              min={50}
              max={200}
              value={Math.round(settings.boardSize * 100)}
              defaultValue={100}
              snapPoints={[100]}
              onChange={(value) => onChange({ boardSize: value / 100 })}
            />
          )}
          <p className="hint">{t(count ? 'terrainModel.boardsHint' : 'terrainModel.boardsEmpty')}</p>
          <TownsButton area={settings.area} look={settings.look} />
          <PinPhotosButton />
          {count > 0 && (
            <Button size="sm" variant="ghost" block onClick={openPlaces}>
              {t('terrainModel.editPlaces')}
            </Button>
          )}
        </>
      )}
    </Section>
  )
}
