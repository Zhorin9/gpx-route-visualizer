import { useTranslation } from 'react-i18next'
import CheckboxField from '../../components/fields/CheckboxField'
import SliderField from '../../components/fields/SliderField'
import { IconCopy, IconTrash } from '../../components/icons'
import ElementPngSection from '../../components/panel/ElementPngSection'
import Button from '../../components/ui/Button'
import { FORMATS } from '../../core/formats/registry'
import { MAX_TERRAIN_WIDTH, MIN_TERRAIN_WIDTH, terrainIdOf, terrainKind, type TerrainModelItem } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import SceneFields from './SceneFields'

export default function ModelFields() {
  const item = useAppStore((s) => {
    const id = s.selection?.kind === 'element' ? terrainIdOf(s.selection.element) : null
    return s.terrainModels.find((m) => m.id === id)
  })
  return item ? <ModelEditor item={item} /> : null
}

function ModelEditor({ item }: { item: TerrainModelItem }) {
  const { t } = useTranslation()
  const update = useAppStore((s) => s.updateTerrainModel)
  const resize = useAppStore((s) => s.resizeTerrainModel)
  const duplicate = useAppStore((s) => s.duplicateTerrainModel)
  const remove = useAppStore((s) => s.removeTerrainModel)
  const { w } = FORMATS[useAppStore((s) => s.aspectKey)]
  const percent = (width: number) => Math.round((width / w) * 100)
  return (
    <>
      <SceneFields sceneKey={terrainKind(item.id)} />
      <SliderField
        label={t('terrainModel.size')}
        unit="%"
        value={percent(item.width)}
        min={percent(MIN_TERRAIN_WIDTH)}
        max={Math.min(200, percent(MAX_TERRAIN_WIDTH))}
        defaultValue={100}
        snapPoints={[100]}
        onChange={(value) => resize(item.id, (value / 100) * w)}
      />
      <CheckboxField label={t('terrainModel.routeOutside')} checked={item.routeOutside} onChange={(routeOutside) => update(item.id, { routeOutside })} />
      <div className="button-row">
        <Button size="sm" variant="ghost" icon={<IconCopy />} onClick={() => duplicate(item.id)}>
          {t('terrainModel.duplicate')}
        </Button>
        <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => remove(item.id)}>
          {t('terrainModel.delete')}
        </Button>
      </div>
      <ElementPngSection target={{ kind: 'element', element: terrainKind(item.id) }} />
    </>
  )
}
