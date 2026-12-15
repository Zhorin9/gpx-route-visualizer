import { useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Button from './ui/Button'
import { IconClose, IconCopy, IconDownload, IconDuplicate } from './icons'
import { useAppStore } from '../store/useAppStore'
import useElementPng from '../hooks/useElementPng'
import { PNG_SIDES, elementNodeId, type ElementTarget, type PngSide } from '../utils/exportElement'
import { stageHandle } from '../utils/exportImage'
import FloatingBar from './FloatingBar'
import LayerButtons from './LayerButtons'

function useTarget(): ElementTarget | null {
  const selection = useAppStore((s) => s.selection)
  const exporting = useAppStore((s) => s.exporting)
  // A stroke picked within a drawing has a bar of its own.
  const strokePicked = useAppStore((s) => s.markerStroke != null)
  if (exporting || !selection) return null
  if (selection.kind === 'element') return strokePicked ? null : selection
  return selection.kind === 'text' ? { kind: 'text', id: selection.id } : null
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

const sameBox = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height)

function useDrawnBox(target: ElementTarget | null): Box | null {
  useAppStore((s) => s.placements)
  useAppStore((s) => s.texts)
  useAppStore((s) => s.mapStickers)
  const [box, setBox] = useState<Box | null>(null)
  useLayoutEffect(() => {
    const node = target && stageHandle.current?.findOne(`#${elementNodeId(target)}`)
    const next = node ? node.getClientRect({ skipShadow: true }) : null
    setBox((drawn) => (sameBox(drawn, next) ? drawn : next))
  })
  return target ? box : null
}

export default function ElementToolbar() {
  const target = useTarget()
  const rect = useDrawnBox(target)
  const select = useAppStore((s) => s.select)
  const duplicateText = useAppStore((s) => s.duplicateText)
  const png = useElementPng(target)
  const { t } = useTranslation()

  if (!target || !stageHandle.current || !rect) return null

  // Over the element; it may stand past the card's edges (it is never exported), so it only keeps inside the editor.
  return (
    <FloatingBar x={rect.x + rect.width / 2} top={rect.y} bottom={rect.y + rect.height} className="slot-toolbar element-toolbar" label={t('elementExport.toolbar')}>
      <select
        className="element-toolbar-side"
        aria-label={t('elementExport.side')}
        value={png.longSide}
        onChange={(e) => png.setLongSide(Number(e.target.value) as PngSide)}
      >
        {PNG_SIDES.map((side) => (
          <option key={side} value={side}>
            {t('elementExport.sidePx', { n: side })}
          </option>
        ))}
      </select>
      <Button size="sm" variant="ghost" icon={<IconDownload />} disabled={png.busy} onClick={png.download}>
        {t('elementExport.download')}
      </Button>
      {png.canCopy && (
        <Button size="icon" variant="ghost" aria-label={t('elementExport.copy')} title={t('elementExport.copy')} disabled={png.busy} onClick={png.copy}>
          <IconCopy />
        </Button>
      )}
      <span className="slot-toolbar-sep" />
      {target.kind === 'text' && (
        <Button size="icon" variant="ghost" aria-label={t('elementExport.duplicate')} title={t('elementExport.duplicateHint')} onClick={() => duplicateText(target.id)}>
          <IconDuplicate />
        </Button>
      )}
      <LayerButtons />
      <span className="slot-toolbar-sep" />
      <Button size="icon" variant="ghost" aria-label={t('slotToolbar.closeBar')} title={t('slotToolbar.close')} onClick={() => select(null)}>
        <IconClose />
      </Button>
    </FloatingBar>
  )
}
