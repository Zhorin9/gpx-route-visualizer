import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import TextField from '../../components/fields/TextField'
import type { TerrainSettings } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { pictures } from './pictures'
import { selectModelRoute } from './route'

// The large letters on the map under the land. Until they are changed, they are the places of the ride.
export default function PrintedTitleField({ settings: { title, area, look }, onChange }: { settings: TerrainSettings; onChange: (title: string) => void }) {
  const { t } = useTranslation()
  const route = useAppStore(selectModelRoute)
  const [usual, setUsual] = useState('')
  useEffect(() => {
    if (!route) return
    let over = false
    pictures.title(route, area, look).then(
      (text) => !over && setUsual(text),
      // The slide itself says what went wrong.
      () => {},
    )
    return () => void (over = true)
  }, [route, area, look])
  return (
    <>
      <TextField label={t('terrainModel.printedTitle')} value={title ?? usual} onChange={onChange} />
      <p className="hint">{t('terrainModel.printedTitleHint')}</p>
    </>
  )
}
