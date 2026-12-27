export interface MoodPoint {
  id: number
  // The fraction of the way along the route, 0-1.
  at: number
  // 0 the worst, 1 the best.
  mood: number
  face: boolean
  note?: string
}

export type MoodWord = 'title' | 'caption'

export interface Mood {
  // Absent until the first change: until then the curve follows the route's shape.
  points?: MoodPoint[]
  // An empty word is filled in; hiding one keeps what was typed.
  title?: string
  caption?: string
  hide?: MoodWord[]
}

export const MAX_MOOD_POINTS = 12
export const MIN_MOOD_POINTS = 2
export const MAX_NOTE = 60
// No two points stand closer along the route; at this distance the line between them is almost upright.
export const MOOD_GAP = 0.03
// A face's width along the route and its height in mood, on the lowest chart (1:1), so a change of format covers none.
export const FACE_AT = 0.077
export const FACE_MOOD = 0.3
