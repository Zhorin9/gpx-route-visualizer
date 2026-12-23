import type { Photo } from '../types'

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
