import { useTranslation } from 'react-i18next'
import Button from '../../components/ui/Button'
import { IconMinus, IconPlus, IconUndo } from '../../components/icons'
import { useAppStore } from '../../store/useAppStore'
import { clampSize, MARKER_COLORS, PEN_KINDS, SIZE_STEP } from '../../core/model/marker'
import PenSample from './PenSample'

// Over the card while drawing: the four pens, five colours, the width, undo and done. The width goes on a narrow canvas.
export default function PenBar({ font, narrow }: { font: string; narrow: boolean }) {
  const { t } = useTranslation()
  const pen = useAppStore((s) => s.pen)
  const setPen = useAppStore((s) => s.setPen)
  const undo = useAppStore((s) => s.undo)
  const endMarker = useAppStore((s) => s.endMarker)
  return (
    <>
      {PEN_KINDS.map((kind) => (
        <Button
          key={kind}
          size="sm"
          variant="ghost"
          className="marker-bar-pen"
          pressed={pen.pen === kind}
          aria-label={t(`marker.pens.${kind}.name`)}
          title={t(`marker.pens.${kind}.name`)}
          onClick={() => setPen({ pen: kind })}
        >
          <PenSample pen={kind} color="#f4f1e6" font={font} size={1} span={90} />
        </Button>
      ))}
      <span className="slot-toolbar-sep" />
      {MARKER_COLORS.map((c) => (
        <Button
          key={c.hex}
          size="sm"
          variant="ghost"
          className="marker-bar-color"
          pressed={pen.color === c.hex}
          aria-label={t(`marker.colors.${c.name}`)}
          title={t(`marker.colors.${c.name}`)}
          onClick={() => setPen({ color: c.hex })}
        >
          <span className="marker-dot" style={{ background: c.hex }} />
        </Button>
      ))}
      <span className="slot-toolbar-sep" />
      {!narrow && (
        <>
          <Button size="icon" variant="ghost" aria-label={t('marker.thinner')} title={t('marker.thinner')} onClick={() => setPen({ size: clampSize(pen.size - SIZE_STEP) })}>
            <IconMinus />
          </Button>
          <span className="marker-bar-size">{Math.round(pen.size * 100)}%</span>
          <Button size="icon" variant="ghost" aria-label={t('marker.thicker')} title={t('marker.thicker')} onClick={() => setPen({ size: clampSize(pen.size + SIZE_STEP) })}>
            <IconPlus />
          </Button>
          <span className="slot-toolbar-sep" />
        </>
      )}
      <Button size="icon" variant="ghost" aria-label={t('marker.undoStrokeHint')} title={t('marker.undoStrokeHint')} onClick={undo}>
        <IconUndo />
      </Button>
      <button type="button" className="marker-bar-done" onClick={endMarker}>
        {t('marker.done')}
      </button>
    </>
  )
}
