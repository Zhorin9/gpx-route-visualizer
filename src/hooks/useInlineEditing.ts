import useMediaQuery, { PHONE_QUERY } from './useMediaQuery'
import { usePreferences } from '../store/preferences'

// Tall enough that a row's settings opened under it still leave the list in sight: scrolling is then quicker than
// going into a view of their own and back.
export const TALL_WINDOW = '(min-height: 900px)'

// Whether a picked thing's settings open under its row in the list (true) or take the whole tab (false).
export default function useInlineEditing(): boolean {
  const placement = usePreferences((p) => p.editorPlacement)
  const tall = useMediaQuery(TALL_WINDOW)
  // A phone's sheet is narrow and short whatever the screen says: there a view of its own reads better.
  const phone = useMediaQuery(PHONE_QUERY)
  return placement === 'inline' || (placement === 'auto' && tall && !phone)
}
