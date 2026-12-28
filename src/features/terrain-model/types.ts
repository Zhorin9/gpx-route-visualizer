export type LookId = 'kraina'
export type LightMode = 'day' | 'night'

export interface ModelSettings {
  look: LookId
  light: LightMode
  // 1 is the height chosen for the route.
  terrainHeight: number
  groundThickness: number
  // 1 is as many as the land itself asks for, 0 none, 2 the most.
  trees: number
  houses: number
  // Degrees the sun is turned by.
  sun: number
  routeWidth: number
}

// Something to read at a place of the ride: a name, a photo or both.
export interface Board {
  lat: number
  lon: number
  name?: string
  // Already loaded by whoever asks for the picture.
  font: { family: string; weight: number }
  // The part shown: a zoom over covering the frame, and a shift in parts of it.
  photo?: { image: CanvasImageSource; width: number; height: number; zoom: number; offsetX: number; offsetY: number }
}

// Degrees; at zoom 1 the whole block is in the frame from every side.
export interface ModelView {
  yaw: number
  pitch: number
  zoom: number
  // How far the block stands off the picture's middle, in parts of its width and height; right and down.
  x?: number
  y?: number
  // How much of the ride is drawn, 0–1.
  progress: number
}

export const DEFAULT_SETTINGS: ModelSettings = { look: 'kraina', light: 'day', terrainHeight: 1, groundThickness: 1, trees: 1, houses: 1, sun: 0, routeWidth: 1 }
export const DEFAULT_VIEW: ModelView = { yaw: 137, pitch: 40, zoom: 1, progress: 1 }

export type ModelFailure = 'no-webgl2' | 'context-lost' | 'network'

export class TerrainModelError extends Error {
  readonly reason: ModelFailure

  constructor(reason: ModelFailure, options?: ErrorOptions) {
    super(`terrain model: ${reason}`, options)
    this.name = 'TerrainModelError'
    this.reason = reason
  }
}
