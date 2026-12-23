import { useSyncExternalStore } from 'react'
import i18n from '../../i18n'
import { DOCUMENT_KEYS } from '../../store/document'
import { useAppStore } from '../../store/useAppStore'
import { decodePhoto } from '../../utils/image'
import { downloadBlob } from '../../utils/exportImage'
import { clamp } from '../../utils/math'
import type { AppState } from '../../store/types'
import type { Photo } from '../../types'
import { PROJECT_FILE_FORMAT, PROJECT_VERSION, checkVersion, parseProjectFile, projectFileName, projectRecord, restoredDocument, type ProjectFile, type ProjectMeta, type ProjectRecord } from './model'
import { deletePhotoBlobs, deleteProject as deleteStored, listMeta, photoKeys, readPhotoBlob, readProject, writePhotoBlob, writeProject } from './storage'

// The open project as the browser knows it: which saved project it is (if any) and whether it changed since.
export interface ProjectStatus {
  id: string | null
  name: string | null
  savedAt: number | null
  dirty: boolean
}

let status: ProjectStatus = { id: null, name: null, savedAt: null, dirty: false }
const listeners = new Set<() => void>()
// Set while a saved project is put into the store, so that doesn't count as a change.
let restoring = false
// Photo files already in storage, by "<project>/<photo>": the image they were made from and their size.
// A photo id can come back for another picture after a reload, so the image is what's compared.
const stored = new Map<string, { image: HTMLCanvasElement; bytes: number }>()

function setStatus(patch: Partial<ProjectStatus>) {
  status = { ...status, ...patch }
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const projectStatus = () => status
export const useProjectStatus = () => useSyncExternalStore(subscribe, projectStatus)

const changed = (s: AppState, prev: AppState) => s.photos !== prev.photos || DOCUMENT_KEYS.some((k) => s[k] !== prev[k])

let tracking = false
// Counts edits, so a save knows whether the project changed while it was being written.
let edits = 0

// Follows the open project: a new one starts unsaved, any edit after a save marks it changed.
export function trackProject() {
  if (tracking) return
  tracking = true
  useAppStore.subscribe((s, prev) => {
    if (restoring) return
    if (prev.mode == null && s.mode != null) setStatus({ id: null, name: null, savedAt: null, dirty: false })
    if (s.mode == null || s.templatePreview) return
    // A preview that ends counts only when it was applied.
    const edit = prev.templatePreview ? s.past !== prev.past : changed(s, prev)
    if (!edit) return
    edits++
    if (!status.dirty) setStatus({ dirty: true })
  })
}

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  // WebP keeps a transparent PNG's alpha; where it isn't supported the browser falls back to PNG.
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/webp', 0.9))
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

const keptPhotos = (photos: Photo[], keep: boolean) => (keep ? photos.filter((p) => !p.missing) : [])

export interface SaveOptions {
  name: string
  keepPhotos: boolean
  // A new entry even when the open project was saved before.
  asCopy?: boolean
}

export interface SaveResult {
  // Some photo files didn't fit; the project is saved, those photos will be asked for again.
  noSpace: boolean
}

export async function saveProject({ name, keepPhotos, asCopy }: SaveOptions): Promise<SaveResult> {
  const s = useAppStore.getState()
  const editsAtStart = edits
  const id = !asCopy && status.id ? status.id : newId()
  const fresh = id !== status.id
  const savedAt = Date.now()
  const record = projectRecord(s, id, name, savedAt)
  const wanted = keptPhotos(s.photos, keepPhotos)
  const ids = new Set(wanted.map((p) => p.id))
  const stale = (await photoKeys(id)).filter((photo) => !ids.has(photo))
  await deletePhotoBlobs(id, stale)
  stale.forEach((photo) => stored.delete(`${id}/${photo}`))

  let bytes = new Blob([JSON.stringify(record)]).size
  let kept = 0
  let noSpace = false
  for (const photo of wanted) {
    const key = `${id}/${photo.id}`
    const had = stored.get(key)
    if (had?.image === photo.image) {
      kept++
      bytes += had.bytes
      continue
    }
    try {
      const blob = await toBlob(photo.image)
      await writePhotoBlob(id, photo.id, blob)
      stored.set(key, { image: photo.image, bytes: blob.size })
      kept++
      bytes += blob.size
    } catch {
      noSpace = true
      break
    }
  }
  if (noSpace) {
    // The files that didn't fit go, so the entry says honestly what comes back.
    const keptIds = new Set(wanted.slice(0, kept).map((p) => p.id))
    const extra = wanted.filter((p) => !keptIds.has(p.id)).map((p) => p.id)
    await deletePhotoBlobs(id, extra).catch(() => undefined)
    extra.forEach((photo) => stored.delete(`${id}/${photo}`))
  }

  const meta: ProjectMeta = {
    id,
    name,
    savedAt,
    mode: s.mode,
    photos: s.photos.length,
    keptPhotos: kept,
    bytes,
    thumb: s.photos[0]?.thumb ?? null,
  }
  try {
    await writeProject(record, meta)
  } catch (e) {
    // A new project with no record would leave its photo files where nothing lists or deletes them.
    if (fresh) {
      await deleteStored(id).catch(() => undefined)
      for (const key of [...stored.keys()]) if (key.startsWith(`${id}/`)) stored.delete(key)
    }
    throw e
  }
  // Asks the browser not to clear saved projects when space runs low; it may decline.
  void navigator.storage?.persist?.()
  // Edits made while the files were written aren't in this save.
  setStatus({ id, name, savedAt, dirty: edits !== editsAtStart })
  return { noSpace }
}

export async function downloadProjectFile({ name, keepPhotos }: Omit<SaveOptions, 'asCopy'>): Promise<void> {
  const s = useAppStore.getState()
  const record = projectRecord(s, status.id ?? newId(), name, Date.now())
  const files: Record<string, string> = {}
  for (const photo of keptPhotos(s.photos, keepPhotos)) files[photo.id] = await toDataUrl(await toBlob(photo.image))
  const file: ProjectFile = { format: PROJECT_FILE_FORMAT, version: PROJECT_VERSION, record, files }
  downloadBlob(new Blob([JSON.stringify(file)], { type: 'application/json' }), projectFileName(name))
}

export async function listProjects(): Promise<ProjectMeta[]> {
  if (typeof indexedDB === 'undefined') return []
  try {
    return (await listMeta()).sort((a, b) => b.savedAt - a.savedAt)
  } catch {
    return []
  }
}

async function thumbCanvas(thumb: string): Promise<HTMLCanvasElement> {
  return decodePhoto(await (await fetch(thumb)).blob())
}

// Puts a record in the store as a fresh project; a photo without its file comes back as missing, shown by its thumbnail.
async function applyRecord(record: ProjectRecord, fileOf: (photo: number) => Promise<Blob | undefined>): Promise<Photo[]> {
  const photos: Photo[] = await Promise.all(
    record.photos.map(async (p): Promise<Photo> => {
      try {
        const blob = await fileOf(p.id)
        if (blob) return { ...p, image: await decodePhoto(blob) }
      } catch {
        // Unreadable: treated as missing below.
      }
      return { ...p, image: await thumbCanvas(p.thumb), missing: true }
    }),
  )
  const doc = restoredDocument(record)
  const st = useAppStore.getState()
  restoring = true
  try {
    st.startProject(doc.mode ?? 'map')
    useAppStore.setState({
      ...doc,
      photos,
      trackCache: { ...useAppStore.getState().trackCache, ...record.tracks },
      activeSlide: clamp(record.activeSlide, 0, Math.max(0, doc.slides.length - 1)),
      selection: null,
      past: [],
      future: [],
    })
  } finally {
    restoring = false
  }
  const missing = photos.filter((p) => p.missing).length
  if (missing) st.showToast(i18n.t('session.restoredMissing', { count: missing }))
  return photos
}

export async function openProject(id: string): Promise<void> {
  const record = await readProject(id)
  if (!record) throw new Error('unreadable')
  checkVersion(record.version)
  const keys = new Set(await photoKeys(id))
  const sizes = new Map<number, number>()
  const photos = await applyRecord(record, async (photo) => {
    const blob = keys.has(photo) ? await readPhotoBlob(id, photo) : undefined
    if (blob) sizes.set(photo, blob.size)
    return blob
  })
  for (const p of photos) if (!p.missing) stored.set(`${id}/${p.id}`, { image: p.image, bytes: sizes.get(p.id) ?? 0 })
  setStatus({ id, name: record.name, savedAt: record.savedAt, dirty: false })
}

// A project file opens as a new, unsaved-in-the-browser project: the file itself is the copy.
export async function openProjectFile(file: File): Promise<void> {
  const parsed = parseProjectFile(await file.text())
  await applyRecord(parsed.record, async (photo) => {
    const url = parsed.files[photo]
    return url ? (await fetch(url)).blob() : undefined
  })
  setStatus({ id: null, name: parsed.record.name || null, savedAt: null, dirty: false })
}

export async function deleteProject(id: string): Promise<void> {
  await deleteStored(id)
  for (const key of [...stored.keys()]) if (key.startsWith(`${id}/`)) stored.delete(key)
  // The open project stays open, no longer saved anywhere.
  if (status.id === id) setStatus({ id: null, savedAt: null, dirty: true })
}
