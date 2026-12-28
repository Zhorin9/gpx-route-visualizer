import { create } from 'zustand'
import { selectPhotoStops } from '../animation/filmClock'
import { rideTime } from '../animation/model/stops'
import { holdPlaybackWhile, usePlayback } from '../animation/playback'
import { useAppStore } from '../../store/useAppStore'
import { announceDrawn, stopAdjusting, whileItGetsBetter } from './adjust'
import { filmAt, filmKeyOn } from './film'
import { failureOf, pictures, type Live } from './pictures'
import { setProblem } from './useModelPicture'

// How long the film stands still before its frame is drawn with soft shadows.
const REST_MS = 200
// Frames slower than this over a while make the moving picture smaller.
const SLOW_MS = 42
const WATCHED = 14
const LEAST_SCALE = 0.4

interface Film {
  key: string | null
  // Null while the model is being built, or when it can't be.
  live: Live | null
  waiting: boolean
  // The picture on the canvas is as large as the slide, not as the model.
  wide: boolean
  // The film has come to its last view: the picture itself is seen.
  done: boolean
  // The head of the ride in parts of the slide, for a photo shown at a stop.
  head: { x: number; y: number } | null
}

const CLOSED: Film = { key: null, live: null, waiting: false, wide: false, done: false, head: null }
export const useFilm = create<Film>(() => CLOSED)

// True when it has moved.
export const setHead = (head: Film['head']): boolean => {
  const old = useFilm.getState().head
  if (old?.x === head?.x && old?.y === head?.y) return false
  useFilm.setState({ head })
  return true
}

let frame = 0
let resting: ReturnType<typeof setTimeout> | undefined
let scale = 1
let land = ''
// The first frames after a start are always slow, so the first count is thrown away.
const FRESH = { from: 0, count: 0, warm: false }
let slow = FRESH

function momentNow(k: number) {
  const s = useAppStore.getState()
  const { key } = useFilm.getState()
  return key ? filmAt(s, key, rideTime(selectPhotoStops(s), usePlayback.getState().t).t, k) : null
}

// A slower computer gets a smaller picture while the film runs, and the full one when it stops.
function pace(now: number) {
  if (!usePlayback.getState().playing) return (slow = FRESH)
  if (!slow.from) return (slow = { ...slow, from: now })
  slow = { ...slow, count: slow.count + 1 }
  if (slow.count < WATCHED) return
  if (slow.warm && (now - slow.from) / WATCHED > SLOW_MS) scale = Math.max(LEAST_SCALE, scale * 0.75)
  slow = { from: now, count: 0, warm: true }
}

function paint() {
  clearTimeout(resting)
  frame ||= requestAnimationFrame((now) => {
    frame = 0
    const { live, wide, done } = useFilm.getState()
    if (!live) return
    pace(now)
    const { playing } = usePlayback.getState()
    const moment = momentNow(playing ? scale : 1)
    if (!moment) return
    const { want, shot } = moment
    if (!shot) {
      if (!done) useFilm.setState({ done: true })
      return
    }
    try {
      live.shoot(want, shot)
    } catch (err) {
      return fail(err)
    }
    if (done || wide !== !!shot.part) useFilm.setState({ done: false, wide: !!shot.part })
    if (selectPhotoStops(useAppStore.getState()).length) setHead(live.head())
    announceDrawn()
    if (!playing) resting = setTimeout(rest, REST_MS)
  })
}

async function rest() {
  const { live } = useFilm.getState()
  const moment = momentNow(1)
  if (!live || !moment?.shot) return
  try {
    await whileItGetsBetter(() => live.shootSharp(moment.want, moment.shot!))
  } catch (err) {
    if (useFilm.getState().live === live) fail(err)
  }
}

function fail(err: unknown) {
  const { key, live } = useFilm.getState()
  stopMoving()
  live?.close()
  useFilm.setState({ ...CLOSED, key })
  if (key) setProblem(key, failureOf(err))
}

function stopMoving() {
  clearTimeout(resting)
  cancelAnimationFrame(frame)
  frame = 0
}

function close() {
  const { live, key } = useFilm.getState()
  if (!key) return
  stopMoving()
  useFilm.setState(CLOSED)
  live?.close()
}

function open(key: string) {
  stopAdjusting()
  useFilm.setState({ ...CLOSED, key, waiting: true })
  const moment = momentNow(1)
  if (!moment) return useFilm.setState({ waiting: false })
  const opened = land
  const mine = () => useFilm.getState().key === key && land === opened
  pictures.live(moment.want, () => mine() && fail(Object.assign(new Error('terrain model: context-lost'), { reason: 'context-lost' }))).then(
    (live) => {
      if (!mine() || useFilm.getState().live) return live.close()
      // Something is on its canvas before it takes the picture's place.
      const first = momentNow(1)
      try {
        if (first?.shot) live.shoot(first.want, first.shot)
      } catch (err) {
        live.close()
        return fail(err)
      }
      useFilm.setState({ live, waiting: false, wide: !!first?.shot?.part, done: !first?.shot })
      paint()
    },
    (err) => mine() && fail(err),
  )
}

function follow() {
  const s = useAppStore.getState()
  const { previewing } = usePlayback.getState()
  const key = previewing && !s.exporting && s.animation.enabled ? filmKeyOn(s, Math.min(s.activeSlide, s.slides.length - 1)) : null
  const want = key && filmAt(s, key, Infinity, 1)?.want
  const now = want ? `${want.route.key}|${want.area}` : ''
  if (key !== useFilm.getState().key || now !== land) {
    close()
    land = now
    if (key) open(key)
  } else if (key) paint()
}

export function playFilms() {
  holdPlaybackWhile(() => useFilm.getState().waiting)
  usePlayback.subscribe(follow)
  useAppStore.subscribe(() => usePlayback.getState().previewing && follow())
}
