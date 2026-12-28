import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SliderField from '../../components/fields/SliderField'

const REST_MS = 400

// Each new area is fetched from the map, so it waits for the hand to rest.
export default function AreaField({ area, waiting, onChange }: { area: number; waiting: boolean; onChange: (area: number) => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<number | null>(null)
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; send: () => void } | null>(null)
  const drop = () => {
    clearTimeout(pending.current?.timer)
    pending.current = null
  }
  useEffect(
    () => () => {
      const last = pending.current
      drop()
      last?.send()
    },
    [],
  )
  function change(percent: number) {
    drop()
    setDraft(percent)
    const send = () => onChange(percent / 100)
    const timer = setTimeout(() => {
      pending.current = null
      setDraft(null)
      send()
    }, REST_MS)
    pending.current = { timer, send }
  }
  return (
    <>
      <SliderField label={t('terrainModel.area')} unit="%" min={85} max={300} step={5} value={draft ?? Math.round(area * 100)} defaultValue={100} snapPoints={[100]} onChange={change} />
      <p className="hint" role="status">
        {t(waiting ? 'terrainModel.areaWait' : 'terrainModel.areaHint')}
      </p>
    </>
  )
}
