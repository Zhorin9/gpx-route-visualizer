import { useTranslation } from 'react-i18next'
import CheckboxField from '../../components/fields/CheckboxField'
import ColorField from '../../components/fields/ColorField'
import SliderField from '../../components/fields/SliderField'
import Button from '../../components/ui/Button'
import Segmented from '../../components/ui/Segmented'
import ElementPngSection from '../../components/panel/ElementPngSection'
import { IconCopy, IconTrash } from '../../components/icons'
import { useAppStore } from '../../store/useAppStore'
import { arrowIdOf, arrowKind, type ArrowNode, type ArrowHead, type ArrowShape } from '../../core/model/arrow'

export default function ArrowFields() {
  const arrow = useAppStore((s) => {
    const id = s.selection?.kind === 'element' ? arrowIdOf(s.selection.element) : null
    return s.arrows.find((a) => a.id === id)
  })
  return arrow ? <ArrowEditor arrow={arrow} /> : null
}

function ArrowEditor({ arrow }: { arrow: ArrowNode }) {
  const { t } = useTranslation()
  const update = useAppStore((s) => s.updateArrow)
  const duplicate = useAppStore((s) => s.duplicateArrow)
  const remove = useAppStore((s) => s.removeArrow)
  const set = (patch: Partial<ArrowNode>) => update(arrow.id, patch)
  // The bulge keeps its side: turning the arrow round flips the normal, so the bend flips too.
  const reverse = () => set({ x1: arrow.x2, y1: arrow.y2, x2: arrow.x1, y2: arrow.y1, bend: -arrow.bend })
  const shapes: ArrowShape[] = ['arc', 's', 'loop', 'straight']
  const heads: ArrowHead[] = ['open', 'none', 'both']
  return (
    <>
      <Segmented
        label={t('arrow.shape')}
        showLabel
        value={arrow.shape}
        options={shapes.map((value) => ({ value, label: t(`arrow.shapes.${value}`) }))}
        onChange={(shape) => set({ shape })}
      />
      <Segmented
        label={t('arrow.head')}
        showLabel
        value={arrow.head}
        options={heads.map((value) => ({ value, label: t(`arrow.heads.${value}`) }))}
        onChange={(head) => set({ head })}
      />
      <ColorField label={t('arrow.color')} value={arrow.color} onChange={(color) => set({ color })} />
      <SliderField label={t('arrow.width')} value={arrow.width} min={1} max={20} step={1} defaultValue={5} onChange={(width) => set({ width })} />
      <SliderField label={t('arrow.bend')} value={Math.round(arrow.bend * 100)} min={-100} max={100} defaultValue={35} onChange={(v) => set({ bend: v / 100 })} />
      <SliderField label={t('arrow.wobble')} value={Math.round(arrow.wobble * 100)} min={0} max={100} defaultValue={50} onChange={(v) => set({ wobble: v / 100 })} />
      <SliderField label={t('arrow.opacity')} unit="%" value={Math.round(arrow.opacity * 100)} min={0} max={100} defaultValue={100} onChange={(v) => set({ opacity: v / 100 })} />
      <CheckboxField label={t('arrow.dashed')} checked={arrow.dashed} onChange={(dashed) => set({ dashed })} />
      <div className="button-row">
        <Button size="sm" variant="ghost" onClick={reverse}>
          {t('arrow.reverse')}
        </Button>
        <Button size="sm" variant="ghost" icon={<IconCopy />} onClick={() => duplicate(arrow.id)}>
          {t('arrow.duplicate')}
        </Button>
        <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => remove(arrow.id)}>
          {t('arrow.delete')}
        </Button>
      </div>
      <ElementPngSection target={{ kind: 'element', element: arrowKind(arrow.id) }} />
    </>
  )
}
