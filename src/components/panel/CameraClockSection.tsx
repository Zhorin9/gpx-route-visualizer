import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Section from '../ui/Section'
import Button from '../ui/Button'
import { IconReset } from '../icons'
import { cameraLabel } from '../place/clockSync'
import { selectTrack } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import { cameraKey, formatClockOffset, hasTrackTimes } from '../../utils/photoClock'

const MINUTE = 60_000

function CameraRow({ camera, count }: { camera: string; count: number }) {
  const { t } = useTranslation()
  const id = useId()
  const offset = useAppStore((s) => s.cameraClocks[camera] ?? 0)
  const setCameraClock = useAppStore((s) => s.setCameraClock)
  const total = Math.round(offset / MINUTE)
  // At zero the sign has nothing to hold it: it is kept here until a time is typed.
  const [backAtZero, setBackAtZero] = useState(false)
  const back = total ? total < 0 : backAtZero
  const hours = Math.floor(Math.abs(total) / 60)
  const minutes = Math.abs(total) % 60
  const set = (b: boolean, h: number, m: number) => setCameraClock(camera, (b ? -1 : 1) * (Math.max(0, h) * 60 + Math.max(0, Math.min(59, m))) * MINUTE)
  const label = t('photosOnMap.clockOffset', { camera: cameraLabel(camera) })

  return (
    <div className="camera-clock" role="group" aria-labelledby={id}>
      <div className="camera-clock-head">
        <strong id={id}>{cameraLabel(camera)}</strong>
        <span className="camera-clock-meta">
          {t('photosOnMap.clockPhotos', { count })} · {formatClockOffset(offset)}
        </span>
      </div>
      <div className="camera-clock-fields">
        <Button size="sm" variant="secondary" pressed={back} aria-label={t('photosOnMap.clockEarlier')} title={t('photosOnMap.clockEarlier')}
          onClick={() => {
            setBackAtZero(!back)
            set(!back, hours, minutes)
          }}
        >
          {back ? '−' : '+'}
        </Button>
        <label>
          <input type="number" min={0} max={48} value={hours} aria-label={`${label}, ${t('photosOnMap.clockHours')}`} onChange={(e) => set(back, Number(e.target.value) || 0, minutes)} />
          {t('photosOnMap.clockHours')}
        </label>
        <label>
          <input type="number" min={0} max={59} value={minutes} aria-label={`${label}, ${t('photosOnMap.clockMinutes')}`} onChange={(e) => set(back, hours, Number(e.target.value) || 0)} />
          {t('photosOnMap.clockMinutes')}
        </label>
        <Button size="sm" variant="ghost" icon={<IconReset />} disabled={!total} onClick={() => setCameraClock(camera, 0)}>
          {t('photosOnMap.clockReset')}
        </Button>
      </div>
    </div>
  )
}

// One clock per camera of the project's photos that have a time; shown when there is a route to match them to.
export default function CameraClockSection() {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const points = useAppStore((s) => selectTrack(s)?.points ?? null)
  if (!points) return null
  const counts = new Map<string, number>()
  for (const p of photos) if (p.geo?.time !== undefined) counts.set(cameraKey(p.geo), (counts.get(cameraKey(p.geo)) ?? 0) + 1)
  if (!counts.size) return null
  const timed = hasTrackTimes(points)

  return (
    <Section collapseId="cameraClock" title={t('photosOnMap.clockSection')}>
      {timed ? (
        <>
          <p className="hint">{t('photosOnMap.clockHint')}</p>
          {[...counts].map(([camera, count]) => (
            <CameraRow key={camera} camera={camera} count={count} />
          ))}
          <p className="hint">{t('photosOnMap.clockHowTo')}</p>
        </>
      ) : (
        <p className="hint">{t('photosOnMap.noTrackTimes')}</p>
      )}
    </Section>
  )
}
