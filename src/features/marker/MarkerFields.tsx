import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import CheckboxField from '../../components/fields/CheckboxField'
import SliderField from '../../components/fields/SliderField'
import Button from '../../components/ui/Button'
import Section from '../../components/ui/Section'
import { IconChevron, IconPlus, IconTrash, IconUndo } from '../../components/icons'
import { FORMATS } from '../../core/formats/registry'
import { useActiveSlide } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { ensureFontLoaded, fontWeight } from '../../utils/fonts'
import {
  clampSize,
  defaultFontForSlide,
  drawingCentre,
  lacksPolish,
  MARKER_COLORS,
  markerIdOf,
  PAIR_FONTS,
  PEN_KINDS,
  strokeFont,
  type MarkerDrawing,
  type MarkerStroke,
  type PenKind,
} from './model'
import PenSample from './PenSample'

const PAIR_NOTES = { 'Permanent Marker': 'blunt', Kalam: 'medium', Caveat: 'sharp' } as const

function useDrawingOn(slide: number): MarkerDrawing | undefined {
  return useAppStore((s) => {
    const w = FORMATS[s.aspectKey].w
    return s.markers.find((d) => Math.floor((drawingCentre(d)?.x ?? -1) / w) === slide)
  })
}

function useSlideTexts(slide: number): string[] {
  const texts = useAppStore((s) => s.texts)
  const w = useAppStore((s) => FORMATS[s.aspectKey].w)
  return texts.filter((t) => Math.floor(t.x / w) === slide).map((t) => t.text)
}

function PenGrid({ pen, color, font, onPick }: { pen: PenKind; color: string; font: string | null; onPick: (pen: PenKind) => void }) {
  const { t } = useTranslation()
  return (
    <div className="marker-pens" role="radiogroup" aria-label={t('marker.pen')}>
      {PEN_KINDS.map((kind) => (
        <button key={kind} type="button" role="radio" aria-checked={pen === kind} className="marker-pen" onClick={() => onPick(kind)}>
          <PenSample pen={kind} color={color} font={font} size={kind === 'highlighter' ? 0.55 : 0.8} span={150} />
          <strong>{t(`marker.pens.${kind}.name`)}</strong>
          <small>{t(`marker.pens.${kind}.note`)}</small>
        </button>
      ))}
    </div>
  )
}

function Swatches({ color, onPick }: { color: string; onPick: (color: string) => void }) {
  const { t } = useTranslation()
  const named = MARKER_COLORS.find((c) => c.hex === color)
  return (
    <div className="marker-swatches" role="radiogroup" aria-label={t('marker.color')}>
      {MARKER_COLORS.map((c) => (
        <button
          key={c.hex}
          type="button"
          role="radio"
          aria-checked={color === c.hex}
          className="marker-swatch"
          style={{ background: c.hex }}
          aria-label={t(`marker.colors.${c.name}`)}
          title={t(`marker.colors.${c.name}`)}
          onClick={() => onPick(c.hex)}
        />
      ))}
      <span className="marker-swatch-name">{named ? t(`marker.colors.${named.name}`) : color}</span>
    </div>
  )
}

function Pairs({ font, texts, onPick }: { font: string; texts: string[]; onPick: (font: string) => void }) {
  const { t } = useTranslation()
  useEffect(() => {
    for (const f of PAIR_FONTS) void ensureFontLoaded(f)
  }, [])
  return (
    <>
      <div className="marker-pairs" role="radiogroup" aria-label={t('marker.pair')}>
        {PAIR_FONTS.map((f) => (
          <button key={f} type="button" role="radio" aria-checked={font === f} className="marker-pair" onClick={() => onPick(f)}>
            <span className="marker-pair-sample" style={{ fontFamily: `"${f}"`, fontWeight: fontWeight(f) }}>
              {t('marker.sample')}
            </span>
            <PenSample pen="felt" color="#1c1e1c" font={f} size={0.8} span={220} />
            <small>
              {f}
              <br />
              {t(`marker.pairNotes.${PAIR_NOTES[f]}`)}
              {lacksPolish(f, texts) && (
                <>
                  <br />
                  <em>{t('marker.noPolish')}</em>
                </>
              )}
            </small>
          </button>
        ))}
      </div>
      <p className="hint">{t('marker.pairHint')}</p>
    </>
  )
}

function SizeField({ size, font, linked, onChange }: { size: number; font: string; linked: boolean; onChange: (size: number) => void }) {
  const { t } = useTranslation()
  return (
    <>
      <SliderField label={t('marker.size')} unit="%" value={Math.round(size * 100)} min={40} max={220} step={10} defaultValue={100} onChange={(v) => onChange(clampSize(v / 100))} />
      <p className="hint">{linked ? t('marker.sizeNote', { font }) : t('marker.sizeNoteUnlinked')}</p>
    </>
  )
}

function Header({ title, hint, onBack }: { title: string; hint: string; onBack: () => void }) {
  const { t } = useTranslation()
  return (
    <>
      <div className="marker-head">
        <Button size="icon" variant="ghost" className="marker-back" aria-label={t('marker.back')} title={t('marker.back')} onClick={onBack}>
          <IconChevron />
        </Button>
        <h2 className="marker-title">{title}</h2>
      </div>
      <p className="hint">{hint}</p>
    </>
  )
}

// Drawing: the pen in hand, the font the strokes pair with, and how the line is guided.
function DrawPanel() {
  const { t } = useTranslation()
  const slide = useActiveSlide()
  const drawing = useDrawingOn(slide)
  const pending = useAppStore((s) => s.markerMode?.font)
  const fallback = useAppStore((s) => defaultFontForSlide(s.texts, slide, FORMATS[s.aspectKey].w))
  const font = drawing?.font ?? pending ?? fallback
  const texts = useSlideTexts(slide)
  const pen = useAppStore((s) => s.pen)
  const setPen = useAppStore((s) => s.setPen)
  const setMarkerFont = useAppStore((s) => s.setMarkerFont)
  const setModeFont = useAppStore((s) => s.setMarkerModeFont)
  const setLinked = useAppStore((s) => s.setMarkerLinked)
  const undo = useAppStore((s) => s.undo)
  const endMarker = useAppStore((s) => s.endMarker)
  const linked = drawing?.linked ?? true
  return (
    <>
      <Header title={t('marker.titleDraw')} hint={t('marker.hintDraw')} onBack={endMarker} />
      <Section title={t('marker.pen')}>
        <PenGrid pen={pen.pen} color={pen.color} font={font} onPick={(p) => setPen({ pen: p })} />
      </Section>
      <Section title={t('marker.pair')}>
        <Pairs font={font} texts={texts} onPick={(f) => (drawing ? setMarkerFont(drawing.id, f) : setModeFont(f))} />
        <CheckboxField label={t('marker.linkFont')} checked={linked} disabled={!drawing} onChange={(on) => drawing && setLinked(drawing.id, on)} />
        <p className="hint">{t('marker.linkFontHint')}</p>
      </Section>
      <Section title={t('marker.color')}>
        <Swatches color={pen.color} onPick={(color) => setPen({ color })} />
      </Section>
      <Section title={t('marker.size')}>
        <SizeField size={pen.size} font={font} linked={linked} onChange={(size) => setPen({ size })} />
      </Section>
      <Section title={t('marker.guide')}>
        <CheckboxField label={t('marker.closeLoops')} checked={pen.closeLoops} onChange={(closeLoops) => setPen({ closeLoops })} />
        <p className="hint">{t('marker.closeLoopsHint')}</p>
        <CheckboxField label={t('marker.smooth')} checked={pen.smooth} onChange={(smooth) => setPen({ smooth })} />
        <p className="hint">{t('marker.smoothHint')}</p>
      </Section>
      <div className="button-row marker-actions">
        <Button icon={<IconUndo />} onClick={undo}>
          {t('marker.undoStroke')}
        </Button>
        <Button variant="primary" onClick={endMarker}>
          {t('marker.done')}
        </Button>
      </div>
    </>
  )
}

// A stroke picked on the card: its own pen, colour and width; the pen in hand follows, so drawing on continues alike.
function StrokePanel({ drawing, stroke }: { drawing: MarkerDrawing; stroke: MarkerStroke }) {
  const { t } = useTranslation()
  const update = useAppStore((s) => s.updateMarkerStroke)
  const remove = useAppStore((s) => s.removeMarkerStroke)
  const setPen = useAppStore((s) => s.setPen)
  const select = useAppStore((s) => s.select)
  const startMarker = useAppStore((s) => s.startMarker)
  const w = useAppStore((s) => FORMATS[s.aspectKey].w)
  const font = strokeFont(stroke, drawing) ?? defaultFontForSlide([], 0, w)
  const set = (patch: Partial<Pick<MarkerStroke, 'pen' | 'color' | 'size'>>) => {
    update(drawing.id, stroke.id, patch)
    setPen(patch)
  }
  return (
    <>
      <Header title={t('marker.titleStroke')} hint={t('marker.hintStroke')} onBack={() => select(null)} />
      <Section title={t('marker.pen')}>
        <PenGrid pen={stroke.pen} color={stroke.color} font={font} onPick={(pen) => set({ pen })} />
      </Section>
      <Section title={t('marker.color')}>
        <Swatches color={stroke.color} onPick={(color) => set({ color })} />
      </Section>
      <Section title={t('marker.size')}>
        <SizeField size={stroke.size} font={font} linked={drawing.linked} onChange={(size) => set({ size })} />
      </Section>
      <div className="button-row marker-actions">
        <Button variant="danger" icon={<IconTrash />} onClick={() => remove(drawing.id, stroke.id)}>
          {t('marker.deleteStroke')}
        </Button>
        <Button variant="primary" onClick={() => startMarker(Math.floor((drawingCentre(drawing)?.x ?? 0) / w))}>
          {t('marker.drawOn')}
        </Button>
      </div>
    </>
  )
}

// The drawing picked in the list: its font, whether the pen follows it, and drawing on.
function DrawingPanel({ drawing }: { drawing: MarkerDrawing }) {
  const { t } = useTranslation()
  const w = useAppStore((s) => FORMATS[s.aspectKey].w)
  const slide = Math.floor((drawingCentre(drawing)?.x ?? 0) / w)
  const texts = useSlideTexts(slide)
  const setMarkerFont = useAppStore((s) => s.setMarkerFont)
  const setLinked = useAppStore((s) => s.setMarkerLinked)
  const removeMarker = useAppStore((s) => s.removeMarker)
  const startMarker = useAppStore((s) => s.startMarker)
  return (
    <>
      <p className="hint">{t('marker.hintDrawing')}</p>
      <Section title={t('marker.pair')}>
        <Pairs font={drawing.font ?? ''} texts={texts} onPick={(f) => setMarkerFont(drawing.id, f)} />
        <CheckboxField label={t('marker.linkFont')} checked={drawing.linked} onChange={(on) => setLinked(drawing.id, on)} />
        <p className="hint">{t('marker.linkFontHint')}</p>
      </Section>
      <div className="button-row marker-actions">
        <Button variant="danger" icon={<IconTrash />} onClick={() => removeMarker(drawing.id)}>
          {t('marker.deleteDrawing')}
        </Button>
        <Button variant="primary" icon={<IconPlus />} onClick={() => startMarker(slide)}>
          {t('marker.drawMore')}
        </Button>
      </div>
    </>
  )
}

// Teksty while the marker is in hand, or with a drawing picked: the drawing panel, a stroke's, or the selected drawing's.
export default function MarkerFields() {
  const drawingMode = useAppStore((s) => s.markerMode != null)
  const drawing = useAppStore((s) => {
    const id = s.selection?.kind === 'element' ? markerIdOf(s.selection.element) : null
    return s.markers.find((d) => d.id === id)
  })
  const stroke = useAppStore((s) => (drawing && s.markerStroke?.drawing === drawing.id ? drawing.strokes.find((st) => st.id === s.markerStroke?.stroke) : undefined))
  if (drawingMode) return <DrawPanel />
  if (drawing && stroke) return <StrokePanel drawing={drawing} stroke={stroke} />
  return drawing ? <DrawingPanel drawing={drawing} /> : null
}
