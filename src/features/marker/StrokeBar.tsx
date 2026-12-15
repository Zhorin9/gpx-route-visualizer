import { useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import FloatingBar from '../../components/FloatingBar'
import Button from '../../components/ui/Button'
import { IconClose, IconDuplicate, IconToBack, IconToFront, IconTrash } from '../../components/icons'
import { useAppStore } from '../../store/useAppStore'
import { stageHandle } from '../../utils/exportImage'
import { strokeNodeId } from './hooks'

interface Box {
  x: number
  y: number
  width: number
  height: number
}

const sameBox = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height)

// Over a stroke picked on the card: copy it, move it up or down within its drawing, delete it.
export default function StrokeBar() {
  const { t } = useTranslation()
  const picked = useAppStore((s) => (s.exporting || s.markerMode ? null : s.markerStroke))
  // Read so the bar follows the stroke when it moves.
  useAppStore((s) => s.markers)
  const select = useAppStore((s) => s.select)
  const duplicate = useAppStore((s) => s.duplicateMarkerStroke)
  const reorder = useAppStore((s) => s.reorderMarkerStroke)
  const remove = useAppStore((s) => s.removeMarkerStroke)
  const [box, setBox] = useState<Box | null>(null)
  // Measured again a frame later: the card's own renderer moves the stroke after this one has rendered.
  useLayoutEffect(() => {
    const measure = () => {
      const node = picked && stageHandle.current?.findOne(`#${strokeNodeId(picked.drawing, picked.stroke)}`)
      const next = node ? node.getClientRect({ skipShadow: true }) : null
      setBox((drawn) => (sameBox(drawn, next) ? drawn : next))
    }
    measure()
    const frame = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(frame)
  })
  if (!picked || !box) return null
  const { drawing, stroke } = picked
  return (
    <FloatingBar x={box.x + box.width / 2} top={box.y} bottom={box.y + box.height} className="slot-toolbar" label={t('marker.strokeBar')}>
      <Button size="icon" variant="ghost" aria-label={t('marker.duplicate')} title={`${t('marker.duplicate')} (Ctrl+D)`} onClick={() => duplicate(drawing, stroke)}>
        <IconDuplicate />
      </Button>
      <Button size="icon" variant="ghost" aria-label={t('marker.toFront')} title={t('marker.toFront')} onClick={() => reorder(drawing, stroke, 'front')}>
        <IconToFront />
      </Button>
      <Button size="icon" variant="ghost" aria-label={t('marker.toBack')} title={t('marker.toBack')} onClick={() => reorder(drawing, stroke, 'back')}>
        <IconToBack />
      </Button>
      <span className="slot-toolbar-sep" />
      <Button size="icon" variant="ghost" aria-label={t('marker.deleteStrokeHint')} title={t('marker.deleteStrokeHint')} onClick={() => remove(drawing, stroke)}>
        <IconTrash />
      </Button>
      <Button size="icon" variant="ghost" aria-label={t('marker.closeBar')} title={t('marker.closeBar')} onClick={() => select(null)}>
        <IconClose />
      </Button>
    </FloatingBar>
  )
}
