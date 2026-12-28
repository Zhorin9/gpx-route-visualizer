import i18n from '../../i18n'
import type { FrameGuest } from '../../core/export/frameSource'
import { useAppStore } from '../../store/useAppStore'
import type { AppState } from '../../store/types'
import { selectBoards } from './boards'
import { failureOf, pictures } from './pictures'
import { selectModelRoute } from './route'
import { itemSubject, modelsOnFrame, sceneAt, selectSubject, type Subject } from './scenes'
import { dropFilePicture, setFilePicture, useModelStates, wantOf } from './useModelPicture'

let run: object | null = null
// Said once for the whole file or film, not for each of its frames.
let without = false
const missing = new Set<string>()

function subjectsOnFrame(s: AppState, slide: number): Subject[] {
  const scene = sceneAt(s, slide)
  return [...(scene ? [selectSubject(s, scene)!] : []), ...modelsOnFrame(s, slide).map(itemSubject)]
}

export const modelFrames: FrameGuest = {
  prepare: async (request) => {
    if (request.run !== run) {
      run = request.run
      without = false
      missing.clear()
    }
    const s = useAppStore.getState()
    const route = selectModelRoute(s)
    if (!route) return false
    let changed = false
    for (const subject of subjectsOnFrame(s, request.slide)) {
      const { key } = subject
      if (missing.has(key)) continue
      let picture: HTMLCanvasElement | null = null
      try {
        picture = await pictures.draw(wantOf(subject, route, request.proof ? 1 : Math.max(1, request.scale), selectBoards(s, subject)))
      } catch (err) {
        if (!request.proof && !without) {
          if (!window.confirm(i18n.t('terrainModel.saveWithout'))) throw new Error(i18n.t(`terrainModel.problems.${failureOf(err)}`), { cause: err })
          without = true
        }
        missing.add(key)
      }
      if (useModelStates.getState().files[key] === picture) continue
      setFilePicture(key, picture)
      changed = true
    }
    return changed
  },
  release: () => {
    for (const id of Object.keys(useModelStates.getState().files)) dropFilePicture(id)
  },
}
