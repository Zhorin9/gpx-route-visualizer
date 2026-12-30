import type { BufferGeometry } from 'three'
import type { Grid, Land } from '../data/land'
import type { Sight } from '../data/sights'
import type { Standing } from '../scene/hiding'
import type { LightMode, LookId, SightChoice } from '../types'

type Rgb = readonly [number, number, number]

export interface LightRig {
  // Towards the sun.
  sun: Rgb
  sunLight: Rgb
  skyLight: Rgb
  // Half the sun's width: the softness of its shadows.
  softness: number
  floor: Rgb
  // The shadow's colour where there is no floor, as sRGB.
  shade: Rgb
  // Multiplies the colour of the walls.
  wall: number
  // How strongly lit windows shine; 0 by day.
  windows: number
  contrast: number
  saturation: number
  exposure: number
}

export interface RouteStyle {
  line: string
  edge: string
  shine: string
  // A flat strip of paper bent at its corners, lying on the wider `edge`; without it a round line.
  ribbon?: boolean
}

export interface BoardStyle {
  plate: string
  // The plate's side, seen under it.
  edge: string
  ink: string
  post: string
  postDark: string
  shade: string
}

export interface TagStyle {
  plate: string
  edge: string
  ink: string
  shade: string
}

// Colours by name, as #rrggbb. A name holds one colour or a list to choose from.
export type Palette = Record<string, string | readonly string[]>

export interface Paint {
  name: string
  // 0–1, which one of the list.
  pick: number
}

// The engine sets it on the ground.
export interface Prop extends Omit<Standing, 'y'> {
  kind: string
  // Stretches the form: width, height, depth.
  size: Rgb
  turn: number
  // The form's two main colours.
  paint: readonly [Paint, Paint]
  seed: number
  // Never makes way for the view of the ride.
  stays?: boolean
  sight?: Sight
}

// Land made of flat faces.
export interface Folded {
  // The same faces as heights, for whatever stands on them.
  heights: Grid<Float32Array>
  // Three corners of x, z and metres for each.
  corners: Float32Array
  // Four numbers for each face, handed on to `paintGround`.
  sheets: Float32Array
}

// Whether something this wide may stand there, or sail.
export type Room = (x: number, z: number, wide: number, afloat?: boolean) => boolean

// Everything that makes one way of drawing the land; the engine asks for nothing else.
export interface Look {
  id: LookId
  light: Record<LightMode, LightRig>
  palette: Record<LightMode, Palette>
  route: RouteStyle
  // The colour of paper clouds; soft ones without it.
  paperClouds?: Record<LightMode, string>
  boards: Record<LightMode, BoardStyle>
  tags: Record<LightMode, TagStyle>
  // GLSL: `vec3 paintGround(vec2 at, vec2 uv)`, the colour of the ground as sRGB. Lists of colours come as uniform arrays
  // named `c_<name>`, the land as `uCover`, `uWays` and `uStreams`, and its photo as `uPhoto` with `uTone`.
  // On folded land there is also the face's `vSheet`, and `vEdge`: how far each of its edges is.
  ground: { glsl: string; colours: readonly string[] }
  // Painted from the land's photo, which has to be there first.
  photo?: boolean
  // The land stands on a printed map, which has to be there first; on a table the camera keeps to the land, not to the sheet.
  sheet?: boolean
  // GLSL in place of the usual: `vec3 surface(inout vec3 n, inout vec3 glow)`, a linear colour.
  surfaces?: { ground: string; floor: string }
  // Heights of its own, as with woods that stand above the fields.
  heights?: (land: Land, much: { trees: number; sights: readonly SightChoice[] }) => Grid<Float32Array>
  // Smooth land without it.
  fold?: (land: Land) => Folded
  // How far each sheet of the walls sticks out under the one above, and where they end, as parts of the way down.
  ledges?: { out: number; ends: readonly number[] }
  // GLSL: `vec3 paintWall(vec3 p, float depth)`, a linear colour.
  wall: string
  // More colours for the forms, by name; see `FIRST_EXTRA`.
  extra: readonly string[]
  // Forms of size 1 standing on 0,0,0. See `Form` for how they are coloured.
  forms: Record<string, () => BufferGeometry>
  // Of the limbs and the hat of whoever rides along the route; few make it look folded.
  riderSides: number
  // For a look where not all of the land can be stood on; always the same one for the same land.
  room?: (land: Land) => Room
  // The same land must always give the same things in the same places; more of them never moves those already there.
  furnish: (land: Land, much?: { trees: number; houses: number; sights?: readonly SightChoice[] }) => Prop[]
  // Only the sights, as they stand among the rest.
  sights: (land: Land, choices?: readonly SightChoice[]) => Prop[]
}
