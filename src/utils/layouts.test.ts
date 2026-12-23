import { describe, expect, it } from 'vitest'
import { LAYOUTS, backdropPairOf, computeSlots, hasBackdrop, frameInsets, layoutDef, layoutFits, photoCoversFrame, showsBareBackground, slideCollage, slideSlots, slotAt } from './layouts'
import { rotate } from './geometry'
import { DEFAULT_COLLAGE } from '../store/defaults'
import type { LayoutKey, Slide } from '../types'

const W = 1080
const H = 1350

describe('computeSlots', () => {
  it('covers the whole frame with a single slot when there is no gap or margin', () => {
    const [slot] = computeSlots(layoutDef('g1'), W, H, 0, 0)
    expect(slot).toMatchObject({ x: 0, y: 0, w: W, h: H })
  })

  it('splits the gap between neighbours and keeps the margin around the grid', () => {
    const [left, right] = computeSlots(layoutDef('g2v'), W, H, 20, 30)
    expect(left.x).toBe(30)
    expect(right.x - (left.x + left.w)).toBeCloseTo(20, 5)
    expect(right.x + right.w).toBeCloseTo(W - 30, 5)
  })

  it('never leaves a slot outside the frame for any grid layout', () => {
    for (const def of LAYOUTS.filter((l) => l.group === 'grid')) {
      for (const slot of computeSlots(def, W, H, 24, 40)) {
        expect(slot.x).toBeGreaterThanOrEqual(40 - 1e-6)
        expect(slot.y).toBeGreaterThanOrEqual(40 - 1e-6)
        expect(slot.x + slot.w).toBeLessThanOrEqual(W - 40 + 1e-6)
        expect(slot.y + slot.h).toBeLessThanOrEqual(H - 40 + 1e-6)
      }
    }
  })

  it('ignores gap and margin for backdrops and framed cells', () => {
    const [backdrop, framed] = computeSlots(layoutDef('c1'), W, H, 50, 100)
    expect(backdrop).toMatchObject({ x: 0, y: 0, w: W, h: H, kind: 'backdrop' })
    expect(framed.kind).toBe('framed')
    expect(framed.x).toBeCloseTo(0.18 * W, 5)
  })

  it('offers each layout only in frames of its shape', () => {
    const offered = (w: number, h: number) => LAYOUTS.filter((l) => layoutFits(l, w, h)).map((l) => l.key)
    expect(offered(1920, 1080)).toEqual(expect.arrayContaining(['g1', 'g3v', 'w1b2s', 'w1p']))
    expect(offered(1920, 1080)).not.toContain('g3h')
    expect(offered(1080, 1350)).not.toContain('w1b2s')
    expect(offered(1080, 1080)).toContain('g23')
  })
})

describe('backdrop pairs', () => {
  it('pairs every creative layout with a twin that differs only by the backdrop', () => {
    for (const def of LAYOUTS.filter((l) => l.group === 'creative')) {
      const twin = layoutDef(def.backdropPair!)
      expect(twin.backdropPair, def.key).toBe(def.key)
      expect(hasBackdrop(twin), def.key).toBe(!hasBackdrop(def))
      const [withBg, without] = hasBackdrop(def) ? [def, twin] : [twin, def]
      expect(withBg.cells[0].kind).toBe('backdrop')
      expect(withBg.cells.slice(1).length).toBe(without.cells.length)
    }
  })

  it('leaves grid layouts without a twin', () => {
    expect(backdropPairOf('g2h')).toBe('g2h')
    expect(backdropPairOf('c11')).toBe('c1')
  })
})

describe('creative layouts', () => {
  it('keeps every rotated frame inside the picture', () => {
    for (const [w, h] of [[1080, 1350], [1080, 1080], [1080, 1920], [1920, 1080]]) {
      for (const def of LAYOUTS.filter((l) => l.group === 'creative')) {
        for (const s of computeSlots(def, w, h, 0, 0).filter((slot) => slot.kind === 'framed')) {
          for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            const corner = rotate((dx * s.w) / 2, (dy * s.h) / 2, s.rotation)
            const x = (s.x + s.w / 2 + corner.x) / w
            const y = (s.y + s.h / 2 + corner.y) / h
            const where = `${def.key} #${s.index} in ${w}x${h}`
            expect(Math.min(x, y), where).toBeGreaterThanOrEqual(-0.01)
            expect(Math.max(x, y), where).toBeLessThanOrEqual(1.01)
          }
        }
      }
    }
  })
})

describe('frameInsets', () => {
  const slot = { index: 0, x: 0, y: 0, w: 400, h: 300, rotation: 0, kind: 'framed' as const }

  it('leaves a thicker bottom edge for polaroids', () => {
    const equal = frameInsets(slot, 20, 'equal', true)
    const polaroid = frameInsets(slot, 20, 'polaroid', true)
    expect(equal.bottom).toBe(20)
    expect(polaroid.bottom).toBeGreaterThan(equal.bottom)
    expect(polaroid.top).toBe(20)
  })

  it('never eats the whole slot', () => {
    const tiny = { ...slot, w: 30, h: 30 }
    const ins = frameInsets(tiny, 60, 'polaroid', true)
    expect(tiny.w - ins.left - ins.right).toBeGreaterThan(0)
    expect(tiny.h - ins.top - ins.bottom).toBeGreaterThan(0)
  })
})

describe('slotAt', () => {
  it('finds the topmost slot under a point', () => {
    const slots = computeSlots(layoutDef('c1'), W, H, 0, 0)
    expect(slotAt(slots, W / 2, H / 2)?.index).toBe(1)
    expect(slotAt(slots, 10, 10)?.index).toBe(0)
  })

  it('picks the frame drawn last where scrapbook frames overlap', () => {
    const slots = computeSlots(layoutDef('c5'), W, H, 0, 0)
    expect(slotAt(slots, W / 2, H * 0.56)?.index).toBe(2)
    // Left of the middle frame only the left one of the fan is hit.
    expect(slotAt(slots, W * 0.15, H * 0.6)?.index).toBe(0)
  })

  it('accounts for rotation', () => {
    const slot = { index: 0, x: 0, y: 0, w: 200, h: 20, rotation: 90, kind: 'framed' as const }
    // Rotated a quarter turn about its centre (100, 10): now tall and thin.
    expect(slotAt([slot], 100, 100)).not.toBeNull()
    expect(slotAt([slot], 190, 10)).toBeNull()
  })

  it('returns null outside every slot', () => {
    const slots = computeSlots(layoutDef('g22'), W, H, 40, 60)
    expect(slotAt(slots, 5, 5)).toBeNull()
  })
})

const sp = (gap: number, margin: number) => ({ ...DEFAULT_COLLAGE, gap, margin })

describe('photoCoversFrame', () => {
  it('is false when nothing but a profile stands beside a slide without photos', () => {
    const slides: Slide[] = [{ id: 'a', layoutKey: 'g0', slots: {} }, { id: 'b', layoutKey: 'g1', slots: {}, kind: 'profile' }]
    expect(photoCoversFrame({ slides, carouselKind: 'slides', mode: 'map' }, W, H, sp(0, 0))).toBe(false)
  })

  it('leaves the background of a map project bare until its first slide gets a photo', () => {
    const scope = (first: Slide) => ({ slides: [first, slide('g1', [])], carouselKind: 'slides' as const, mode: 'map' as const })
    expect(showsBareBackground(scope(slide('g1', [])), 0)).toBe(true)
    expect(showsBareBackground(scope(slide('g1', [])), 1)).toBe(false)
    expect(showsBareBackground(scope(slide('g1', [0])), 0)).toBe(false)
    expect(showsBareBackground(scope(slide('g2h', [])), 0)).toBe(false)
  })

  const slide = (layoutKey: LayoutKey, slots: number[]): Slide => ({
    id: 'a',
    layoutKey,
    slots: Object.fromEntries(slots.map((i) => [i, { photoId: 1, zoom: 1, offsetX: 0, offsetY: 0 }])),
  })

  it('is true for one photo over the whole frame or a backdrop photo', () => {
    expect(photoCoversFrame({ slides: [slide('g1', [0])], carouselKind: 'slides', mode: null }, W, H, sp(0, 0))).toBe(true)
    expect(photoCoversFrame({ slides: [slide('c1', [0])], carouselKind: 'slides', mode: null }, W, H, sp(20, 30))).toBe(true)
  })

  it('is false when gaps, margins or empty slots let the background show', () => {
    expect(photoCoversFrame({ slides: [slide('g1', [0])], carouselKind: 'slides', mode: null }, W, H, sp(0, 40))).toBe(false)
    expect(photoCoversFrame({ slides: [slide('g2h', [0, 1])], carouselKind: 'slides', mode: null }, W, H, sp(8, 0))).toBe(false)
    expect(photoCoversFrame({ slides: [slide('c1', [1])], carouselKind: 'slides', mode: null }, W, H, sp(0, 0))).toBe(false)
    expect(photoCoversFrame({ slides: [slide('g1', [])], carouselKind: 'slides', mode: null }, W, H, sp(0, 0))).toBe(false)
  })

  it('needs every slide covered, or the panorama photo', () => {
    expect(photoCoversFrame({ slides: [slide('g1', [0]), slide('g1', [])], carouselKind: 'slides', mode: null }, W, H, sp(0, 0))).toBe(false)
    expect(photoCoversFrame({ slides: [slide('g1', [0]), slide('g1', [])], carouselKind: 'panorama', mode: null }, W, H, sp(0, 0))).toBe(true)
  })
})

describe('slide overrides', () => {
  const photoSlide = (layoutKey: LayoutKey, extra: Partial<Slide> = {}): Slide => ({ id: 'a', layoutKey, slots: {}, ...extra })


  it('spacing moves the slots of this slide only', () => {
    const slide = photoSlide('g1', { collageOverride: { spacing: { gap: 0, margin: 100 } } })
    const scope = { slides: [slide, photoSlide('g1')], carouselKind: 'slides' as const, mode: 'collage' as const }
    const [slot] = slideSlots(DEFAULT_COLLAGE, scope, 0, 1080, 1350)
    expect(slot.x).toBeGreaterThanOrEqual(100)
    expect(slideSlots(DEFAULT_COLLAGE, scope, 1, 1080, 1350)[0].x).toBe(DEFAULT_COLLAGE.margin)
  })

  it("is kept but not applied on a lone slide or a map project's map slide", () => {
    const slide = photoSlide('g1', { collageOverride: { spacing: { gap: 0, margin: 100 } } })
    const alone = { slides: [slide], carouselKind: 'slides' as const, mode: 'collage' as const }
    expect(slideSlots(DEFAULT_COLLAGE, alone, 0, 1080, 1350)[0].x).toBe(DEFAULT_COLLAGE.margin)
    const map = { slides: [slide, photoSlide('g1')], carouselKind: 'slides' as const, mode: 'map' as const }
    expect(slideCollage(DEFAULT_COLLAGE, map, 0)).toBe(DEFAULT_COLLAGE)
  })

})
