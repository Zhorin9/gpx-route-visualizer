import { create } from 'zustand'

// How close the editor looks at the card. A view setting, not part of the document: no undo, no export.
// 1 shows the whole card in the viewport; above it the card grows and the viewport scrolls.
export const VIEW_ZOOM_STEP = 1.25
const MAX_ZOOM = 8
// The preview canvas is as large as the card is drawn: past this many pixels it gets slow to redraw.
const MAX_STAGE_PIXELS = 5_000_000

export interface ViewFocus {
  // A point of the card, in card pixels, that the viewport should centre on.
  x: number
  y: number
  // A box of the card (card pixels) to zoom to, centred on the point; leave out to keep the zoom.
  box?: { w: number; h: number }
}

interface ViewZoomState {
  zoom: number
  // Where on screen a zoom step should hold still (client pixels); null for the viewport's centre.
  pivot: { x: number; y: number } | null
  focus: ViewFocus | null
  // What the viewport shows now, for the controls: the card's scale on screen and the zoom it can reach.
  shownScale: number
  maxZoom: number
  publish: (shownScale: number, maxZoom: number) => void
  setZoom: (zoom: number, pivot?: { x: number; y: number } | null) => void
  focusOn: (focus: ViewFocus) => void
  clearFocus: () => void
}

export const useViewZoom = create<ViewZoomState>((set, get) => ({
  zoom: 1,
  pivot: null,
  focus: null,
  shownScale: 0,
  maxZoom: MAX_ZOOM,
  // The stored zoom is left alone: a viewport measured at zero for a moment (a layout switch) would otherwise lose it.
  // The frame shows min(zoom, maxZoom).
  publish: (shownScale, maxZoom) => set({ shownScale, maxZoom }),
  setZoom: (zoom, pivot = null) => set({ zoom: Math.min(clampZoom(zoom), Math.max(1, get().maxZoom)), pivot }),
  focusOn: (focus) => set({ focus }),
  clearFocus: () => set({ focus: null }),
}))

export function clampZoom(zoom: number): number {
  return Math.min(Math.max(zoom, 1), MAX_ZOOM)
}

// The largest zoom the card can take before its preview canvas gets too big.
export function maxViewZoom(fitScale: number, cardW: number, cardH: number): number {
  if (fitScale <= 0) return 1
  const largest = Math.sqrt(MAX_STAGE_PIXELS / (cardW * cardH))
  return Math.max(1, Math.min(MAX_ZOOM, largest / fitScale))
}
