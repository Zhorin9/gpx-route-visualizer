export type LookId = 'real' | 'kraina' | 'origami' | 'table'
export type LightMode = 'day' | 'night'
// `sun` is for the day only.
export type Weather = 'none' | 'sun' | 'clouds'

// Who rides at the head of the line, instead of the dot.
export type RiderKind = 'walker' | 'bike' | 'car'

export interface Rider {
  kind: RiderKind
  // 1 the usual, 0 none.
  size: number
  // How long the whole ride takes: wheels and steps keep a pace the eye can follow.
  seconds: number
}

export interface ModelSettings {
  look: LookId
  light: LightMode
  weather: Weather
  // 1 is the height chosen for the route.
  terrainHeight: number
  groundThickness: number
  // 1 is as many as the land itself asks for, 0 none, 2 the most.
  trees: number
  houses: number
  // Degrees the sun is turned by.
  sun: number
  routeWidth: number
  // Those picked by hand; the rest is up to the look.
  sights: readonly SightChoice[]
  // Printed on the map under the land; without it the places of the ride are, and nothing when empty.
  title?: string
}

// What the person decided about one sight of the map, known by its name there and its place.
export interface SightChoice {
  name: string
  lat: number
  lon: number
  shown?: boolean
  labelled?: boolean
  text?: string
}

export interface Captions {
  choices: readonly SightChoice[]
  size: number
  // Already loaded, as with the boards.
  font: { family: string; weight: number }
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

// A part of the picture, 0–1 each way.
export interface Part {
  x: number
  y: number
  w: number
  h: number
}

// One moment of a film that ends with the view it is drawn with.
export interface FilmFrame {
  progress: number
  // 0 shows the whole block, 1 follows the ride from close by.
  near: number
  // The zoom from close by.
  closer: number
  // The camera follows the ride evened out over this much of it, each way.
  calm: number
  // What the camera follows is brought here, in parts of the picture.
  focus: { x: number; y: number }
  // Degrees still to turn before the last view, and at the very start.
  turned: number
  turn: number
  // 1 stands the whole block in the middle of the picture, 0 where the film ends.
  opening: number
  // Goes to 1 as the last view comes.
  home: number
  // The part not ridden yet is seen too.
  ahead: boolean
  // Size of the dot at the head of the line, 1 the usual, 0 none.
  dot: number
  rider?: Rider
  // Seconds since the ride reached each of the boards, and since it reached a share of its length; below 0 before.
  boards: readonly number[]
  since: (share: number) => number
  // The film's clock in seconds, for what drifts by itself; none where the camera stands all the time.
  clock?: { time: number; end: number; at: (time: number) => FilmFrame }
}

export const DEFAULT_SETTINGS: ModelSettings = { look: 'real', light: 'day', weather: 'none', terrainHeight: 1, groundThickness: 1, trees: 1, houses: 1, sun: 0, routeWidth: 1, sights: [] }
export const DEFAULT_VIEW: ModelView = { yaw: 335, pitch: 40, zoom: 1, progress: 1 }

export type ModelFailure = 'no-webgl2' | 'context-lost' | 'network'

export class TerrainModelError extends Error {
  readonly reason: ModelFailure

  constructor(reason: ModelFailure, options?: ErrorOptions) {
    super(`terrain model: ${reason}`, options)
    this.name = 'TerrainModelError'
    this.reason = reason
  }
}
