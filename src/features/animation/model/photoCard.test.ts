// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { MARKERS } from '../../../components/place/markers'
import { placeTilted, tiltPlacement } from '../../../components/place/markers/tilt'
import { placeLayout } from '../../../components/place/placeLayout'
import { FORMATS, FORMAT_ORDER, bottomInset } from '../../../core/formats/registry'
import { makeWaypoint } from '../../../store/defaults'
import type { Photo, PhotoMarker } from '../../../types'
import { captionName, cardAt, dotCard, fullCard, landingOpacity, markerCard, presence, printCard, type PhotoCard } from './photoCard'

const at = { x: 400, y: 900 }
const photo = { id: 1, name: '', image: {}, thumb: '' } as unknown as Photo
const SHAPES = { landscape: { width: 3000, height: 2000 }, portrait: { width: 2000, height: 3000 }, square: { width: 2000, height: 2000 } }
const crop = { zoom: 1.6, offsetX: 0.1, offsetY: -0.05 }
const place = { ...makeWaypoint(1, 0), photoId: 1, dx: 50, dy: 90 }

// Where the picture's corner lands on the frame.
function pictureCorner(card: PhotoCard) {
  const size = { w: card.left + card.w + card.right, h: card.top + card.h + card.bottom }
  return placeTilted({ x: card.x, y: card.y, offsetX: size.w / 2, offsetY: size.h / 2, rotation: card.rotation }, { x: card.left, y: card.top })
}

describe('photo at a stop', () => {
  it.each<[PhotoMarker, number | undefined]>([
    ['polaroid', undefined],
    ['polaroid', 7],
    ['square', -5],
    ['film', 4],
    ['circle', undefined],
  ])('comes back exactly onto the %s marker, tilt %s', (marker, tilt) => {
    const layout = placeLayout(place, photo, { marker, size: 'M', tilt }).marker!
    const home = markerCard(at, place, layout, crop)!
    const last = cardAt(2.2, 2.2, { from: dotCard(at, SHAPES.landscape), shown: fullCard({ w: 1080, h: 1920 }, crop), home })
    const Marker = MARKERS[marker as keyof typeof MARKERS]
    const picture = Marker.picture(180)
    const placed = Marker.defaultTilt === undefined ? { x: picture.x, y: picture.y } : placeTilted(tiltPlacement(Marker.size(180), layout.tilt, Marker.defaultTilt), picture)
    const corner = pictureCorner(last)
    expect(Math.hypot(corner.x - (at.x + 50 + placed.x), corner.y - (at.y + 90 + layout.top + placed.y))).toBeLessThan(0.01)
    expect(last).toMatchObject({ w: picture.w, h: picture.h, zoom: expect.closeTo(crop.zoom), offsetX: crop.offsetX, offsetY: crop.offsetY })
  })

  it('has nothing to come back to at a place that shows only its name', () => {
    expect(markerCard(at, place, placeLayout(place, photo, { marker: 'label', size: 'M' }).marker, crop)).toBeNull()
  })

  it('moves without a jump from one frame to the next', () => {
    const cards = { from: dotCard(at, SHAPES.portrait), shown: printCard({ w: 1080, h: 1920, top: 250, floor: 1360 }, SHAPES.portrait, 0), home: { ...dotCard(at, SHAPES.square), w: 150, h: 110 } }
    let last = cardAt(0, 2.2, cards)
    for (let dt = 0.001; dt <= 2.2; dt += 0.001) {
      const card = cardAt(dt, 2.2, cards)
      expect(Math.abs(card.w - last.w)).toBeLessThan(6)
      expect(Math.abs(card.y - last.y)).toBeLessThan(6)
      expect(Math.abs(card.zoom - last.zoom)).toBeLessThan(0.01)
      last = card
    }
  })

  it.each(FORMAT_ORDER.flatMap((key) => Object.entries(SHAPES).map(([shape, size]) => [key, shape, size] as const)))('keeps a whole print on the frame above the caption: %s, %s', (key, _shape, size) => {
    const { w, h, safeZone } = FORMATS[key]
    const floor = h - bottomInset(key) - 230
    const card = printCard({ w, h, top: safeZone?.top ?? 0, floor }, size, 1)
    expect(card.w / card.h).toBeCloseTo(size.width / size.height)
    const a = (card.rotation * Math.PI) / 180
    const halfW = ((card.w + card.left * 2) * Math.cos(a) + (card.h + card.top * 2) * Math.sin(a)) / 2
    const halfH = ((card.h + card.top * 2) * Math.cos(a) + (card.w + card.left * 2) * Math.sin(a)) / 2
    expect(card.x - halfW).toBeGreaterThan(0)
    expect(card.y - halfH).toBeGreaterThan(0)
    expect(card.y + halfH).toBeLessThanOrEqual(floor + 0.01)
  })

  it('shows the marker whole before the photo over it starts to fade', () => {
    for (let dt = 0.1; dt < 2.2; dt += 0.005) {
      const { card, marker } = landingOpacity(dt, 2.2, 'crossfade')
      expect(Math.max(card, marker)).toBeCloseTo(1, 5)
    }
    expect(landingOpacity(2.2, 2.2, 'crossfade')).toEqual({ card: 0, marker: 1 })
  })

  it('takes the rest of the design away and brings it back', () => {
    expect([presence(0, 2.2), presence(1, 2.2), presence(2.2, 2.2)]).toEqual([0, 1, 0])
  })
})

describe('caption', () => {
  const widthAt = (line: string, size: number) => line.length * size * 0.6

  it('has no line for a place without a name', () => {
    expect(captionName('  ', 104, 940, widthAt).lines).toEqual([])
  })

  it('writes a short name at full size', () => {
    expect(captionName('Tarnica', 104, 940, widthAt)).toEqual({ lines: ['Tarnica'], size: 104 })
  })

  it('breaks a 40-letter name into two even lines that fit', () => {
    const { lines, size } = captionName('Schronisko pod Wielką Rawką w Bieszczadach', 104, 940, widthAt)
    expect(lines).toEqual(['Schronisko pod Wielką', 'Rawką w Bieszczadach'])
    expect(size).toBe(48)
  })

  it('shrinks a single long word as far as it takes', () => {
    const { lines, size } = captionName('X'.repeat(60), 104, 940, widthAt)
    expect(lines).toHaveLength(1)
    expect(widthAt(lines[0], size)).toBeLessThanOrEqual(940)
  })
})
