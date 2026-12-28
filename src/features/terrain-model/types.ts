export type LookId = 'kraina'
export type LightMode = 'day' | 'night'

export interface ModelSettings {
  look: LookId
  light: LightMode
  // 1 is the height chosen for the route.
  terrainHeight: number
  groundThickness: number
}

// Degrees; at zoom 1 the whole block is in the frame from every side.
export interface ModelView {
  yaw: number
  pitch: number
  zoom: number
  // How much of the ride is drawn, 0–1.
  progress: number
}

export const DEFAULT_SETTINGS: ModelSettings = { look: 'kraina', light: 'day', terrainHeight: 1, groundThickness: 1 }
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
