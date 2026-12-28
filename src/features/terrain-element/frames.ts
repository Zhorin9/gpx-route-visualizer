import i18n from '../../i18n'
import type { FrameGuest, FrameRequest } from '../../core/export/frameSource'
import { useAppStore } from '../../store/useAppStore'
import type { AppState } from '../../store/types'
import { selectPhotoStops } from '../animation/filmClock'
import { rideTime } from '../animation/model/stops'
import { usePlayback } from '../animation/playback'
import { selectBoards } from './boards'
import { filmAt, filmKeyOn } from './film'
import { failureOf, pictures, type Live, type PictureWant } from './pictures'
import { setHead } from './playFilm'
import { selectModelRoute } from './route'
import { itemSubject, modelsOnFrame, sceneAt, selectSubject, type Subject } from './scenes'
import { dropFilePicture, lastViewKey, setFilePicture, useModelStates, wantOf } from './useModelPicture'

let run: object | null = null
// Said once for the whole file or film, not for each of its frames.
let without = false
const missing = new Set<string>()
// Stays open from frame to frame; no other picture can be drawn meanwhile.
let film: { live: Live; land: string } | null = null

function closeFilm() {
  film?.live.close()
  film = null
}

function subjectsOnFrame(s: AppState, slide: number): Subject[] {
  const scene = sceneAt(s, slide)
  return [...(scene ? [selectSubject(s, scene)!] : []), ...modelsOnFrame(s, slide).map(itemSubject)]
}

function stillOf(want: PictureWant) {
  if (!pictures.ready(want)) closeFilm()
  return pictures.draw(want)
}

const show = (key: string, picture: HTMLCanvasElement | null, wide = false) => {
  const { files, wide: old } = useModelStates.getState()
  if (files[key] === picture && !!old[key] === wide) return false
  setFilePicture(key, picture, wide)
  return true
}

async function filmFrame(s: AppState, key: string, still: HTMLCanvasElement, scale: number, proof: boolean): Promise<boolean> {
  const ride = rideTime(selectPhotoStops(s), usePlayback.getState().t)
  const moment = filmAt(s, key, ride.t, scale)
  let changed = show(lastViewKey(key), still)
  if (!moment?.shot) return show(key, still) || changed
  const { want, shot } = moment
  const land = `${want.route.key}|${want.area}|${want.ground}`
  if (film?.land !== land) closeFilm()
  film ??= { land, live: await pictures.live(want, () => {}) }
  const { live } = film
  if (proof) live.shoot(want, shot)
  else if (!(await live.shootSharp(want, shot, true))) throw Object.assign(new Error('terrain model: context-lost'), { reason: 'context-lost' })
  changed = show(key, live.canvas, !!shot.part) || changed
  if (ride.dt == null) return changed
  // A photo leaves from the head of the ride and comes back to it.
  return setHead(live.head()) || changed
}

async function pictureOf(s: AppState, subject: Subject, { slide, scale, proof }: FrameRequest): Promise<boolean> {
  const size = proof ? 1 : Math.max(1, scale)
  const still = await stillOf(wantOf(subject, selectModelRoute(s)!, size, selectBoards(s, subject)))
  const moves = s.animation.enabled && usePlayback.getState().previewing && filmKeyOn(s, slide) === subject.key
  return moves ? filmFrame(s, subject.key, still, size, proof) : show(subject.key, still)
}

export const modelFrames: FrameGuest = {
  prepare: async (request) => {
    if (request.run !== run) {
      run = request.run
      without = false
      missing.clear()
    }
    const s = useAppStore.getState()
    if (!selectModelRoute(s)) return false
    let changed = false
    for (const subject of subjectsOnFrame(s, request.slide)) {
      const { key } = subject
      if (missing.has(key)) continue
      try {
        changed = (await pictureOf(s, subject, request)) || changed
      } catch (err) {
        closeFilm()
        if (!request.proof && !without) {
          if (!window.confirm(i18n.t('terrainModel.saveWithout'))) throw new Error(i18n.t(`terrainModel.problems.${failureOf(err)}`), { cause: err })
          without = true
        }
        missing.add(key)
        changed = show(key, null) || changed
      }
    }
    return changed
  },
  release: () => {
    closeFilm()
    setHead(null)
    for (const id of Object.keys(useModelStates.getState().files)) dropFilePicture(id)
  },
}
