import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { IconArrowLeft, IconChevron, IconDuplicate, IconTrash } from '../icons'
import { useAppStore } from '../../store/useAppStore'
import './Legend.css'

// One picked thing taking the whole tab (a text in Teksty, a photo's frame in Zdjęcia): a bar back to the list
// with the thing's own actions, then a line saying what and where it is, then its specimen or name.

export function FocusBar({
  backLabel,
  backTitle,
  onDuplicate,
  onDelete,
  deleteLabel,
  deleteTitle,
  inline = false,
  onBack,
  children,
}: {
  backLabel: string
  backTitle: string
  onDuplicate?: () => void
  onDelete?: () => void
  deleteLabel?: string
  // In place of "label (Del)", where the action needs a word more ("the photo stays in the library").
  deleteTitle?: string
  // Opened under its row in the list: the way out folds it away instead of going back.
  inline?: boolean
  // For a thing that is not the selection.
  onBack?: () => void
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const select = useAppStore((s) => s.select)
  const duplicateLabel = t('elementExport.duplicate')
  return (
    <div className="focus-bar">
      {inline ? (
        <button type="button" className="focus-back focus-fold" title={`${t('focus.foldTitle')} (Esc)`} onClick={() => select(null)}>
          <IconChevron />
          <span>{t('focus.fold')}</span>
        </button>
      ) : (
        <button type="button" className="focus-back" title={`${backTitle} (Esc)`} onClick={onBack ?? (() => select(null))}>
          <IconArrowLeft />
          <span>{backLabel}</span>
        </button>
      )}
      <div className="focus-actions">
        {children}
        {onDuplicate && (
          <button type="button" className="element-row-action" aria-label={duplicateLabel} title={`${duplicateLabel} (Ctrl+D)`} onClick={onDuplicate}>
            <IconDuplicate />
          </button>
        )}
        {onDelete && (
          <button type="button" className="element-row-action element-row-delete" aria-label={deleteLabel} title={deleteTitle ?? `${deleteLabel} (Del)`} onClick={onDelete}>
            <IconTrash />
          </button>
        )}
      </div>
    </div>
  )
}

export function FocusHead({ meta, children }: { meta: string; children: ReactNode }) {
  return (
    <div className="focus-head">
      <p className="focus-meta">{meta}</p>
      {children}
    </div>
  )
}

// A few contour lines across a swatch of map paper, as on the sheet under the card.
export function Contours() {
  return (
    <svg className="specimen-contours" viewBox="0 0 300 88" preserveAspectRatio="none" aria-hidden="true">
      <path d="M-10 72 C60 42 120 92 190 57 S290 22 320 42" />
      <path d="M-10 84 C70 57 130 102 200 70 S290 40 320 58" />
      <path d="M-10 58 C50 28 110 76 180 44 S285 6 320 26" />
      <path d="M176 -6 C206 20 258 18 320 6" />
    </svg>
  )
}
