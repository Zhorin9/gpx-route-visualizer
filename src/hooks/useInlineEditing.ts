import { useEffect, useState } from 'react'
import useMediaQuery, { PHONE_QUERY } from './useMediaQuery'
import { usePreferences } from '../store/preferences'

// Tall enough that a row's settings opened under it still leave the list in sight: scrolling is then quicker than
// going into a view of their own and back.
export const TALL_WINDOW = '(min-height: 900px)'

const typing = () => document.activeElement?.matches('input, textarea, [contenteditable="true"]') ?? false

// A tablet's keyboard shortens the window. Changing the view then would take away the very field being typed in.
function useTallWindow(): boolean {
  const [tall, setTall] = useState(() => window.matchMedia(TALL_WINDOW).matches)
  useEffect(() => {
    const list = window.matchMedia(TALL_WINDOW)
    const onChange = () => {
      if (!typing()) setTall(list.matches)
    }
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }, [])
  return tall
}

// Whether a picked thing's settings open under its row in the list (true) or take the whole tab (false).
export default function useInlineEditing(): boolean {
  const placement = usePreferences((p) => p.editorPlacement)
  const tall = useTallWindow()
  // A phone's sheet is narrow and short whatever the screen says: there a view of its own reads better.
  const phone = useMediaQuery(PHONE_QUERY)
  return placement === 'inline' || (placement === 'auto' && tall && !phone)
}
