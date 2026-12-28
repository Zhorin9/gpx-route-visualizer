import type { IconFinish, IconId } from './components/place/icons'
import type { StickerSettings } from './utils/sticker'
import type { PhotoLook } from './utils/photoLook'
import type { MapStickerLookFields } from './core/model/mapSticker'
import type { Mood } from './core/model/mood'
import type { TerrainScene } from './core/model/terrainModel'
import type { Scenery, SceneryText } from './core/model/scenery'
import type { TornSettings } from './core/torn/model'
import type { ReactNode } from 'react'
import type { Units } from './core/units'
import type { TKey } from './i18n'

export interface GpxPoint {
  lat: number
  lon: number
  ele: number
  // The file gave no height here and `ele` is a stand-in 0; absent where the height is real.
  noEle?: true
  // Epoch ms, parsed once on import.
  time: number | null
  // Heart rate in bpm, from the Garmin/Strava track point extension; absent when not recorded.
  hr?: number
}

export interface GpxTrack {
  name: string | null
  points: GpxPoint[]
}

export interface Stop {
  id: number
  name: string
  lat: number
  lon: number
  // A via point shapes the line but is not a named place.
  via: boolean
  // Seconds the animated line rests here; 1 s at a stop on the way and none at the end when unset.
  pause?: number
}

export type TravelModeId = 'plane' | 'train' | 'car' | 'bike' | 'foot' | 'ferry'

export type LineKind = 'road' | 'straight' | 'arc'

export type RouteOption = 'avoid_toll' | 'avoid_motorways' | 'avoid_unpaved'

// The first and last stops are the leg's ends.
export interface TravelPlan {
  mode: TravelModeId
  // Variant of the mode, e.g. the bike's road / trekking / mtb.
  profile?: string
  options?: RouteOption[]
  // The mode's own shape when unset.
  line?: LineKind
  // Seconds the animation takes to draw this leg.
  duration?: number
  stops: Stop[]
}

// A GPX file (a day) or a planned leg. Its points live in the track cache, outside the history.
export interface TrackPart {
  id: number
  name: string
  color: string
  dashed: boolean
  visible: boolean
  sourceKey: string
  // Absent for a GPX file.
  plan?: TravelPlan
  // false: the heights aren't the ground's (a flight, a straight line), so climbing doesn't count.
  groundElevation?: false
  estimatedTime?: true
  // The animation's own marker when absent.
  vehicle?: VehicleId
}

export type VehicleId = 'dot' | 'plane' | 'train' | 'car' | 'bike' | 'walker' | 'boat'

// In the document so undo covers loading and removing files; the joined track is derived (store/derived.ts).
export interface RouteSource {
  // The first file's track name.
  name: string | null
  parts: TrackPart[]
}

export interface RoutePart extends TrackPart {
  startIdx: number
  endIdx: number
}

// 0 = no markers, otherwise a marker every N km.
export type KmInterval = 0 | 10 | 25 | 50

export interface RangeStats {
  distanceKm: number
  elevationGainM: number
  // Elapsed time inside each day (nights between days don't count).
  durationMs: number
  // Elapsed time minus stops.
  movingMs: number
  // null when the file has no elevation.
  maxElevationM: number | null
  // A planned leg's times are estimated, so the time figures are approximate.
  estimatedTime?: boolean
}

export interface TrackDay {
  startIdx: number
  endIdx: number
  date: Date
}

export type SlideId = string

// Every element belongs to a slide, and its coordinates start at that slide's corner.
export interface TextNode {
  id: number
  slide: SlideId
  text: string
  x: number
  y: number
  fontSize: number
  fontFamily: string
  color: string
  bold: boolean
  italic: boolean
  letterSpacing: number
  rotation: number
  opacity: number
  outlineEnabled: boolean
  outlineColor: string
  outlineWidth: number
  shadowEnabled: boolean
  // In place of the soft shadow: a sharp copy underneath.
  hardShadow?: HardShadow
  // Letters on a curve; the text is laid out as one line.
  warp?: TextWarp
  // In a video the text is typed out letter by letter from the start of the texts' bar.
  typing?: TextTyping
  // Set: a shape under the text, outlined in ink, as a sticker badge.
  badge?: TextBadge
  // Set: an icon stands in for the text, fontSize wide.
  icon?: IconId
  // 'title': the track name, centred across the frame with the stats header a line below.
  role?: 'title'
  // 'text': set in the project's text font; unset, a heading in the title font (every text before the two levels).
  level?: 'text'
  uppercase?: boolean
  // How the lines of a multi-line text line up with each other; left when unset.
  align?: TextAlign
  // `color` stays as the fallback when the photo is gone.
  photoFill?: PhotoFill
}

export type TextAlign = 'left' | 'center' | 'right'

export interface PhotoFill {
  photoId: number
  // 1: the photo just covers the text's box.
  zoom: number
  // Point of the photo (0–1) at the centre of the text's box.
  x: number
  y: number
}

export interface HardShadow {
  dx: number
  dy: number
  color: string
}

export type BadgeShape = 'burst' | 'star' | 'circle' | 'ribbon'

export interface TextBadge {
  shape: BadgeShape
  // The shape's fill; a sticker style paints it in its colour.
  color: string
}

export interface TextWarp {
  kind: 'wave' | 'arc' | 'bulge'
  amount: number
  length?: number
}

interface TextTyping {
  // Characters a second.
  cps: number
}

interface TextOutline {
  color: string
  width: number
}

// What a style does to the glyphs of every text, beyond font and colour.
interface TextEffect {
  outline?: TextOutline
  hardShadow?: HardShadow
  // The title only.
  warp?: TextWarp
  typing?: TextTyping
}

export interface TitleStyle {
  // The heading font: the title and every text without a level.
  fontFamily: string
  // The font of texts at the 'text' level; unset, the stats header's font.
  textFont?: string
  color: string
  italic: boolean
  uppercase: boolean
}

export type WaypointKind = 'point' | 'pass' | 'peak' | 'lodging' | 'icon'

export interface Waypoint {
  id: number
  kind: WaypointKind
  // Fractional index into the full track, so the label stays on the route
  // when the aspect ratio or visible range changes.
  trackPos: number
  // Label offset from the anchor, in stage pixels.
  dx: number
  dy: number
  text: string
  fontFamily: string
  fontSize: number
  color: string
  // Unset: on.
  shadowEnabled?: boolean
  // Unset: on.
  leaderEnabled?: boolean
  photoId?: number
  // Offsets are fractions of the photo's box, so the crop survives a change of marker or size. Unset: centred.
  photoCrop?: Pick<SlotAssignment, 'zoom' | 'offsetX' | 'offsetY'>
  // The planner's stop this label names; it follows the stop when the trip changes.
  stopId?: number
  // Kind 'icon' only.
  icon?: IconId
  // The icon stands at the end of the leader, where the name would be; a plain dot marks the place.
  iconAsLabel?: boolean
  // Unset: DEFAULT_ICON_SIZE.
  iconSize?: number
  // This place's own photo marker: only the fields that differ from the shared pointStyle. Unset: as all the others.
  look?: Partial<PointStyle>
  // Put on the route by "pin photos to the route": by the photo's time (moves when the camera's clock is set) or its GPS.
  // Moving the dot or swapping the photo by hand takes it off.
  pinnedBy?: 'time' | 'gps'
  // The film's stop at this place's photo, where it differs from the others. `seconds` is kept while it is off.
  filmStop?: { off?: true; seconds?: number }
}

// 'label': no photo, the name alone over a rule.
export type PhotoMarker = 'polaroid' | 'circle' | 'square' | 'film' | 'label'

export interface PointStyle {
  marker: PhotoMarker
  size: 'S' | 'M' | 'L'
  // Degrees. Unset: the marker's own (a polaroid leans -3°, a frame and a film stand straight).
  tilt?: number
}

export type RouteShape = 'natural' | 'schematic'

export interface RouteStyle {
  color: string
  coreWidth: number
  glowEnabled: boolean
  glowWidth: number
  glowBlur: number
  // The colour last picked on purpose (a style, a photo's theme, by hand); the automatic contrast doesn't change it.
  styleColor?: string
  // null = the line's own colour.
  glowColor: string | null
  glowOpacity: number
  remainingVisible: boolean
  remainingDashed: boolean
  remainingOpacity: number
  remainingColor: string
  remainingWidth: number
  shape: RouteShape
  dashed: boolean
  dotted: boolean
  // 0-100, higher = more simplified.
  schematicSimplify: number
  // A dark line under the route and its copy shifted aside, as on a sticker.
  casing?: RouteCasing
  // Drawn by hand: how much the pen trembles (0.5–2), as on the sketch map, on any background.
  pen?: number
  // A twisted thread between two pins; unset, it comes with the paper mountains, and as a chain stitch with the embroidery.
  thread?: boolean
  // A second, thinner and fainter stroke beside the line, as a pen goes over it twice.
  echo?: RouteEcho
}

export interface RouteEcho {
  // Share of the line's width.
  width: number
  opacity: number
  dx: number
  dy: number
}

export interface RouteCasing {
  // Added to the line's width, half on each side.
  width: number
  color: string
  dx: number
  dy: number
}

export type StylePreset = 'flat' | 'neon'

// Look only: a template never touches photos, routes or the text people typed.
export interface StyleTemplate {
  id: string
  name: string
  desc: TKey
  // One font per role: headings (title and texts), body texts, figures (stats header) and notes (place labels).
  // `text` is absent from older templates: body texts then take the figures' font.
  fonts: { title: string; text?: string; data: string; note: string }
  titleItalic?: boolean
  titleUppercase?: boolean
  statsStyle: Partial<StatsStyle>
  textColor: string
  titleColor?: string
  route: Partial<RouteStyle>
  frame: CollageStyle['frame']
  gradient: GradientStyle
  layoutKey: LayoutKey
  // Absent from templates saved before photos could sit on the route.
  pointStyle?: PointStyle
  // The map's colours come from the template's background and text.
  // scaleBar: the bar's variant only; a template never turns the bar on. Absent: segment.
  map?: { styleId?: string; hillshade?: boolean; labels?: boolean; scaleBar?: 'segment' | 'checker' | 'ticks' }
  // Applied with the effects part; absent ones clear what an earlier style left.
  titleEffect?: TextEffect
  statsEffect?: TextEffect
  iconFinish?: IconFinish
  // Only the sticker styles carry one; any other style turns it off.
  sticker?: StickerSettings
  photoLook?: PhotoLook
  // The start day and time in a corner; applied with the effects.
  stamp?: boolean
  // The route as a map sticker, in these colours; applied with the route.
  mapSticker?: MapStickerLookFields
  mapStickerUnderPhoto?: boolean
  // Saved templates have a group of their own.
  group?: TemplateGroup
  custom?: boolean
}

export type TemplateGroup = 'basic' | 'natural' | 'retro' | 'dark' | 'sticker' | 'poster'

export interface TemplateParts {
  fonts: boolean
  route: boolean
  frame: boolean
  colors: boolean
  layout: boolean
  points: boolean
  effects: boolean
  photo: boolean
}

export interface RouteTransform {
  x: number
  y: number
  scaleX: number
  scaleY: number
  rotation: number
}

export type StatKey = 'day' | 'distance' | 'elevation' | 'time' | 'movingTime' | 'avgSpeed' | 'maxElevation'

// row: values side by side in one line; columns: equal columns across the frame, label above each value;
// grid: two columns that wrap; hero: one figure large, the others small under it.
export type StatsArrangement = 'row' | 'columns' | 'grid' | 'hero'

export interface StatsStyle {
  arrangement: StatsArrangement
  // Columns only: spread over the whole frame, or sized to their content with `spacing` between.
  stretch: boolean
  labels: boolean
  dividers: boolean
  fontFamily: string
  color: string
  fontSize: number
  spacing: number
  rotation: number
  shadow: boolean
  hardShadow?: HardShadow
  outline?: TextOutline
  // Hero arrangement only.
  heroKey: StatKey
  heroSecondary: boolean
}

export interface StatsContent {
  dayLabel: string
  visible: Record<StatKey, boolean>
  // Every key appears once.
  order: StatKey[]
  units: Units
  overrides: Record<Exclude<StatKey, 'day'>, string>
  distancePrecision: number
  elevationRoundTo: number
}

export interface Offset {
  dx: number
  dy: number
}

export interface StatsLayout {
  chipOffsets: Partial<Record<StatKey, Offset>>
}

// Top-left corner of a canvas element; null = default placement for the current aspect ratio.
export interface ElementPlacement {
  // The first slide when unset.
  slide?: SlideId
  x: number | null
  y: number | null
}

// Key of an element in the canvas element registry ('stats', 'elevationProfile', ...).
export type ElementKind = string

export interface StatChip {
  key: StatKey
  text: string
  // Caption and bare value used by the column layout.
  label: string
  value: string
}

export type LayoutKey = 'g0' | 'g1' | 'g2h' | 'g2v' | 'g2v1h' | 'g22' | 'g1b2s' | 'g2s1b' | 'g3h' | 'g3v' | 'g4v' | 'g23' | 'g1b3s' | 'g3s1b' | 'w1b2s' | 'w1p' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7' | 'c8' | 'c9' | 'c10' | 'c11' | 'c2n' | 'c3n' | 'c8n' | 'c4b' | 'c5b' | 'c6b' | 'c7b' | 'c9b' | 'c10b' | 'n1' | 'n2' | 'n3' | 'n4' | 'n5' | 'n6' | 'n7' | 'n8' | 'n1b' | 'n2b' | 'n3b' | 'n4b' | 'n5b' | 'n6b' | 'n7b' | 'n8b' | 't1' | 't2' | 't3'

export type LayoutGroup = 'grid' | 'creative' | 'torn'

export interface Photo {
  id: number
  name: string
  image: HTMLCanvasElement
  // Small data URL for the photo tape and layout thumbnails.
  thumb: string
  // From EXIF; matches the photo to a place on the route.
  geo?: PhotoGeo
  // The file as it was on disk, before it was scaled down to fit the editor.
  source?: PhotoSource
  // Only the thumbnail came back with a saved project: `image` is that thumbnail, until the file is added again.
  missing?: boolean
}

export interface PhotoSource {
  width: number
  height: number
  bytes: number
  // Epoch ms, from the file.
  modified: number
}

export interface PhotoGeo {
  lat?: number
  lon?: number
  // Epoch ms. EXIF keeps the camera's wall clock; without an offset tag it is read as local time.
  time?: number
  // Make and model from EXIF ("FUJIFILM X-T30"): the project's clock offsets are kept per camera. Unset: unknown camera.
  camera?: string
}

// fill: covers the slot, centred; fit: the whole photo over a blurred copy; manual: covers it,
// dragged and zoomed by hand.
export type SlotCrop = 'fill' | 'fit' | 'manual'

export interface SlotAssignment {
  photoId: number
  zoom: number
  offsetX: number
  offsetY: number
  // Unset: the collage-wide fit decides.
  crop?: SlotCrop
}

// photos: a layout of photos (one photo is Zdjęcie, more a Kolaż); profile and summary are drawn
// from the route. The first slide is always the editor's own frame, whatever its kind.
export type SlideKind = 'photos' | 'profile' | 'summary'

export type MiniMap = 'off' | 'corner' | 'large'

export interface SlideOverlays {
  miniMap: MiniMap
  // "km 62 · 1 840 m" from the photo's place on the route.
  marker: boolean
}

export type SummaryStyle = 'figures' | 'receipt' | 'hero' | 'days'

export type DaysLayout = 'bars' | 'board' | 'stamps'
export type StampShape = 'circle' | 'hexagon' | 'triangle' | 'oval' | 'rect'
export type DateFormat = 'date' | 'weekday' | 'number'

// Only what the user changed; an absent field follows the route, the photos and the places.
export interface DayEdit {
  // YYYY-MM-DD, never a timestamp: a day must not move with the time zone.
  date?: string
  name?: string
  // Empty: left off the slide.
  from?: string
  to?: string
  // Metric; null: left off the slide.
  km?: number | null
  gain?: number | null
  // A photo's id, or the route's shape in its place.
  picture?: number | 'route'
  // Offsets are fractions of the picture's box, so the crop survives another format.
  crop?: Pick<SlotAssignment, 'zoom' | 'offsetX' | 'offsetY'>
  hidden?: boolean
  // The name on the board and on the stamp.
  short?: string
  stamp?: StampShape
  stampText?: string
}

// A day without a route: a rest or a transfer.
export interface ExtraDay {
  key: string
  // Given when it was added; moves with the trip's first day, unlike a date typed in (DayEdit.date).
  date?: string
}

// Colours of the lettering picked by hand: the title, the text of the days, their dates and the ink of the stamps.
export type DaysInks = Partial<Record<'title' | 'text' | 'dates' | 'stamps', string>>

export interface DaysPoster {
  layout?: DaysLayout
  title?: string
  band?: string
  // The line over the title.
  note?: string
  // Stamps: the user's own line in the totals.
  closing?: string
  fonts?: 'style' | 'poster'
  // Each layout has its own: what reads on light cards vanishes on a board's dark tiles.
  inks?: Partial<Record<DaysLayout, DaysInks>>
  dateFormat?: DateFormat
  firstDate?: string
  hide?: ('profile' | 'places' | 'gain')[]
  // By the day's key, not its row number, so another file doesn't move a name to another day.
  edits?: Record<string, DayEdit>
  extra?: ExtraDay[]
  // Which seven days this slide shows, from 0; the slides of one trip share everything else.
  page?: number
  // The same on every slide of a trip too long for one; a copied slide is a trip of its own.
  trip?: number
}

export type HeroAlign = 'left' | 'center'

export type ReceiptFont = 'mono' | 'project'

export interface ReceiptLine {
  label: string
  value: string
}

export type SummaryFigure = 'distance' | 'moving' | 'duration' | 'gain' | 'avgSpeed' | 'highest' | 'climb' | 'days'

// How large a summary's figures are; many of them shrink further to fit.
export type FigureSize = 'small' | 'medium' | 'large'

// style: the project's paper; photo: this or another slide's photo, blurred and darkened.
export interface SlideBackground {
  source: 'style' | 'color' | 'photo'
  color: string
  // Whose photo: this slide's own (null) or another slide's, by index.
  fromSlide: number | null
  // 0-100: 0 is a sharp photo.
  blur: number
  // 0-100: how much the photo is darkened.
  dim: number
}

export interface SlideLook {
  paper: string
  ink: string
  accent: string
  font: string
  // A ready-made colour set, whose other roles are picked by hand; changing a colour drops it.
  preset?: string
}

export type OwnLook = Omit<SlideLook, 'font'> & { font?: string }

interface SlideBase {
  id: SlideId
  layoutKey: LayoutKey
  slots: Record<number, SlotAssignment>
  // Left out of the export and of the numbers on the map.
  skipped?: boolean
  // A further page of days with no day left on it: left out too, but by itself (watchBlankPages).
  blank?: boolean
  background?: SlideBackground
  // A style exception: the project's look doesn't reach this slide.
  // Without a font of its own the slide keeps to the project's.
  ownLook?: OwnLook
  // An exception to the project's wrapper: this slide keeps its content full-bleed.
  wrapperOff?: boolean
}

// A slide without a kind is a plain photo slide.
export interface PhotoSlide extends SlideBase {
  kind?: 'photos'
  overlays?: SlideOverlays
  // A place on the route set by hand (track index); otherwise the first photo's EXIF decides.
  place?: number
  // This slide's own background, frame or spacing in place of the project's.
  collageOverride?: SlideCollageOverride
  // How the paper is torn in a torn layout; kept while another layout is on.
  torn?: TornSettings
}

export interface ProfileSlide extends SlideBase {
  kind: 'profile'
  // The steepest climb drawn over the line.
  climb?: boolean
  // A chart, the route as mountains in a look of the slide's own, or how the day felt drawn over the profile.
  profileStyle?: 'chart' | 'scenery' | 'mood' | 'terrain'
  scenery?: Partial<Scenery>
  sceneryText?: SceneryText
  mood?: Mood
  terrain?: Partial<TerrainScene>
}

export interface SummarySlide extends SlideBase {
  kind: 'summary'
  // figures: big numbers; receipt: the same numbers printed as a till receipt; hero: one huge number; days: the trip day by day.
  summaryStyle?: SummaryStyle
  // The figures shown and the question to the audience.
  figures?: SummaryFigure[]
  figureSize?: FigureSize
  question?: string
  days?: DaysPoster
  // Hero: a figure from the route, or a number typed in (`heroValue` and `heroUnit`), which needs no route.
  heroFigure?: SummaryFigure | 'custom'
  heroValue?: string
  heroUnit?: string
  // Hero: the line over the number (empty means the figure's name) and the one under it.
  heroLabel?: string
  heroCaption?: string
  heroAlign?: HeroAlign
  // Receipt: take the numbers from the stats header (its visible chips, in its order) instead of `figures`.
  receiptFromStats?: boolean
  // Receipt: extra lines under the numbers (at most RECEIPT_MAX_LINES are drawn).
  receiptLines?: ReceiptLine[]
  // Receipt: the closing figure; empty means the default word.
  receiptTotal?: string
  receiptFont?: ReceiptFont
  // Receipt: the heading line; empty means the place, date and start time from the route.
  receiptHead?: string
}

export type DataSlide = ProfileSlide | SummarySlide

export type Slide = PhotoSlide | DataSlide

// Shrinks every slide's content without changing it; a postmark is stamped over the content instead.
export type WrapperId = 'none' | 'postcard' | 'stamp' | 'postmark' | 'ticket' | 'album'

export type WrapperField = 'title' | 'place' | 'from' | 'to' | 'date' | 'note'

export interface Wrapper {
  id: WrapperId
  // Filled from the route when a wrapper is picked (only where empty), then edited in Teksty.
  fields: Record<WrapperField, string>
  // The postmark's centre in fractions of the slide, and whether it goes on every slide or the first.
  postmark: { x: number; y: number; all: boolean }
}

// panorama: one photo stretched over the whole ribbon; slides: every slide has its own layout.
// panorama: one wide photo across the slides; ribbon: the slides side by side over one map and route, each with its own photos;
// slides: a series of separate pictures.
export type CarouselKind = 'panorama' | 'ribbon' | 'slides'

export type FrameKind = 'equal' | 'polaroid'

interface FrameStyle {
  enabled: boolean
  color: string
  thickness: number
  style: FrameKind
}

export interface GradientStyle {
  from: string
  to: string
  // CSS convention: 180 runs top to bottom.
  angle: number
  // Film grain strength, 0-100.
  grain: number
  // Dithers the blend so the gradient shows no banding.
  smooth: boolean
  // Fine lines over the background in the text colour; absent = none.
  pattern?: BackgroundPattern
}

export type BackgroundPattern = 'none' | 'grid' | 'contours'

// transparent: nothing behind the photos (a PNG to lay over a photo in Instagram);
// color / gradient / map / scenery / terrain: the whole frame is filled, so the file can also be a JPG.
export type BackgroundKind = 'transparent' | 'color' | 'gradient' | 'map' | 'scenery' | 'terrain'

export interface CollageStyle {
  gap: number
  margin: number
  bgColor: string
  bgKind: BackgroundKind
  gradient: GradientStyle
  // Text and route flip between dark and light when the gradient does.
  autoContrast: boolean
  frame: FrameStyle
  fit: 'cover' | 'contain'
  // The route as mountains (kind scenery); absent until first picked.
  scenery?: Partial<Scenery>
  // The land in 3D filling the first slide (kind terrain); absent until first picked.
  terrain?: Partial<TerrainScene>
}

// Background a photo slide can have instead of the project's; a map, the mountains and the land stay shared, so they're not an option here.
export type SlideBgKind = Exclude<BackgroundKind, 'map' | 'scenery' | 'terrain'>

export interface SlideBackgroundOverride {
  bgKind: SlideBgKind
  bgColor: string
  gradient: GradientStyle
}

// A photo slide's exception to the project's collage style; each part absent = the project's value.
export interface SlideCollageOverride {
  background?: SlideBackgroundOverride
  frame?: FrameStyle
  spacing?: { gap: number; margin: number }
}

export type AspectKey = '9:16' | '4:5' | '1:1' | '16:9'

export type TextPlace = Pick<TextNode, 'slide' | 'x' | 'y'>

export interface FormatLayout {
  texts: Record<number, TextPlace>
  elements: Record<ElementKind, ElementPlacement>
  route: RouteTransform
}

// What the user placed by hand in one format; everything else follows the source format.
export interface FormatOverrides {
  texts: Record<number, TextPlace>
  elements: Record<ElementKind, ElementPlacement>
  route?: RouteTransform
}

export type ExportFormat = 'png' | 'jpg'

// The side panel's tabs; 'route' is Mapa, 'days' shows only on a slide of the trip day by day.
export type PanelTab = 'days' | 'route' | 'media' | 'texts' | 'style' | 'animation'
// Anything with sub-tabs features can add pages to: a tab, or the export window.
export type TabKey = PanelTab | 'export'

// A project with a map (GPX files and planned trips mix freely) or a collage of photos alone,
// which never gets a route or a map.
export type ProjectMode = 'map' | 'collage'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  icon?: ReactNode
  group?: string
  disabled?: boolean
}

export type Selection =
  | { kind: 'text' | 'waypoint'; id: number }
  | { kind: 'element'; element: ElementKind }
  | { kind: 'slot'; slide: number; index: number }

export interface RouteRange {
  start: number
  end: number
}
