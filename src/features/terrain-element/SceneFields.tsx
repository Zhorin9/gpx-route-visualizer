import { useTranslation } from 'react-i18next'
import CheckboxField from '../../components/fields/CheckboxField'
import SliderField from '../../components/fields/SliderField'
import { IconReset } from '../../components/icons'
import Button from '../../components/ui/Button'
import Section from '../../components/ui/Section'
import Segmented from '../../components/ui/Segmented'
import { DEFAULT_TERRAIN_SETTINGS, TERRAIN_BACKGROUND, cleanSceneView, onPrintedMap, terrainScene, usualView, type TerrainSettings } from '../../core/model/terrainModel'
import { useHasRoute } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import AreaField from './AreaField'
import BoardFields from './BoardFields'
import { startAdjusting, stopAdjusting, useAdjusting } from './adjust'
import { IconTerrainModel } from './icon'
import { sceneOf } from './scenes'
import PrintedTitleField from './PrintedTitleField'
import ShotTiles from './ShotTiles'
import SightFields from './SightFields'
import { tryAgain, useModelStates } from './useModelPicture'

const viewText = (view: Parameters<typeof cleanSceneView>[0]) => JSON.stringify(cleanSceneView(view))

// Kept as parts of the usual, shown as percents.
const SLIDERS = {
  terrainHeight: { min: 30, max: 250 },
  groundThickness: { min: 20, max: 200 },
  trees: { min: 0, max: 200 },
  houses: { min: 0, max: 200 },
  routeWidth: { min: 50, max: 200 },
} satisfies Partial<Record<keyof TerrainSettings, { min: number; max: number }>>

const WEATHERS: Record<TerrainSettings['light'], readonly TerrainSettings['weather'][]> = { day: ['none', 'sun', 'clouds'], night: ['none', 'clouds'] }

export default function SceneFields({ sceneKey }: { sceneKey: string }) {
  const { t } = useTranslation()
  const stored = useAppStore((s) => sceneOf(s, sceneKey))
  const update = useAppStore((s) => s.updateTerrainScene)
  const problem = useModelStates((s) => s.problems[sceneKey])
  const built = useModelStates((s) => s.last[sceneKey]?.area)
  const adjusting = useAdjusting((s) => s.key === sceneKey)
  const hasRoute = useHasRoute()
  if (!stored) return null
  if (!hasRoute) return <p className="hint">{t('terrainModel.noRoute')}</p>
  const { settings, view, showRoute, haze } = terrainScene(stored)
  const untouchedView = viewText(view) === viewText(usualView(settings.look))
  const touched = settings.title !== undefined || !untouchedView || (Object.keys(DEFAULT_TERRAIN_SETTINGS) as (keyof TerrainSettings)[]).some((k) => (k === 'sights' ? settings.sights.length > 0 : settings[k] !== DEFAULT_TERRAIN_SETTINGS[k]))
  const printed = onPrintedMap(settings.look)
  const weathers = WEATHERS[settings.light]
  const slider = (name: keyof typeof SLIDERS) => (
    <SliderField
      label={t(`terrainModel.${name}`)}
      unit="%"
      step={5}
      {...SLIDERS[name]}
      value={Math.round(settings[name] * 100)}
      defaultValue={100}
      snapPoints={[100]}
      onChange={(value) => update(sceneKey, { settings: { [name]: value / 100 } })}
    />
  )
  return (
    <>
      {problem && (
        <div role="alert">
          <p className="hint">{t(`terrainModel.problems.${problem}`)}</p>
          <Button size="sm" onClick={() => tryAgain(sceneKey)}>
            {t('terrainModel.retry')}
          </Button>
        </div>
      )}
      <Section title={t('terrainModel.shot')}>
        <ShotTiles sceneKey={sceneKey} />
        <Button block variant="primary" icon={<IconTerrainModel />} onClick={() => (adjusting ? stopAdjusting() : startAdjusting(sceneKey))}>
          {t(adjusting ? 'terrainModel.done' : 'terrainModel.adjust')}
        </Button>
      </Section>
      <Section title={t('terrainModel.look')}>
        <Segmented
          label={t('terrainModel.look')}
          pairs
          value={settings.look}
          options={[
            { value: 'real', label: t('terrainModel.looks.real') },
            { value: 'kraina', label: t('terrainModel.looks.kraina') },
            { value: 'origami', label: t('terrainModel.looks.origami') },
            { value: 'table', label: t('terrainModel.looks.table') },
          ]}
          onChange={(look) => update(sceneKey, { settings: { look }, ...(untouchedView && { view: usualView(look) }) })}
        />
        {settings.look === 'real' && <p className="hint">{t('terrainModel.photoHint')}</p>}
        {printed && <PrintedTitleField sceneKey={sceneKey} settings={settings} onChange={(title) => update(sceneKey, { settings: { title } })} />}
      </Section>
      <Section title={t('terrainModel.lightTitle')}>
        <Segmented
          label={t('terrainModel.light')}
          value={settings.light}
          options={[
            { value: 'day', label: t('terrainModel.day') },
            { value: 'night', label: t('terrainModel.night') },
          ]}
          onChange={(light) => update(sceneKey, { settings: { light } })}
        />
        <SliderField label={t('terrainModel.sun')} unit="°" min={-180} max={180} step={5} value={settings.sun} defaultValue={0} snapPoints={[0]} onChange={(sun) => update(sceneKey, { settings: { sun } })} />
      </Section>
      <Section title={t('terrainModel.weather')}>
        <Segmented
          label={t('terrainModel.weather')}
          value={weathers.find((w) => w === settings.weather) ?? 'none'}
          options={weathers.map((value) => ({ value, label: t(`terrainModel.weathers.${value}`) }))}
          onChange={(weather) => update(sceneKey, { settings: { weather } })}
        />
      </Section>
      <Section title={t('terrainModel.land')}>
        <AreaField key={sceneKey} area={settings.area} waiting={!adjusting && !problem && built != null && built !== settings.area} onChange={(area) => update(sceneKey, { settings: { area } })} />
        {slider('terrainHeight')}
        {!printed && slider('groundThickness')}
        {slider('trees')}
        {slider('houses')}
      </Section>
      <Section title={t('terrainModel.route')}>
        {slider('routeWidth')}
        {sceneKey === TERRAIN_BACKGROUND && (
          <>
            <CheckboxField label={t('terrainModel.showRoute')} checked={showRoute} onChange={(on) => update(sceneKey, { showRoute: on })} />
            <CheckboxField label={t('terrainModel.haze')} checked={haze} onChange={(on) => update(sceneKey, { haze: on })} />
          </>
        )}
      </Section>
      <BoardFields settings={settings} onChange={(patch) => update(sceneKey, { settings: patch })} />
      <SightFields key={`sights:${sceneKey}`} sceneKey={sceneKey} settings={settings} />
      {touched && (
        <Button size="sm" variant="ghost" icon={<IconReset />} onClick={() => update(sceneKey, { view: usualView(DEFAULT_TERRAIN_SETTINGS.look), settings: { ...DEFAULT_TERRAIN_SETTINGS, title: undefined } })}>
          {t('terrainModel.resetAll')}
        </Button>
      )}
    </>
  )
}

export const BackgroundPanel = () => <SceneFields sceneKey={TERRAIN_BACKGROUND} />
