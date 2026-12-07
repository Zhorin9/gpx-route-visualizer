import type { ComponentType } from 'react'

// Height of the elevation strip under the sheet; the canvas viewport keeps this much room for it.
export const SHEET_STRIP_HEIGHT = 44

// A feature may swap the strip for a taller tool of its own while it is in use (the sections'
// cross-section); the strip itself stays decoration. Set at start-up.
interface SheetTool {
  useActive: () => boolean
  height: number
  Component: ComponentType
}

const NO_TOOL: SheetTool = { useActive: () => false, height: SHEET_STRIP_HEIGHT, Component: () => null }
export let sheetTool = NO_TOOL

export function provideSheetTool(tool: SheetTool) {
  sheetTool = tool
}

// How much room the bottom of the sheet takes right now.
export function useSheetStripHeight(): number {
  return sheetTool.useActive() ? sheetTool.height : SHEET_STRIP_HEIGHT
}
