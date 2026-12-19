import type { DragEvent, ReactNode } from 'react'

const LAYER_DRAG_TYPE = 'application/x-tripcard-layer'
import { IconDuplicate, IconTrash } from '../icons'
import type { KeyFamily } from '../../core/canvas/registry'

export default function ElementRow({
  icon,
  label,
  meta,
  active,
  onClick,
  onDelete,
  deleteLabel,
  onDuplicate,
  duplicateLabel,
  layer,
  onDropLayer,
  extra,
  legend,
  family,
}: {
  icon: ReactNode
  label: string
  meta: string
  active: boolean
  onClick: () => void
  onDelete?: () => void
  deleteLabel?: string
  onDuplicate?: () => void
  duplicateLabel?: string
  layer?: string
  onDropLayer?: (dragged: string) => void
  // A small action of the row's own, beside its note.
  extra?: ReactNode
  // Drawn as a legend entry: the symbol in a key box, a dotted leader and this at the end (the layer's number).
  legend?: string
  // The legend key's colour, by kind (see KeyFamily).
  family?: KeyFamily
}) {
  const deletable = active && onDelete
  const duplicable = active && onDuplicate
  const drag = layer && onDropLayer
    ? {
        draggable: true,
        onDragStart: (e: DragEvent<HTMLDivElement>) => e.dataTransfer.setData(LAYER_DRAG_TYPE, layer),
        onDragOver: (e: DragEvent<HTMLDivElement>) => e.dataTransfer.types.includes(LAYER_DRAG_TYPE) && e.preventDefault(),
        onDrop: (e: DragEvent<HTMLDivElement>) => {
          const dragged = e.dataTransfer.getData(LAYER_DRAG_TYPE)
          if (dragged) onDropLayer(dragged)
        },
      }
    : null
  return (
    <div className="element-row-slot" {...drag}>
      <button
        type="button"
        role="option"
        aria-selected={active}
        className={[legend !== undefined ? 'legend-row' : 'item-list-item', 'element-row', active && 'active', deletable && 'has-delete', deletable && duplicable && 'has-two-actions', extra && !deletable && !duplicable && 'has-extra'].filter(Boolean).join(' ')}
        onClick={onClick}
      >
        {legend !== undefined ? (
          <>
            <span className="legend-key" data-family={family} aria-hidden="true">
              {icon}
            </span>
            <span className="element-row-label">{label}</span>
            <span className="visually-hidden">, {meta}</span>
            <span className="legend-leader" aria-hidden="true" />
            <span className="legend-no">{legend}</span>
          </>
        ) : (
          <>
            {icon}
            <span className="element-row-label">{label}</span>
            <span className="element-row-meta">{meta}</span>
          </>
        )}
      </button>
      {extra && !deletable && !duplicable && <div className="element-row-actions">{extra}</div>}
      {(deletable || duplicable) && (
        <div className="element-row-actions">
          {duplicable && (
            <button type="button" className="element-row-action" aria-label={duplicateLabel} title={`${duplicateLabel} (Ctrl+D)`} onClick={onDuplicate}>
              <IconDuplicate />
            </button>
          )}
          {deletable && (
            <button type="button" className="element-row-action element-row-delete" aria-label={deleteLabel} title={`${deleteLabel} (Del)`} onClick={onDelete}>
              <IconTrash />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
