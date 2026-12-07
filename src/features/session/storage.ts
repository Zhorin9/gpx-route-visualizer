import type { ProjectMeta, ProjectRecord } from './model'

// Projects saved in this browser: a short entry per project for the list, the record itself,
// and one file per kept photo, keyed "<project id>/<photo id>".
const DB_NAME = 'tripcard-projects'
const META = 'meta'
const PROJECTS = 'projects'
const PHOTOS = 'photos'

let opening: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(META)
      request.result.createObjectStore(PROJECTS)
      request.result.createObjectStore(PHOTOS)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      opening = null
      reject(request.error)
    }
  })
  return opening
}

async function run<T>(stores: string | string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode)
    const request = work(tx)
    tx.oncomplete = () => resolve(request ? request.result : undefined)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

const photoKey = (project: string, photo: number) => `${project}/${photo}`
const projectRange = (project: string) => IDBKeyRange.bound(`${project}/`, `${project}/￿`)

export const listMeta = async () => (await run<ProjectMeta[]>(META, 'readonly', (tx) => tx.objectStore(META).getAll())) ?? []
export const readProject = async (id: string) => (await run<ProjectRecord>(PROJECTS, 'readonly', (tx) => tx.objectStore(PROJECTS).get(id))) ?? null

// The record and its list entry change together.
export const writeProject = (record: ProjectRecord, meta: ProjectMeta) =>
  run([META, PROJECTS], 'readwrite', (tx) => {
    tx.objectStore(PROJECTS).put(record, record.id)
    tx.objectStore(META).put(meta, meta.id)
  })

export const readPhotoBlob = (project: string, photo: number) => run<Blob>(PHOTOS, 'readonly', (tx) => tx.objectStore(PHOTOS).get(photoKey(project, photo)))
export const writePhotoBlob = (project: string, photo: number, blob: Blob) => run(PHOTOS, 'readwrite', (tx) => void tx.objectStore(PHOTOS).put(blob, photoKey(project, photo)))

export async function photoKeys(project: string): Promise<number[]> {
  const keys = (await run<IDBValidKey[]>(PHOTOS, 'readonly', (tx) => tx.objectStore(PHOTOS).getAllKeys(projectRange(project)))) ?? []
  return keys.map((k) => Number(String(k).slice(project.length + 1)))
}

export const deletePhotoBlobs = (project: string, photos: number[]) =>
  photos.length ? run(PHOTOS, 'readwrite', (tx) => photos.forEach((id) => tx.objectStore(PHOTOS).delete(photoKey(project, id)))) : Promise.resolve(undefined)

export const deleteProject = (id: string) =>
  run([META, PROJECTS, PHOTOS], 'readwrite', (tx) => {
    tx.objectStore(META).delete(id)
    tx.objectStore(PROJECTS).delete(id)
    tx.objectStore(PHOTOS).delete(projectRange(id))
  })
