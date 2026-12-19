import { useTranslation } from 'react-i18next'
import SliderField from '../fields/SliderField'
import FontField from '../fields/FontField'
import RotationField from '../fields/RotationField'
import ColorField from '../fields/ColorField'
import CheckboxField from '../fields/CheckboxField'
import ShadowField from '../fields/ShadowField'
import WarpField from '../fields/WarpField'
import BadgeField from '../fields/BadgeField'
import IconEditor from './IconEditor'
import TextField from '../fields/TextField'
import Button from '../ui/Button'
import Segmented from '../ui/Segmented'
import { IconAlignCenter, IconAlignLeft, IconAlignRight } from '../icons'
import Section from '../ui/Section'
import { useAppStore } from '../../store/useAppStore'
import { fontForLevel, textLevel, type TextLevel } from '../../utils/fontPairs'
import type { TextAlign, TextNode } from '../../types'

export default function TextEditor({ id }: { id: number }) {
  const { t } = useTranslation()
  const selected = useAppStore((s) => s.texts.find((x) => x.id === id))
  const updateText = useAppStore((s) => s.updateText)
  const addArrowFromText = useAppStore((s) => s.addArrowFromText)
  const titleStyle = useAppStore((s) => s.titleStyle)
  const statsFont = useAppStore((s) => s.statsStyle.fontFamily)

  if (!selected) return null
  if (selected.icon) return <IconEditor node={selected} />
  const update = (patch: Partial<TextNode>) => updateText(selected.id, patch)

  return (
    <>
      <Section title={t('textEditor.content')}>
        <TextField label={t('textEditor.text')} multiline value={selected.text} onChange={(text) => update({ text })} />
        <Button size="sm" variant="ghost" onClick={() => addArrowFromText(selected.id)}>
          {t('textEditor.arrowFromText')}
        </Button>
      </Section>

      <Section title={t('textEditor.typography')}>
        {selected.role !== 'title' && (
          <Segmented
            label={t('textEditor.level')}
            value={textLevel(selected)}
            options={[
              { value: 'heading', label: t('textEditor.levelHeading') },
              { value: 'text', label: t('textEditor.levelText') },
            ]}
            onChange={(level: TextLevel) =>
              // The level brings the project's font for it; the person can still pick another one below.
              update(
                level === 'text'
                  ? { level: 'text', fontFamily: fontForLevel({ titleStyle, statsStyle: { fontFamily: statsFont } }, 'text'), italic: false }
                  : { level: undefined, fontFamily: titleStyle.fontFamily, italic: titleStyle.italic },
              )
            }
          />
        )}
        <FontField value={selected.fontFamily} sample={selected.text} onChange={(fontFamily) => update({ fontFamily })} />
        {/* One strip for how the letters look and how the lines sit: the controls people reach for together. */}
        <div className="text-format">
          <div className="segmented" role="group" aria-label={t('textEditor.style')}>
            <button type="button" className={selected.bold ? 'segment active' : 'segment'} aria-pressed={selected.bold} aria-label={t('textEditor.bold')} title={t('textEditor.bold')} onClick={() => update({ bold: !selected.bold })}>
              <strong>B</strong>
            </button>
            <button type="button" className={selected.italic ? 'segment active' : 'segment'} aria-pressed={selected.italic} aria-label={t('textEditor.italic')} title={t('textEditor.italic')} onClick={() => update({ italic: !selected.italic })}>
              <em>I</em>
            </button>
          </div>
          <Segmented
            label={t('textEditor.align')}
            iconOnly
            value={selected.align ?? 'left'}
            options={[
              { value: 'left', label: t('textEditor.alignLeft'), icon: <IconAlignLeft /> },
              { value: 'center', label: t('textEditor.alignCenter'), icon: <IconAlignCenter /> },
              { value: 'right', label: t('textEditor.alignRight'), icon: <IconAlignRight /> },
            ]}
            onChange={(align: TextAlign) => update({ align })}
          />
        </div>
        <SliderField
          label={t('textEditor.size')}
          unit="px"
          min={12}
          max={160}
          value={selected.fontSize}
          defaultValue={48}
          onChange={(fontSize) => update({ fontSize })}
        />
        <SliderField
          label={t('textEditor.letterSpacing')}
          unit="px"
          min={-2}
          max={30}
          value={selected.letterSpacing}
          defaultValue={0}
          onChange={(letterSpacing) => update({ letterSpacing })}
        />
        <ColorField label={t('textEditor.color')} value={selected.color} onChange={(color) => update({ color })} />
      </Section>

      <Section title={t('textEditor.layout')}>
        <RotationField value={selected.rotation} onChange={(rotation) => update({ rotation })} />
        <SliderField
          label={t('textEditor.opacity')}
          unit="%"
          min={10}
          max={100}
          value={Math.round(selected.opacity * 100)}
          defaultValue={100}
          onChange={(v) => update({ opacity: v / 100 })}
        />
      </Section>

      <Section title={t('textEditor.badge')}>
        <BadgeField value={selected.badge} onChange={(badge) => update({ badge })} />
      </Section>

      <Section title={t('textEditor.shapeAndTyping')}>
        <WarpField value={selected.warp} onChange={(warp) => update({ warp })} />
        <CheckboxField label={t('textEditor.typing')} checked={!!selected.typing} onChange={(on) => update({ typing: on ? { cps: 12 } : undefined })} />
        {selected.typing && (
          <>
            <SliderField
              label={t('textEditor.speed')}
              unit={t('textEditor.speedUnit')}
              min={2}
              max={40}
              value={selected.typing.cps}
              defaultValue={12}
              onChange={(cps) => update({ typing: { cps } })}
            />
            <p className="hint">{t('textEditor.typingHint')}</p>
          </>
        )}
      </Section>

      <Section title={t('textEditor.effects')}>
        <ShadowField soft={selected.shadowEnabled} hard={selected.hardShadow} onChange={({ soft, hard }) => update({ shadowEnabled: soft, hardShadow: hard })} />
        <CheckboxField
          label={t('textEditor.outline')}
          checked={selected.outlineEnabled}
          onChange={(outlineEnabled) => update({ outlineEnabled })}
        />
        {selected.outlineEnabled && (
          <>
            <ColorField
              label={t('textEditor.outlineColor')}
              value={selected.outlineColor}
              onChange={(outlineColor) => update({ outlineColor })}
            />
            <SliderField
              label={t('textEditor.outlineWidth')}
              unit="px"
              min={0.5}
              max={10}
              step={0.5}
              value={selected.outlineWidth}
              defaultValue={2}
              onChange={(outlineWidth) => update({ outlineWidth })}
            />
          </>
        )}
      </Section>

    </>
  )
}
