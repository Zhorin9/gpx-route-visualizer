import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { AnimationTrackId } from '../../../core/animation/layers'
import { useAppStore } from '../../../store/useAppStore'
import { modelCameraPhases } from '../../camera/model/modelCamera'
import { selectModelCamera } from '../../camera/selectModelCamera'
import { formatNumber } from '../../../utils/format'
import { selectPhotoStops } from '../filmClock'
import { useAtRideMoment } from '../hooks'
import { filmTime, photoMoments } from '../model/stops'
import { selectRideDuration } from '../model/timeline'
import { usePlayback } from '../playback'
import { TRACK_LABELS, tracksFor, type TrackClip } from '../types'
import { formatTime } from '../ui/formatTime'
import './TimelineEditor.css'

const SNAP_S = 0.1
const MIN_CLIP_S = 0.1
const snap = (v: number) => Math.round(v / SNAP_S) * SNAP_S

type DragMode = 'move' | 'resize'

function TimelineTrack({ track, scale }: { track: AnimationTrackId; scale: number }) {
  const { t } = useTranslation()
  const clip = useAppStore((s) => s.animation.clips[track])
  const setClip = useAppStore((s) => s.setClip)
  const laneRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ mode: DragMode; x: number; clip: TrackClip; width: number } | null>(null)

  function begin(e: PointerEvent, mode: DragMode) {
    e.preventDefault()
    e.stopPropagation()
    const width = laneRef.current?.getBoundingClientRect().width ?? 1
    drag.current = { mode, x: e.clientX, clip, width }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  function move(e: PointerEvent) {
    const d = drag.current
    if (!d) return
    // The scale stays as it was when the drag began, so the bar doesn't run away from the pointer.
    const dt = ((e.clientX - d.x) / d.width) * scale
    if (d.mode === 'move') setClip(track, { ...d.clip, start: snap(Math.max(0, d.clip.start + dt)) })
    else setClip(track, { ...d.clip, duration: snap(Math.max(MIN_CLIP_S, d.clip.duration + dt)) })
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' ? SNAP_S : e.key === 'ArrowLeft' ? -SNAP_S : 0
    if (!step) return
    e.preventDefault()
    if (e.shiftKey) setClip(track, { ...clip, duration: snap(Math.max(MIN_CLIP_S, clip.duration + step)) })
    else setClip(track, { ...clip, start: snap(Math.max(0, clip.start + step)) })
  }

  const label = t(TRACK_LABELS[track])
  return (
    <div className="timeline-track">
      <span className="timeline-label">{label}</span>
      <div className="timeline-lane" ref={laneRef}>
        <div
          className={`timeline-clip timeline-clip-${track}`}
          style={{ left: `${(clip.start / scale) * 100}%`, width: `${(clip.duration / scale) * 100}%` }}
          role="slider"
          tabIndex={0}
          aria-label={t('animation.timeline.clipLabel', { label, start: clip.start.toFixed(1), duration: clip.duration.toFixed(1) })}
          aria-valuemin={0}
          aria-valuemax={scale}
          aria-valuenow={clip.start}
          aria-valuetext={t('animation.timeline.clipValue', { start: formatNumber(clip.start, 1), duration: formatNumber(clip.duration, 1) })}
          title={t('animation.timeline.clipHint')}
          onPointerDown={(e) => begin(e, 'move')}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onKeyDown={onKeyDown}
        >
          <span className="timeline-clip-text">{formatNumber(clip.duration, 1)} s</span>
          <span className="timeline-handle" onPointerDown={(e) => begin(e, 'resize')} onPointerMove={move} onPointerUp={() => (drag.current = null)} />
        </div>
      </div>
    </div>
  )
}

// Follows the route's bar and the camera's own sliders, so it isn't dragged.
function CameraTrack({ scale }: { scale: number }) {
  const { t } = useTranslation()
  const camera = useAppStore(selectModelCamera)
  const phases = camera ? modelCameraPhases(camera).filter((p) => p.end > p.start) : []
  if (!phases.length) return null
  return (
    <div className="timeline-track">
      <span className="timeline-label">{t('camera.section')}</span>
      <div className="timeline-lane">
        {phases.map(({ id, start, end }) => (
          <div key={id} className="timeline-phase" style={{ left: `${(start / scale) * 100}%`, width: `calc(${((end - start) / scale) * 100}% - 1px)` }} title={t('camera.phase', { name: t(`camera.phases.${id}`), start: formatNumber(start, 1), end: formatNumber(end, 1) })}>
            {t(`camera.phases.${id}`)}
          </div>
        ))}
      </div>
    </div>
  )
}

function Playhead({ scale }: { scale: number }) {
  const t = useAtRideMoment<number | null>(true, (m) => m.t, null)
  if (t == null) return null
  return <span className="timeline-playhead" style={{ left: `calc(var(--timeline-label) + (100% - var(--timeline-label)) * ${Math.min(t, scale) / scale})` }} />
}

// The bars run on riding time, where a stop takes none: it is a pin over the route's bar.
function StopPins({ scale }: { scale: number }) {
  const { t } = useTranslation()
  const stops = useAppStore(selectPhotoStops)
  const waypoints = useAppStore((s) => s.waypoints)
  const seek = usePlayback((s) => s.seek)
  const pause = usePlayback((s) => s.pause)
  if (!stops.length) return null
  const moments = photoMoments(stops)
  return (
    <div className="timeline-pins">
      {stops.map((stop, i) => {
        const name = waypoints.find((w) => w.id === stop.waypointId)?.text.trim() || t('photoStops.unnamed')
        const label = t('photoStops.pin', { name, seconds: formatNumber(stop.seconds, 1) })
        return (
          <button
            key={stop.waypointId}
            type="button"
            className="timeline-pin"
            style={{ left: `${(stop.at / scale) * 100}%` }}
            title={label}
            aria-label={label}
            onClick={() => {
              pause()
              seek(moments[i])
            }}
          />
        )
      })}
    </div>
  )
}

export default function TimelineEditor() {
  const { t: tr } = useTranslation()
  const seek = usePlayback((s) => s.seek)
  const pause = usePlayback((s) => s.pause)
  const total = useAppStore(selectRideDuration)
  const stops = useAppStore(selectPhotoStops)
  const tracks = tracksFor(useAppStore((s) => s.mode))
  // A little room after the end, so the last bar can still be stretched.
  const scale = Math.max(4, Math.ceil(total + 1))
  const ticks = Array.from({ length: Math.floor(scale / (scale > 20 ? 5 : scale > 8 ? 2 : 1)) + 1 }, (_, i) => i * (scale > 20 ? 5 : scale > 8 ? 2 : 1))

  function seekFromRuler(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    pause()
    seek(filmTime(stops, ((e.clientX - r.left) / r.width) * scale))
  }

  return (
    <div className="timeline">
      <div className="timeline-track">
        <span className="timeline-label" />
        <div className="timeline-ruler" onPointerDown={seekFromRuler} title={tr('animation.timeline.rulerHint')}>
          {ticks.map((s) => (
            <span key={s} className="timeline-tick" style={{ left: `${(s / scale) * 100}%` }}>
              {s}s
            </span>
          ))}
          <span className="timeline-end" style={{ left: `${(total / scale) * 100}%` }} title={tr('animation.timeline.end', { time: formatTime(total) })} />
        </div>
      </div>
      <StopPins scale={scale} />
      <CameraTrack scale={scale} />
      {tracks.map((track) => (
        <TimelineTrack key={track} track={track} scale={scale} />
      ))}
      <Playhead scale={scale} />
    </div>
  )
}
