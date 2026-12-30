import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import TextField from '../../components/fields/TextField'
import type { TerrainSettings } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { pictures } from './pictures'
import { selectModelRoute } from './route'
import { useModelStates } from './useModelPicture'

const LONGEST = 60

// The large letters on the map under the land. Until they are changed, they are the places of the ride.
export default function PrintedTitleField({ sceneKey, settings: { title, area, look }, onChange }: { sceneKey: string; settings: TerrainSettings; onChange: (title: string) => void }) {
  const { t } = useTranslation()
  const route = useAppStore(selectModelRoute)
  const tries = useModelStates((s) => s.tries[sceneKey] ?? 0)
  const failed = useModelStates((s) => !!s.problems[sceneKey])
  const [found, setFound] = useState<{ route: string; text: string } | null>(null)
  const usual = found && found.route === route?.key ? found.text : null
  useEffect(() => {
    if (!route) return
    let over = false
    pictures.title(route, area, look).then(
      (text) => !over && setFound({ route: route.key, text }),
      // The slide itself says what went wrong.
      () => {},
    )
    return () => void (over = true)
  }, [route, area, look, tries])
  return (
    <>
      <TextField label={t('terrainModel.printedTitle')} value={title ?? usual ?? ''} placeholder={title === undefined && usual === null && !failed ? t('terrainModel.areaWait') : undefined} maxLength={LONGEST} onChange={onChange} />
      <p className="hint">{t('terrainModel.printedTitleHint')}</p>
    </>
  )
}
