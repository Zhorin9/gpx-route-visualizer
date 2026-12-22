import { INITIAL_DOCUMENT, pickDocument } from '../../store/document'
import type { DocumentState } from '../../store/types'
import { isDaysSlide } from '../../utils/series'
import { dayRows, pageRows, type TripSource } from '../days/model'
import type { GpxPoint, Photo, RouteSource, Slide } from '../../types'

// Bumped when a saved project can no longer be read; an older one is then refused, not half-restored.
export const PROJECT_VERSION = 1
export const PROJECT_FILE_FORMAT = 'tripcard-project'

// A photo as kept with the project: everything but the decoded image, which is a separate record (or gone).
export type PhotoRecord = Omit<Photo, 'image' | 'missing'>

export interface ProjectRecord {
  version: number
  id: string
  name: string
  savedAt: number
  doc: DocumentState
  activeSlide: number
  photos: PhotoRecord[]
  // Points of the route's files, by TrackPart.sourceKey: they live outside the document.
  tracks: Record<string, GpxPoint[]>
}

// What the start screen lists, kept apart from the record so listing doesn't read every project.
export interface ProjectMeta {
  id: string
  name: string
  savedAt: number
  mode: DocumentState['mode']
  photos: number
  // Photos whose file comes back with the project; the rest have to be added again.
  keptPhotos: number
  bytes: number
  thumb: string | null
}

export interface ProjectFile {
  format: typeof PROJECT_FILE_FORMAT
  version: number
  record: ProjectRecord
  // Photo files as data URLs, by photo id; absent ones have to be added again.
  files: Record<string, string>
}

type Source = DocumentState & { photos: Photo[]; activeSlide: number; trackCache: Record<string, GpxPoint[]> }

export function usedTracks(routeSource: RouteSource | null, cache: Record<string, GpxPoint[]>): Record<string, GpxPoint[]> {
  const tracks: Record<string, GpxPoint[]> = {}
  for (const part of routeSource?.parts ?? []) if (cache[part.sourceKey]) tracks[part.sourceKey] = cache[part.sourceKey]
  return tracks
}

export function projectRecord(s: Source, id: string, name: string, savedAt: number): ProjectRecord {
  return {
    version: PROJECT_VERSION,
    id,
    name,
    savedAt,
    doc: pickDocument(s),
    activeSlide: s.activeSlide,
    photos: s.photos.map(({ id, name, thumb, geo, source }) => ({ id, name, thumb, geo, source })),
    tracks: usedTracks(s.routeSource, s.trackCache),
  }
}

// Fields added since the record was saved take their defaults.
export function restoredDocument(record: ProjectRecord): DocumentState {
  // Only today's keys: a field a removed feature saved (like the old kicker line) is left behind.
  return pickDocument({ ...INITIAL_DOCUMENT, ...record.doc })
}

// The name a project goes by before the user gives it one.
export function projectTitle(doc: Pick<DocumentState, 'texts' | 'routeSource'>): string | null {
  return doc.texts.find((t) => t.role === 'title')?.text.trim() || doc.routeSource?.name || null
}

export function projectFileName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'tripcard'
  return `${safe}.tripcard.json`
}

export class ProjectFileError extends Error {
  constructor(readonly reason: 'notProject' | 'newer') {
    super(reason)
  }
}

const isImageData = (url: unknown): url is string => typeof url === 'string' && url.startsWith('data:image/')

export function parseProjectFile(text: string): ProjectFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ProjectFileError('notProject')
  }
  const file = data as Partial<ProjectFile> | null
  if (!file || file.format !== PROJECT_FILE_FORMAT || !file.record || typeof file.record !== 'object') throw new ProjectFileError('notProject')
  if (typeof file.version !== 'number' || file.version > PROJECT_VERSION || file.record.version > PROJECT_VERSION) throw new ProjectFileError('newer')
  const record = file.record
  if (!record.doc || !Array.isArray(record.photos)) throw new ProjectFileError('notProject')
  // Pictures come only as data inside the file: a link would make opening the file fetch from somewhere else.
  if (!record.photos.every((p) => isImageData(p?.thumb))) throw new ProjectFileError('notProject')
  const files = Object.fromEntries(Object.entries(file.files ?? {}).filter(([, url]) => isImageData(url)))
  return { format: PROJECT_FILE_FORMAT, version: file.version, record: { ...record, tracks: record.tracks ?? {} }, files }
}

type FileLike = Pick<Photo, 'name' | 'source'>

// The same file: its name and byte size; failing that, its name and pixel size (the same photo saved again).
function sameBytes(missing: FileLike, file: FileLike): boolean {
  return missing.name === file.name && !!missing.source && missing.source.bytes === file.source?.bytes
}

function samePicture(missing: FileLike, file: FileLike): boolean {
  if (missing.name !== file.name) return false
  const a = missing.source
  const b = file.source
  return !a || !b || (a.width === b.width && a.height === b.height)
}

// For each file, the missing photo it brings back, or null for a new one. A missing photo is taken once.
export function matchMissing(photos: Photo[], files: FileLike[]): (number | null)[] {
  const open = photos.filter((p) => p.missing)
  const result: (number | null)[] = files.map(() => null)
  for (const same of [sameBytes, samePicture]) {
    files.forEach((file, i) => {
      if (result[i] != null) return
      const at = open.findIndex((p) => same(p, file))
      if (at >= 0) result[i] = open.splice(at, 1)[0].id
    })
  }
  return result
}

export interface PhotoUsage {
  // 1-based, as the slide strip numbers them.
  slides: number[]
  // Names of the places the photo is pinned to.
  places: string[]
}

export function photoUsage(slides: Slide[], trip: TripSource): Map<number, PhotoUsage> {
  const usage = new Map<number, PhotoUsage>()
  const entry = (id: number) => {
    let u = usage.get(id)
    if (!u) usage.set(id, (u = { slides: [], places: [] }))
    return u
  }
  slides.forEach((slide, i) => {
    for (const a of Object.values(slide.slots)) {
      const u = entry(a.photoId)
      if (!u.slides.includes(i + 1)) u.slides.push(i + 1)
    }
    const bars = isDaysSlide(slide) && (slide.days?.layout ?? 'bars') === 'bars'
    for (const row of bars ? pageRows(dayRows(trip, slide.days), slide.days?.page) : []) {
      if (typeof row.picture !== 'number') continue
      const u = entry(row.picture)
      if (!u.slides.includes(i + 1)) u.slides.push(i + 1)
    }
  })
  for (const w of trip.waypoints) if (w.photoId != null) entry(w.photoId).places.push(w.text)
  return usage
}

// Photos shown somewhere in the project whose file has to be added again.
export function missingInUse(slides: Slide[], trip: TripSource): Photo[] {
  const usage = photoUsage(slides, trip)
  return trip.photos.filter((p) => p.missing && usage.has(p.id))
}
