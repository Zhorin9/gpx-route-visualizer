import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_TERRAIN_SETTINGS, TERRAIN_SHOTS, cleanSceneView, shotsOf, terrainGround, terrainIdOf, terrainScene, type TerrainSettings } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { useAdjusting } from './adjust'
import { pictures, type PictureWant, type Route } from './pictures'
import { selectModelRoute } from './route'
import { sceneOf } from './scenes'
import { useModelStates } from './useModelPicture'
import '../../components/panel/BackgroundTab.css'

const SIZE = { width: 184, height: 126 }

function Swatch({ want, ground }: { want: PictureWant | null; ground: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!want) return
    const stop = new AbortController()
    pictures.draw(want, stop.signal).then(
      (picture) => {
        const ctx = ref.current?.getContext('2d')
        if (stop.signal.aborted || !ctx) return
        ctx.clearRect(0, 0, SIZE.width, SIZE.height)
        ctx.drawImage(picture, 0, 0)
      },
      // The slide itself says what went wrong.
      () => {},
    )
    return () => stop.abort()
  }, [want])
  return <canvas ref={ref} className="preset-swatch" {...SIZE} style={{ width: '100%', background: ground }} aria-hidden="true" />
}

// The usual land in its look, in the usual light of the day or night: the sliders don't draw them again.
function useWants(key: string, route: Route | null, look: TerrainSettings['look'], light: TerrainSettings['light'], area: number, ground: boolean) {
  return useMemo(
    () => route && shotsOf(key).map((shot): PictureWant => ({ route, area, settings: { ...DEFAULT_TERRAIN_SETTINGS, look, light, routeWidth: 1.4 }, view: { ...TERRAIN_SHOTS[shot], zoom: TERRAIN_SHOTS[shot].zoom * 1.25 }, ground, quick: true, ...SIZE })),
    [key, route, look, light, area, ground],
  )
}

export default function ShotTiles({ sceneKey }: { sceneKey: string }) {
  const { t } = useTranslation()
  const update = useAppStore((s) => s.updateTerrainScene)
  const stored = useAppStore((s) => sceneOf(s, sceneKey))
  const route = useAppStore(selectModelRoute)
  // After the slide's own picture, and never while a model is held open.
  const free = useModelStates((s) => !!s.last[sceneKey])
  const adjusting = useAdjusting((s) => s.key !== null)
  const { view, settings } = terrainScene(stored)
  const model = terrainIdOf(sceneKey) != null
  const now = JSON.stringify(cleanSceneView(view))
  const { look, light, area } = settings
  const wants = useWants(sceneKey, free && !adjusting ? route : null, look, light, area, !model)
  return (
    <div className="preset-grid" role="group" aria-label={t('terrainModel.shot')}>
      {shotsOf(sceneKey).map((shot, i) => {
        const active = JSON.stringify(cleanSceneView(TERRAIN_SHOTS[shot])) === now
        return (
          <button key={shot} type="button" aria-pressed={active} className={active ? 'preset-tile active' : 'preset-tile'} onClick={() => update(sceneKey, { view: TERRAIN_SHOTS[shot] })}>
            <Swatch want={wants?.[i] ?? null} ground={terrainGround({ settings })} />
            <span>{t(`terrainModel.shots.${shot}`)}</span>
          </button>
        )
      })}
    </div>
  )
}
