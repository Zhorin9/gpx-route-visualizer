import { describe, expect, it } from 'vitest'
import { DEFAULT_TERRAIN_SETTINGS } from '../../core/model/terrainModel'
import { INITIAL_DOCUMENT } from '../../store/document'
import type { TripSource } from '../days/model'
import type { DaysPoster, Photo, Slide, Waypoint } from '../../types'
import { PROJECT_VERSION, ProjectFileError, missingInUse, parseProjectFile, photoUsage, projectFileName, projectRecord, restoredDocument, usedTracks } from './model'
import { matchMissing } from '../../utils/matchMissing'

const source = (bytes: number, width = 4000, height = 3000) => ({ width, height, bytes, modified: 0 })
const photo = (id: number, name: string, extra: Partial<Photo> = {}): Photo => ({ id, name, image: null as unknown as HTMLCanvasElement, thumb: 'data:', ...extra })
const slide = (slots: Record<number, number>): Slide => ({
  id: 'a',
  layoutKey: 'g1',
  slots: Object.fromEntries(Object.entries(slots).map(([i, photoId]) => [i, { photoId, zoom: 1, offsetX: 0, offsetY: 0 }])),
})
const place = (id: number, text: string, photoId?: number) => ({ id, text, photoId }) as Waypoint

describe('matchMissing', () => {
  it('brings back a missing photo by name and size, each only once', () => {
    const photos = [photo(1, 'a.jpg', { missing: true, source: source(100) }), photo(2, 'a.jpg', { missing: true, source: source(200) }), photo(3, 'b.jpg')]
    const files = [
      { name: 'a.jpg', source: source(200) },
      { name: 'a.jpg', source: source(100) },
      { name: 'a.jpg', source: source(100) },
      { name: 'b.jpg', source: source(5) },
    ]
    expect(matchMissing(photos, files)).toEqual([2, 1, null, null])
  })

  it('takes the pixel size when the byte size differs (the same photo exported again)', () => {
    const photos = [photo(1, 'a.jpg', { missing: true, source: source(100, 6000, 4000) })]
    expect(matchMissing(photos, [{ name: 'a.jpg', source: source(900, 6000, 4000) }])).toEqual([1])
    expect(matchMissing(photos, [{ name: 'a.jpg', source: source(900, 600, 400) }])).toEqual([null])
  })
})

const trip = (over: Partial<TripSource> = {}): TripSource => ({ route: null, parts: [], trackDays: [], waypoints: [], photos: [], clocks: {}, title: '', ...over })

describe('photoUsage', () => {
  it('counts the photos the days show by themselves, only in the bars', () => {
    const photos = [photo(1, 'a', { missing: true, geo: { time: new Date(2026, 5, 12, 9).getTime() } }), photo(2, 'b', { missing: true })]
    const days = (extra: Partial<DaysPoster> = {}): Slide => ({ ...slide({}), kind: 'summary', summaryStyle: 'days', days: { extra: [{ key: 'x1', date: '2026-06-12' }, { key: 'x2' }], edits: { x2: { picture: 2, hidden: true } }, ...extra } })
    const ids = (s: Slide) => missingInUse([slide({}), s], trip({ photos })).map((p) => p.id)
    expect(ids(days())).toEqual([1])
    expect(ids(days({ edits: { x2: { picture: 2 } } }))).toEqual([1, 2])
    expect(ids(days({ layout: 'board' }))).toEqual([])
    expect(ids(days({ page: 1 }))).toEqual([])
  })

  it('lists the slides (1-based) and places each photo is in', () => {
    const usage = photoUsage([slide({ 0: 1, 1: 2 }), slide({ 0: 1 }), slide({})], trip({ waypoints: [place(1, 'Rysy', 2), place(2, 'Hala')] }))
    expect(usage.get(1)).toEqual({ slides: [1, 2], places: [] })
    expect(usage.get(2)).toEqual({ slides: [1], places: ['Rysy'] })
    expect(usage.has(3)).toBe(false)
  })

  it('counts only missing photos that are shown somewhere', () => {
    const photos = [photo(1, 'a', { missing: true }), photo(2, 'b', { missing: true }), photo(3, 'c')]
    expect(missingInUse([slide({ 0: 1, 1: 3 })], trip({ photos })).map((p) => p.id)).toEqual([1])
  })
})

const pt = (lat: number) => ({ lat, lon: 0, ele: 0, time: null })

describe('project record', () => {
  const state = () => ({
    ...INITIAL_DOCUMENT,
    mode: 'collage' as const,
    activeSlide: 0,
    photos: [photo(7, 'x.jpg', { source: source(1), image: {} as HTMLCanvasElement, missing: true })],
    trackCache: {},
  })

  it('keeps the document and photo details, never the decoded image', () => {
    const record = projectRecord(state(), 'p1', 'Tatry', 42)
    expect(record).toMatchObject({ version: PROJECT_VERSION, id: 'p1', name: 'Tatry', savedAt: 42 })
    expect(record.photos).toEqual([{ id: 7, name: 'x.jpg', thumb: 'data:', geo: undefined, source: source(1) }])
    expect(record.doc.mode).toBe('collage')
    expect(() => structuredClone(record)).not.toThrow()
    expect(JSON.parse(JSON.stringify(record))).toEqual(JSON.parse(JSON.stringify(record)))
  })

  it("keeps only the route files' points the route uses", () => {
    const routeSource = { name: 'r', parts: [{ sourceKey: 'a' }, { sourceKey: 'gone' }] } as never
    expect(usedTracks(routeSource, { a: [pt(1)], b: [pt(2)] })).toEqual({ a: [pt(1)] })
    expect(usedTracks(null, { a: [pt(1)] })).toEqual({})
  })

  it('fills fields a newer version added', () => {
    const doc = { ...INITIAL_DOCUMENT } as Partial<typeof INITIAL_DOCUMENT>
    delete doc.sections
    const restored = restoredDocument({ ...projectRecord(state(), 'p', 'n', 0), doc: doc as typeof INITIAL_DOCUMENT })
    expect(restored.sections).toEqual([])
  })

  it('opens a project saved before the marker, and keeps a drawing through a save', () => {
    const doc = { ...INITIAL_DOCUMENT } as Partial<typeof INITIAL_DOCUMENT>
    delete doc.markers
    expect(restoredDocument({ ...projectRecord(state(), 'p', 'n', 0), doc: doc as typeof INITIAL_DOCUMENT }).markers).toEqual([])
    const markers = [{ id: 1, slide: 'first', font: 'Kalam', linked: true, strokes: [{ id: 1, pen: 'crayon' as const, color: '#f5c518', size: 1.4, font: 'Kalam', points: [[10.5, 20, 0.5], [30, 40.2, 0.62]] as [number, number, number][] }] }]
    const record = projectRecord({ ...state(), markers }, 'p', 'n', 0)
    expect(restoredDocument(JSON.parse(JSON.stringify(record))).markers).toEqual(markers)
  })

  it("keeps a place's own look and lean through a save, and opens an older place without one", () => {
    const own = { ...place(1, 'Rysy', 7), look: { marker: 'polaroid' as const, size: 'L' as const, tilt: 8 } }
    const record = projectRecord({ ...state(), waypoints: [own, place(2, 'Hala')], pointStyle: { marker: 'circle', size: 'S', tilt: -4 } }, 'p', 'n', 0)
    const restored = restoredDocument(JSON.parse(JSON.stringify(record)))
    expect(restored.waypoints[0].look).toEqual({ marker: 'polaroid', size: 'L', tilt: 8 })
    expect(restored.waypoints[1].look).toBeUndefined()
    expect(restored.pointStyle).toEqual({ marker: 'circle', size: 'S', tilt: -4 })
  })

  it('keeps camera clocks, cameras and pinned places through a save, and opens older projects without them', () => {
    const waypoints = [{ ...place(1, '', 7), pinnedBy: 'time' as const }]
    const photos = [photo(7, 'x.jpg', { geo: { time: 1, camera: 'FUJIFILM X-T30' } })]
    const record = JSON.parse(JSON.stringify(projectRecord({ ...state(), photos, waypoints, cameraClocks: { 'FUJIFILM X-T30': 10_680_000 } }, 'p', 'n', 0)))
    const restored = restoredDocument(record)
    expect(restored.cameraClocks).toEqual({ 'FUJIFILM X-T30': 10_680_000 })
    expect(restored.waypoints[0].pinnedBy).toBe('time')
    expect(record.photos[0].geo.camera).toBe('FUJIFILM X-T30')
    const old = { ...INITIAL_DOCUMENT } as Partial<typeof INITIAL_DOCUMENT>
    delete old.cameraClocks
    expect(restoredDocument({ ...projectRecord(state(), 'p', 'n', 0), doc: old as typeof INITIAL_DOCUMENT }).cameraClocks).toEqual({})
  })
})

describe('project file', () => {
  const file = (patch: object = {}) => JSON.stringify({ format: 'tripcard-project', version: PROJECT_VERSION, record: { version: PROJECT_VERSION, doc: INITIAL_DOCUMENT, photos: [] }, ...patch })

  it('reads a project file and fills what it may lack', () => {
    const parsed = parseProjectFile(file())
    expect(parsed.files).toEqual({})
    expect(parsed.record.tracks).toEqual({})
  })

  it('refuses anything else, and files from another version', () => {
    const reason = (text: string) => {
      try {
        parseProjectFile(text)
      } catch (e) {
        return e instanceof ProjectFileError ? e.reason : 'other'
      }
    }
    expect(reason('not json')).toBe('notProject')
    expect(reason('{"format":"gpx"}')).toBe('notProject')
    expect(reason(file({ version: 99 }))).toBe('newer')
    expect(reason(file({ version: 1 }))).toBe('older')
  })

  it('takes pictures only as data in the file, never as links', () => {
    const photo = (thumb: string) => ({ id: 1, name: 'a.jpg', thumb })
    const withPhoto = (thumb: string, files: object) =>
      JSON.stringify({ format: 'tripcard-project', version: PROJECT_VERSION, record: { version: PROJECT_VERSION, doc: INITIAL_DOCUMENT, photos: [photo(thumb)] }, files })
    expect(() => parseProjectFile(withPhoto('https://example.com/t.jpg', {}))).toThrow(ProjectFileError)
    const parsed = parseProjectFile(withPhoto('data:image/jpeg;base64,AA', { 1: 'https://example.com/p.jpg', 2: 'data:image/webp;base64,AA' }))
    expect(parsed.files).toEqual({ 2: 'data:image/webp;base64,AA' })
  })

  it('names the file after the project, safely', () => {
    expect(projectFileName('Tatry: dzień 1/2')).toBe('Tatry dzień 1 2.tripcard.json')
    expect(projectFileName('  ')).toBe('tripcard.tripcard.json')
  })
})

describe('terrain models in a saved project', () => {
  it('come back as settings alone, and an older project opens without them', () => {
    const model = { id: 1, slide: 'first', x: 0, y: 200, width: 1080, settings: DEFAULT_TERRAIN_SETTINGS, view: { yaw: 20, pitch: 35, zoom: 1.5 }, routeOutside: false }
    const record = projectRecord({ ...INITIAL_DOCUMENT, terrainModels: [model], photos: [], activeSlide: 0, trackCache: {} }, 'p', 'Trip', 1)
    const saved = JSON.stringify(record)
    expect(saved).not.toContain('data:')
    expect(restoredDocument(JSON.parse(saved)).terrainModels).toEqual([model])
    const { terrainModels: _gone, ...older } = record.doc
    expect(restoredDocument({ ...record, doc: older as typeof record.doc }).terrainModels).toEqual([])
  })
})

describe('boarding passes in a saved project', () => {
  it('come back with the project, and an older project without any reads as none', () => {
    const pass = { id: 1, slide: 'first', x: 0, y: 0, width: 820, rotation: -2.5, partId: 3, variant: 'plane' as const, fields: { from: '', to: '', fromCode: 'KRK', toCode: 'KEF', date: '', distance: '', passenger: '', seat: '12A', gate: '', klass: '', boarding: '' }, stamp: true, color: null }
    const record = projectRecord({ ...INITIAL_DOCUMENT, boardingPasses: [pass], photos: [], activeSlide: 0, trackCache: {} }, 'p', 'Trip', 1)
    expect(restoredDocument(JSON.parse(JSON.stringify(record))).boardingPasses).toEqual([pass])
    const { boardingPasses: _gone, ...older } = record.doc
    expect(restoredDocument({ ...record, doc: older as typeof record.doc }).boardingPasses).toEqual([])
  })
})
