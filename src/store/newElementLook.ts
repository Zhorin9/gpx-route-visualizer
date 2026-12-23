import { FONTS_AND_EFFECTS, appliedTemplate, isStickerPiece, withProjectFonts, withTemplate } from './slices/templatesSlice'
import { usePreferences } from './preferences'
import { projectTextFont, textLevel } from '../utils/fontPairs'
import type { StyleTemplate, TextNode, Waypoint } from '../types'
import type { AppState } from './types'

// The style in use, with the person's own role fonts kept.
const templateForNew = (s: AppState): StyleTemplate | undefined => {
  const template = usePreferences.getState().styleNewElements ? appliedTemplate(s) : undefined
  return template && withProjectFonts(s, template)
}

export function styledText(s: AppState, node: TextNode): TextNode {
  const template = templateForNew(s)
  const fromTemplate = (template && withTemplate({ ...s, texts: [node] }, template, FONTS_AND_EFFECTS).texts?.[0]) || node
  // A body text follows the project's text font, which the person may have changed since the style went on.
  const styled = textLevel(fromTemplate) === 'text' ? { ...fromTemplate, fontFamily: projectTextFont(s), italic: false } : fromTemplate
  if (!isStickerPiece(styled)) return { ...styled, color: s.titleStyle.color }
  if (!template || !s.sticker || styled.icon) return styled
  return { ...styled, color: s.sticker.color, ...(styled.badge ? { badge: { ...styled.badge, color: s.sticker.color } } : null) }
}

export function styledWaypoint(s: AppState, node: Waypoint): Waypoint {
  const template = templateForNew(s)
  const styled = (template && withTemplate({ ...s, waypoints: [node] }, template, FONTS_AND_EFFECTS).waypoints?.[0]) || node
  return { ...styled, color: s.statsStyle.color }
}
