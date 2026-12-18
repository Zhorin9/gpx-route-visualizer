import { describe, expect, it } from 'vitest'
import { cameraName, parseExif } from './exif'

// A minimal little-endian JPEG from a camera without GPS: Make, Model, and the time without a zone.
function cameraJpeg(make: string, model: string): ArrayBuffer {
  const tiff: number[] = []
  const t16 = (v: number) => tiff.push(v & 255, (v >> 8) & 255)
  const t32 = (v: number) => tiff.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255)
  const entry = (tag: number, type: number, count: number, value: number) => {
    t16(tag)
    t16(type)
    t32(count)
    t32(value)
  }
  const date = '2026:05:03 14:20:00\0'
  const makeZ = make + '\0'
  const modelZ = model + '\0'
  // IFD0 at 8: Make, Model, Exif pointer. 2 + 3 * 12 + 4 = 42 bytes, so values start at 50.
  tiff.push(0x49, 0x49)
  t16(42)
  t32(8)
  t16(3)
  const makeAt = 100
  const modelAt = makeAt + makeZ.length
  const exifAt = 60
  entry(0x010f, 2, makeZ.length, makeAt)
  entry(0x0110, 2, modelZ.length, modelAt)
  entry(0x8769, 4, 1, exifAt)
  t32(0)
  while (tiff.length < exifAt) tiff.push(0)
  t16(1)
  entry(0x9003, 2, date.length, 200)
  t32(0)
  while (tiff.length < makeAt) tiff.push(0)
  for (const c of makeZ + modelZ) tiff.push(c.charCodeAt(0))
  while (tiff.length < 200) tiff.push(0)
  for (const c of date) tiff.push(c.charCodeAt(0))
  const bytes = [0xff, 0xd8, 0xff, 0xe1, ((tiff.length + 8) >> 8) & 255, (tiff.length + 8) & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xd9]
  return new Uint8Array(bytes).buffer
}

describe('camera from EXIF', () => {
  it('reads the make and model of a camera without GPS', () => {
    const exif = parseExif(cameraJpeg('FUJIFILM', 'X-T30'))
    expect(exif.camera).toBe('FUJIFILM X-T30')
    // No zone in the file: the wall clock is read as local time, which the camera's clock offset corrects later.
    expect(exif.time).toBe(new Date(2026, 4, 3, 14, 20, 0).getTime())
    expect(exif.lat).toBeUndefined()
  })

  it('does not repeat the make when the model already names it', () => {
    expect(cameraName('Canon', 'Canon EOS R6')).toBe('Canon EOS R6')
    expect(cameraName('NIKON CORPORATION', 'NIKON Z 6')).toBe('NIKON Z 6')
    expect(cameraName('SONY', 'ILCE-7M3')).toBe('SONY ILCE-7M3')
    expect(cameraName(undefined, '  ')).toBeUndefined()
    expect(cameraName('Apple', undefined)).toBe('Apple')
  })
})
