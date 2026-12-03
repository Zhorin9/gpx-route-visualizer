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
import Section from '../ui/Section'
import { IconCopy, IconTrash } from '../icons'
import { useAppStore } from '../../store/useAppStore'

export default function TextEditor({ id }: { id: number }) {
  const selected = useAppStore((s) => s.texts.find((t) => t.id === id))
  const updateText = useAppStore((s) => s.updateText)
  const deleteText = useAppStore((s) => s.deleteText)
  const duplicateText = useAppStore((s) => s.duplicateText)

  if (!selected) return null
  if (selected.icon) return <IconEditor node={selected} />

  return (
    <>
      <Section title="Treść">
        <TextField label="Tekst" multiline value={selected.text} onChange={(text) => updateText(selected.id, { text })} />
        <FontField value={selected.fontFamily} onChange={(fontFamily) => updateText(selected.id, { fontFamily })} />
        <div className="button-row">
          <Button pressed={selected.bold} aria-label="Pogrubienie" onClick={() => updateText(selected.id, { bold: !selected.bold })}>
            <strong>B</strong>
          </Button>
          <Button pressed={selected.italic} aria-label="Kursywa" onClick={() => updateText(selected.id, { italic: !selected.italic })}>
            <em>I</em>
          </Button>
        </div>
        <ColorField label="Kolor" value={selected.color} onChange={(color) => updateText(selected.id, { color })} />
      </Section>

      <Section title="Układ">
        <SliderField
          label="Rozmiar"
          unit="px"
          min={12}
          max={160}
          value={selected.fontSize}
          defaultValue={48}
          onChange={(fontSize) => updateText(selected.id, { fontSize })}
        />
        <SliderField
          label="Odstępy liter"
          unit="px"
          min={-2}
          max={30}
          value={selected.letterSpacing}
          defaultValue={0}
          onChange={(letterSpacing) => updateText(selected.id, { letterSpacing })}
        />
        <RotationField value={selected.rotation} onChange={(rotation) => updateText(selected.id, { rotation })} />
        <SliderField
          label="Krycie"
          unit="%"
          min={10}
          max={100}
          value={Math.round(selected.opacity * 100)}
          defaultValue={100}
          onChange={(v) => updateText(selected.id, { opacity: v / 100 })}
        />
      </Section>

      <Section title="Odznaka">
        <BadgeField value={selected.badge} onChange={(badge) => updateText(selected.id, { badge })} />
      </Section>

      <Section title="Kształt i pisanie">
        <WarpField value={selected.warp} onChange={(warp) => updateText(selected.id, { warp })} />
        <CheckboxField label="Pisanie litera po literze" checked={!!selected.typing} onChange={(on) => updateText(selected.id, { typing: on ? { cps: 12 } : undefined })} />
        {selected.typing && (
          <>
            <SliderField
              label="Tempo"
              unit="zn./s"
              min={2}
              max={40}
              value={selected.typing.cps}
              defaultValue={12}
              onChange={(cps) => updateText(selected.id, { typing: { cps } })}
            />
            <p className="hint">Tylko w filmie: zaczyna się z paskiem napisów na osi czasu. Obraz pokazuje cały tekst.</p>
          </>
        )}
      </Section>

      <Section title="Efekty">
        <ShadowField soft={selected.shadowEnabled} hard={selected.hardShadow} onChange={({ soft, hard }) => updateText(selected.id, { shadowEnabled: soft, hardShadow: hard })} />
        <CheckboxField
          label="Obrys"
          checked={selected.outlineEnabled}
          onChange={(outlineEnabled) => updateText(selected.id, { outlineEnabled })}
        />
        {selected.outlineEnabled && (
          <>
            <ColorField
              label="Kolor obrysu"
              value={selected.outlineColor}
              onChange={(outlineColor) => updateText(selected.id, { outlineColor })}
            />
            <SliderField
              label="Grubość obrysu"
              unit="px"
              min={0.5}
              max={10}
              step={0.5}
              value={selected.outlineWidth}
              defaultValue={2}
              onChange={(outlineWidth) => updateText(selected.id, { outlineWidth })}
            />
          </>
        )}
      </Section>

      <div className="button-row">
        <Button icon={<IconCopy />} title="Duplikuj (Ctrl+D)" onClick={() => duplicateText(selected.id)}>
          Duplikuj
        </Button>
        <Button variant="danger" icon={<IconTrash />} onClick={() => deleteText(selected.id)}>
          Usuń tekst
        </Button>
      </div>
    </>
  )
}
