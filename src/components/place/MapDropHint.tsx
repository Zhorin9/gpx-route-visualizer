import { useTranslation } from 'react-i18next'
import { intoBox } from '../../utils/wrappers'
import type { ContentBox } from '../../utils/wrappers/box'
import type { MapDropTarget } from './mapDrop'

// While a photo is dragged over the map: the place whose photo it would replace, or a ghost dot where
// a new place would go. An HTML overlay, so it can never reach an exported image.
export default function MapDropHint({ target, box, w, h, left, previewScale }: { target: MapDropTarget; box: ContentBox | null; w: number; h: number; left: number; previewScale: number }) {
  const { t } = useTranslation()
  const scale = box ? box.w / w : 1
  const toStage = (x: number, y: number) => (box ? intoBox(box, w, h, x, y) : { x, y })
  if (target.kind === 'route') {
    const at = toStage(target.at.x, target.at.y)
    return (
      <div className="map-drop-dot" style={{ left: (at.x - left) * previewScale, top: at.y * previewScale }}>
        <span>{t('canvasStage.dropNewPlace')}</span>
      </div>
    )
  }
  const b = target.box
  const c = toStage(b.x + b.w / 2, b.y + b.h / 2)
  const bw = b.w * scale * previewScale
  const bh = b.h * scale * previewScale
  return (
    <div
      className="drop-slot map-drop-place"
      style={{ left: (c.x - left) * previewScale - bw / 2, top: c.y * previewScale - bh / 2, width: bw, height: bh, transform: box?.rotation ? `rotate(${box.rotation}deg)` : undefined }}
    >
      {t('canvasStage.dropSwapPhoto')}
    </div>
  )
}
