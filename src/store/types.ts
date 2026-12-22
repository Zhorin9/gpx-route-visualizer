import type { StickerSettings } from '../utils/sticker'
import type { TKey } from '../i18n'
import type { PhotoLook } from '../utils/photoLook'
import type { MapSticker, MapStickerSettings } from '../features/map-sticker/model'
import type { ArrowNode } from '../features/annotation-arrow/model'
import type { MarkerDrawing, MarkerStroke, PenSettings } from '../features/marker/model'
import type { ChatSticker } from '../features/chat-sticker/model'
import type { BoardingPass } from '../features/boarding/model'
import type { TrackSection } from '../features/sections/model'
import type { WeatherSettings } from '../features/weather/model'
import type { IconFinish } from '../components/place/icons'
import type { TextKind } from './textKinds'
import type {
  AspectKey,
  CarouselKind,
  FormatLayout,
  FormatOverrides,
  CollageStyle,
  ElementKind,
  ElementPlacement,
  GradientStyle,
  LayoutKey,
  Photo,
  ProjectMode,
  Slide,
  SlideBackgroundOverride,
  SlideCollageOverride,
  SlideKind,
  SlotAssignment,
  SlotCrop,
  GpxPoint,
  Offset,
  KmInterval,
  RouteSource,
  RouteRange,
  RouteStyle,
  RouteTransform,
  Selection,
  StatKey,
  StatsContent,
  StatsLayout,
  StatsStyle,
  StylePreset,
  StyleTemplate,
  TemplateParts,
  PanelTab,
  TabKey,
  TextNode,
  TrackPart,
  TitleStyle,
  Waypoint,
  PointStyle,
  Wrapper,
  WrapperId,
} from '../types'

import type { LoadedPhoto } from './slices/mediaSlice'
import type { ApplyChoice } from '../utils/series'
import type { PhotoTheme } from '../utils/photoPalette'
import type { AnimationSlice } from '../features/animation/store'
import type { AnimationSettings } from '../features/animation/types'
import type { CameraSlice } from '../features/camera/store'
import type { CameraSettings } from '../features/camera/model/camera'
import type { MapSlice } from '../features/map/store'
import type { MapSettings } from '../features/map/types'
import type { DataColorSlice } from '../features/data-color/store'
import type { DataColorSettings } from '../features/data-color/types'
import type { ProfileSlice } from '../features/elevation-profile/store'
import type { ProfileSettings } from '../features/elevation-profile/types'
import type { TravelSlice } from '../features/travel/store'
import type { StoryTemplateId } from '../utils/storyTemplates'
import type { CameraClocks } from '../utils/photoClock'

export type DaysField = 'title' | 'band' | 'note' | 'closing'

export interface PhotoRequest {
  slide: number
  index: number
  // Skip the library and open the file dialog.
  disk?: boolean
}

// Everything undo/redo covers — the user's composition, not UI chrome.
export interface PhotoPin {
  photoId: number
  trackPos: number
  pinnedBy: 'time' | 'gps'
}

export interface DocumentState {
  aspectKey: AspectKey
  routeStyle: RouteStyle
  routeSource: RouteSource | null
  routeTransform: RouteTransform
  range: RouteRange
  progress: number
  statsStyle: StatsStyle
  titleStyle: TitleStyle
  statsContent: StatsContent
  statsLayout: StatsLayout
  placements: Record<ElementKind, ElementPlacement>
  texts: TextNode[]
  waypoints: Waypoint[]
  pointStyle: PointStyle
  slides: Slide[]
  // Slides after the first while a format without a carousel is open; they come back with one.
  parkedSlides: Slide[]
  collage: CollageStyle
  carouselKind: CarouselKind
  kmInterval: KmInterval
  // Reference layout in the source format while another format is open.
  sourceLayout: FormatLayout | null
  layoutOverrides: Partial<Record<AspectKey, FormatOverrides>>
  dimOpacity: number
  profile: ProfileSettings
  dataColor: DataColorSettings
  animation: AnimationSettings
  camera: CameraSettings
  map: MapSettings
  wrapper: Wrapper
  // null until chosen on the start screen.
  mode: ProjectMode | null
  // The template applied last, to tell whether the look has changed since.
  templateId: string | null
  iconFinish: IconFinish
  // Set by the sticker styles: one colour for their elements, in place of each element's own.
  sticker: StickerSettings | null
  photoLook: PhotoLook
  // The route's start day and time in a corner, as a camera stamps a frame.
  stamp: boolean
  stampTime: number | null
  // The weather sticker: its look and the values typed by hand; the fetched ones are not here.
  weather: WeatherSettings
  // A short line over the title; its words stay when a style hides it.
  mapStickers: MapSticker[]
  // Hand-drawn arrows between a caption and what it names; frame coordinates, as texts have.
  arrows: ArrowNode[]
  // Freehand drawings, at most one per slide; their points are frame coordinates too.
  markers: MarkerDrawing[]
  chatStickers: ChatSticker[]
  boardingPasses: BoardingPass[]
  // Stretches picked out on the route (climbs, a gravel road), on whole-track indices.
  sections: TrackSection[]
  layerOrder: string[]
  // Per camera, ms added to its photos' EXIF time (time zone, a clock running late).
  cameraClocks: CameraClocks
}

// undo and redo are the history's own; anything else brings its handler.
export type ToastAction = 'undo' | 'redo' | { label: string; run: () => void }

export interface Toast {
  id: number
  message: string
  action?: ToastAction
  error?: boolean
}

export type SheetMapMode = 'off' | 'dim' | 'full'
// Where a picked thing's settings open: in its own view, under its row in the list, or by the window's height.
export type EditorPlacement = 'auto' | 'inline' | 'focus'

export interface UiSlice {
  // A map project opens on Mapa, on the page it was started from (the trip planner for places).
  startProject: (mode: ProjectMode, page?: string) => void
  // Switches the type of an open project as one undo step; a collage drops the route and its places.
  changeMode: (mode: ProjectMode) => void
  activeTab: PanelTab
  // Open page inside a tab that has sub-tabs (Mapa → Profil); the first page when unset.
  subTabs: Partial<Record<TabKey, string>>
  previewBackdrop: string
  // The map of the route's area under the preview: never exported.
  sheetMap: SheetMapMode
  setSheetMap: (mode: SheetMapMode) => void
  editorPlacement: EditorPlacement
  setEditorPlacement: (placement: EditorPlacement) => void
  selection: Selection | null
  // Drawing with the marker on a slide: the pointer draws on the card. Outside the history.
  // A font picked before the slide has a drawing waits here for the first stroke.
  markerMode: { slide: number; font?: string } | null
  // The pen in hand, kept between sessions.
  pen: PenSettings
  // The stroke picked within a selected drawing.
  markerStroke: { drawing: number; stroke: number } | null
  startMarker: (slide?: number) => void
  endMarker: () => void
  setMarkerModeFont: (font: string) => void
  setPen: (patch: Partial<PenSettings>) => void
  selectMarkerStroke: (drawing: number, stroke: number | null) => void
  addingWaypoint: boolean
  routeEditable: boolean
  showSafeZones: boolean
  wholeCarousel: boolean
  // Layout under the pointer in the picker — previewed on the frame before it's applied.
  previewLayoutKey: LayoutKey | null
  // Slide that layout picks and new elements go to (clamped on read, since undo can drop slides).
  activeSlide: number
  // Slot waiting for a photo: the canvas asks, a file picker answers.
  // A slot asking for a photo: from the library first when it has any, or straight from disk.
  photoRequest: PhotoRequest | null
  toast: Toast | null
  // Bumped whenever a web font finishes loading, so text gets re-measured.
  fontsVersion: number
  // Files are rendered format by format; the canvas is covered meanwhile.
  exporting: boolean
  // What the middle of the editor shows in a tab that has its own workspace: that workspace or the frame.
  centerView: 'map' | 'frame'
  setCenterView: (view: 'map' | 'frame') => void
  setExporting: (value: boolean) => void
  setActiveTab: (tab: PanelTab) => void
  // The day open in Dni, by its key; null: the list.
  openDay: string | null
  // A field of Dni → Wygląd to put the cursor in, after a click on it on the slide.
  daysField: DaysField | null
  // The tab to go back to when the slide with the days is left.
  tabBeforeDays: PanelTab
  // The last tab the panel turned to by itself, following the slide; a new object each time.
  followedTab: { tab: PanelTab } | null
  // The user chose another tab on that slide, so coming back doesn't open Dni again.
  leftDaysTab: boolean
  setOpenDay: (key: string | null) => void
  showDay: (slide: number, key: string) => void
  showDaysField: (slide: number, field: DaysField | null) => void
  setSubTab: (tab: TabKey, page: string) => void
  setPreviewBackdrop: (value: string) => void
  select: (selection: Selection | null) => void
  setAddingWaypoint: (value: boolean) => void
  setRouteEditable: (value: boolean) => void
  setShowSafeZones: (value: boolean) => void
  setWholeCarousel: (value: boolean) => void
  setPreviewLayout: (key: LayoutKey | null) => void
  setActiveSlide: (index: number) => void
  requestPhoto: (target: PhotoRequest | null) => void
  showToast: (message: string, action?: ToastAction, error?: boolean) => void
  dismissToast: () => void
  bumpFontsVersion: () => void
}

export interface RouteSourceSlice {
  // Parsed points of every file loaded in this session, by TrackPart.sourceKey. Outside the
  // history (like the photo library), so undo can bring back a file that was replaced.
  trackCache: Record<string, GpxPoint[]>
  gpxError: string
  // `append` adds the file as another day.
  loadGpxFile: (file: File, append?: boolean) => Promise<void>
  updatePart: (id: number, patch: Partial<Pick<TrackPart, 'color' | 'dashed' | 'visible' | 'vehicle'>>) => void
  removePart: (id: number) => void
}

export interface MediaSlice {
  photos: Photo[]
  photoError: string
  setAspectKey: (key: AspectKey) => void
  resetFormatLayout: () => void
  // Adds photos to the library; with a target they replace that slot, otherwise they fill empty slots in order.
  // A slot gets the first photo, a place (waypoint id) gets it pinned instead of filling slots.
  loadPhotoFiles: (files: File[], target?: { slide: number; index: number } | { waypoint: number } | { trackPos: number }) => Promise<void>
  assignPhoto: (slide: number, index: number, photoId: number) => void
  // Puts a library photo in the selected slot, else the first empty one.
  placePhoto: (photoId: number) => void
  // Also empties every slot that showed it.
  removePhoto: (photoId: number) => void
  clearSlot: (slide: number, index: number) => void
  updateSlot: (slide: number, index: number, patch: Partial<Omit<SlotAssignment, 'photoId'>>) => void
  resetSlotCrop: (slide: number, index: number) => void
  // How one slot's photo is cropped, or with no target every placed photo's.
  setCrop: (crop: SlotCrop, target: { slide: number; index: number } | null) => void
  setLayout: (slide: number, key: LayoutKey) => void
  // Same frames with or without the backdrop under them; photos keep their frames.
  setSlideBackdrop: (slide: number, on: boolean) => void
  setCarousel: (on: boolean) => void
  setCarouselKind: (kind: CarouselKind) => void
  setSlideCount: (count: number) => void
  updateCollage: (patch: Partial<Omit<CollageStyle, 'frame'>>) => void
  updateFrame: (patch: Partial<CollageStyle['frame']>) => void
  updateBackground: (patch: Partial<Pick<CollageStyle, 'bgKind' | 'bgColor' | 'autoContrast' | 'scenery'>> & { gradient?: Partial<GradientStyle> }) => void
  // A photo slide's exception: switching a part on copies the project's current values into it; off removes it.
  setSlideOverride: (index: number, part: keyof SlideCollageOverride, on: boolean) => void
  updateSlideBackground: (index: number, patch: Partial<Omit<SlideBackgroundOverride, 'gradient'>> & { gradient?: Partial<GradientStyle> }) => void
  updateSlideFrame: (index: number, patch: Partial<CollageStyle['frame']>) => void
  updateSlideSpacing: (index: number, patch: Partial<{ gap: number; margin: number }>) => void
  // Drops every part of this slide's exception at once.
  clearSlideOverride: (index: number) => void
  // Copies this slide's exception (all parts, or none) to every other photo slide.
  applySlideOverrideToPhotoSlides: (from: number) => void
  addCaption: (slide: number, index: number) => void
  setDimOpacity: (value: number) => void
}

// The carousel as a series: typed slides added, copied, moved, skipped and removed one by one.
export type AddedSlide = SlideKind | 'collage' | 'scenery'

export interface SeriesSlice {
  // Photos read for "Dodaj zdjęcia jako slajdy", waiting for the dialog's answer.
  photoImport: LoadedPhoto[] | null
  // After the selected slide (before a closing summary); switches to a carousel when needed.
  addSeriesSlide: (kind: AddedSlide) => void
  duplicateSlide: (index: number) => void
  removeSlide: (index: number) => void
  moveSlide: (from: number, to: number) => void
  toggleSkipSlide: (index: number) => void
  updateSlide: (index: number, patch: Partial<Slide>) => void
  // Changes a slide of the days together with the slides that carry the rest of them.
  updateDays: (index: number, step: string, change: (slide: Slide) => Pick<Partial<Slide>, 'days' | 'ownLook' | 'background'>) => void
  addRestOfDays: (index: number, pages: number) => void
  // Copies the chosen overlays (and crop) of one photo slide to the others, in one undo step.
  applyToPhotoSlides: (from: number, choice: ApplyChoice) => void
  // Gives the other slides of the same kind this slide's background; their own looks stay.
  applyBackgroundToKind: (from: number) => void
  importPhotoSlides: (files: File[]) => Promise<void>
  // One slide per photo, ordered along the route, or as picked without matching.
  confirmPhotoSlides: (byRoute: boolean) => void
  cancelPhotoSlides: () => void
  // Replaces the slides after the frame with a story template's, in one undo step; returns the photos left in the pool.
  applyStoryTemplate: (id: StoryTemplateId) => number
}

export interface RouteSlice {
  updateRouteStyle: (patch: Partial<RouteStyle>) => void
  applyStylePreset: (preset: StylePreset) => void
  setRouteTransform: (transform: RouteTransform) => void
  resetRouteTransform: () => void
  setRange: (range: RouteRange) => void
  setProgress: (value: number) => void
  selectDay: (dayIndex: number) => void
  setKmInterval: (value: KmInterval) => void
  // Clipped to the day it starts in; null when the list is full or the range is empty.
  addSection: (startIdx: number, endIdx: number, init?: Partial<Omit<TrackSection, 'id'>>) => number | null
  updateSection: (id: number, patch: Partial<Omit<TrackSection, 'id'>>) => void
  removeSection: (id: number) => void
}

export interface StatsSlice {
  updateStatsStyle: (patch: Partial<StatsStyle>) => void
  updateStatsContent: (patch: Partial<Omit<StatsContent, 'visible' | 'overrides'>>) => void
  setStatVisible: (key: StatKey, visible: boolean) => void
  moveStat: (key: StatKey, toIndex: number) => void
  setStatOverride: (key: keyof StatsContent['overrides'], value: string) => void
  setChipOffset: (key: StatKey, offset: Offset) => void
  resetStatsLayout: () => void
}

export interface ElementsSlice {
  setIconFinish: (finish: IconFinish) => void
  updateSticker: (patch: Partial<StickerSettings>) => void
  updatePhotoLook: (patch: Partial<PhotoLook>) => void
  setStamp: (on: boolean) => void
  setStampTime: (time: number | null) => void
  updateWeather: (patch: Partial<WeatherSettings>) => void
  addMapSticker: () => string
  duplicateMapSticker: (id: number) => void
  removeMapSticker: (id: number) => void
  updateMapSticker: (id: number, patch: Partial<MapStickerSettings>) => void
  setLayerOrder: (keys: string[]) => void
  arrangeMapStickers: (layout: Pick<DocumentState, 'mapStickers' | 'placements' | 'layerOrder'>) => void
  // Starts on the slide in view, from the middle of the frame down and to the right.
  addArrow: () => string
  // A copy 40 px right and down, selected.
  duplicateArrow: (id: number) => void
  removeArrow: (id: number) => void
  updateArrow: (id: number, patch: Partial<ArrowNode>) => void
  // An arrow from a caption to the middle of its slide; null if there is no such caption.
  addArrowFromText: (id: number) => string | null
  // A stroke on the given slide's drawing (made with its first stroke), one undo step; the drawing's id.
  addMarkerStroke: (slide: number, stroke: Omit<MarkerStroke, 'id' | 'font'>) => number
  updateMarkerStroke: (drawing: number, stroke: number, patch: Partial<Pick<MarkerStroke, 'pen' | 'color' | 'size'>>) => void
  moveMarkerStroke: (drawing: number, stroke: number, dx: number, dy: number) => void
  // Within the drawing only: the drawing is one layer.
  reorderMarkerStroke: (drawing: number, stroke: number, to: 'front' | 'back') => void
  // A copy 30 px right and down, selected.
  duplicateMarkerStroke: (drawing: number, stroke: number) => void
  // The drawing goes with its last stroke.
  removeMarkerStroke: (drawing: number, stroke: number) => void
  // The drawing's font and the handwritten texts of its slide (not the title), in one step.
  setMarkerFont: (drawing: number, font: string) => void
  setMarkerLinked: (drawing: number, linked: boolean) => void
  removeMarker: (drawing: number) => void
  // Starts with a question and two answers, on the slide in view.
  addChatSticker: () => string
  duplicateChatSticker: (id: number) => void
  removeChatSticker: (id: number) => void
  updateChatSticker: (id: number, patch: Partial<ChatSticker>) => void
  addBoardingPass: () => string
  duplicateBoardingPass: (id: number) => void
  removeBoardingPass: (id: number) => void
  updateBoardingPass: (id: number, patch: Partial<BoardingPass>) => void
  // Besides a plain text: a loose icon, a badge or a text bent over an icon; all move and turn like a text.
  addText: (kind?: TextKind) => number
  updateText: (id: number, patch: Partial<TextNode>) => void
  deleteText: (id: number) => void
  // A copy 24 px right and down on the same slide, selected; a title's copy is a plain text. Null if there is no such text.
  duplicateText: (id: number) => number | null
  addWaypoint: (trackPos: number) => number
  // A place at that point of the track showing the photo, selected; one undo step.
  addPhotoWaypoint: (trackPos: number, photoId: number) => number
  // Start, finish and the halfway distance as places, in one step.
  addRouteCaptions: () => void
  // New label offsets from a layout of the places (labels moved apart), in one undo step.
  spreadWaypointLabels: (layout: (waypoints: Waypoint[]) => Map<number, { dx: number; dy: number }>) => void
  // New places for photos matched to the route, then the labels laid out by `layout`, all in one undo step.
  pinPhotoWaypoints: (pins: PhotoPin[], layout?: (waypoints: Waypoint[]) => Map<number, { dx: number; dy: number }>) => void
  // Sets a camera's clock (ms added to its EXIF times; 0 clears it); places pinned by time follow.
  setCameraClock: (camera: string, offset: number) => void
  updateWaypoint: (id: number, patch: Partial<Waypoint>) => void
  // Along the route, kept to the visible range; a place moved by hand lets go of its planner stop.
  moveWaypoint: (id: number, trackPos: number) => void
  // By a distance along the route (km, negative backwards).
  stepWaypoint: (id: number, deltaKm: number) => void
  updatePointStyle: (patch: Partial<PointStyle>) => void
  // This place's own look; a field equal to the shared one is dropped (see withLook).
  updatePointLook: (id: number, patch: Partial<PointStyle>) => void
  // This place's look becomes the shared one and every place's exception goes, in one step.
  setSharedPointLook: (id: number) => void
  // "As the others": the place's exception goes.
  resetPointLook: (id: number) => void
  // A different lean for each place with a photo, as if tossed on a table; each click a new toss.
  scatterPointTilts: () => void
  deleteWaypoint: (id: number) => void
  applyGlobalFont: (family: string) => void
  // The heading and body-text fonts of the whole project; each text follows the one of its level.
  setProjectFonts: (fonts: { heading?: string; text?: string }) => void
  setPlacement: (kind: ElementKind, placement: ElementPlacement) => void
  deleteSelection: () => void
  nudgeSelection: (dx: number, dy: number) => void
}

interface TemplatePreview {
  template: StyleTemplate
  // The document from before the preview; going back restores it.
  base: DocumentState
}

export interface TemplatesSlice {
  customTemplates: StyleTemplate[]
  // Preferences: the parts "Tylko…" applies, the last used and the favourite template ids.
  templateParts: TemplateParts
  styleNewElements: boolean
  recentTemplates: string[]
  favoriteTemplates: string[]
  // Outside the history: a template shown on the frame until applied or dropped.
  templatePreview: TemplatePreview | null
  // On a collage of photos alone: whether a template brings its layout ('auto': when it holds every photo) and photo look.
  photoOnlyParts: { layout: boolean | 'auto'; photo: boolean }
  applyTemplate: (template: StyleTemplate, parts: TemplateParts) => void
  previewTemplate: (template: StyleTemplate) => void
  endPreview: () => void
  // The previewed template as one undo step: on Zastosuj, and before anything else done meanwhile.
  keepPreview: () => void
  setTemplateParts: (parts: TemplateParts) => void
  setStyleNewElements: (on: boolean) => void
  applyStyleEverywhere: () => void
  // The heading and text fonts back to those of the style in use.
  restoreStyleFonts: () => void
  toggleFavoriteTemplate: (id: string) => void
  // The colours proposed from the photos, as one undo step; afterwards they are plain style values.
  applyPhotoTheme: (theme: PhotoTheme, step?: string) => void
  /** Every text on the card in one colour: headings, notes, places and the stats; a palette map follows it. */
  setTextColor: (color: string) => void
  // Empty fields are filled from the route.
  // postmark: where the stamp lands, when it is picked.
  setWrapper: (id: WrapperId, postmark?: { x: number; y: number }) => void
  updateWrapper: (patch: { fields?: Partial<Wrapper['fields']>; postmark?: Partial<Wrapper['postmark']> }) => void
  saveTemplate: (name: string) => void
  deleteTemplate: (id: string) => void
}

interface HistoryEntry {
  doc: DocumentState
  label: TKey
}

export interface HistorySlice {
  past: HistoryEntry[]
  future: HistoryEntry[]
  // A live preview outside the history: endDraft(true) keeps it as one undo step, endDraft(false) restores the start.
  startDraft: () => void
  endDraft: (keep: boolean) => void
  undo: () => void
  redo: () => void
}

export type AppState = DocumentState &
  UiSlice &
  MediaSlice &
  SeriesSlice &
  RouteSourceSlice &
  RouteSlice &
  StatsSlice &
  ElementsSlice &
  TemplatesSlice &
  HistorySlice &
  ProfileSlice &
  DataColorSlice &
  AnimationSlice &
  CameraSlice &
  MapSlice &
  TravelSlice

export type SetState = (partial: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void
export type GetState = () => AppState
// Records an undo step (coalescing repeats of the same `key`), then applies the update.
export type Commit = (key: string, update: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void

export interface SliceContext {
  set: SetState
  get: GetState
  commit: Commit
  resetHistory: () => void
}
