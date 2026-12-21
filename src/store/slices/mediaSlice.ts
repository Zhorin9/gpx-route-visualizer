import { FORMATS } from '../../core/formats/registry'
import i18n from '../../i18n'
import { loadPhoto } from '../../utils/image'
import { RIBBON_LAYOUT, backdropPairOf, frameInsets, frameStyleFor, hasBackdrop, hasVisiblePhotos, isPanorama, layoutDef, slideCollage, slideSlots, slotCount, takesOverride } from '../../utils/layouts'
import { INK, PAPER, mixHex, toneOf, type Tone } from '../../utils/color'
import { measureTextWidth } from '../../utils/measureText'
import { reflowTo, resetToAuto } from '../../utils/reflow'
import { readExif } from '../../utils/exif'
import { matchMissing } from '../../features/session/model'
import { CAROUSEL_SLIDES, DEFAULT_SLOT_CROP, MAX_SLIDES, MIN_CAROUSEL_SLIDES, makeText, makeWaypoint, nextId } from '../defaults'
import { styledWaypoint } from '../newElementLook'
import type { CarouselKind, CollageStyle, Photo, Slide, SlideCollageOverride } from '../../types'
import { sceneryGround } from '../../features/scenery/model/colors'
import type { AppState, MediaSlice, SliceContext } from '../types'
import { clamp } from '../../utils/math'
import { rotate } from '../../utils/geometry'
import { asTexts } from '../../features/annotation-arrow/placement'
import { chatsAsTexts } from '../../features/chat-sticker/placement'
import { markersAsTexts } from '../../features/marker/placement'

// Texts left beyond the right edge after the ribbon shrinks would be unreachable.
function keepInside<T extends { x: number }>(texts: T[], width: number): T[] {
  return texts.map((t) => (t.x > width - 60 ? { ...t, x: Math.max(0, width - 60) } : t))
}

// Ids are never reused, so undoing a removal can't pick up a photo uploaded later.
let lastPhotoId = 0

// The first of `count` fresh photo ids.
export function takePhotoIds(photos: { id: number }[], count: number): number {
  const first = Math.max(nextId(photos), lastPhotoId + 1)
  lastPhotoId = first + count - 1
  return first
}

export type LoadedPhoto = Omit<Photo, 'id'>

// Also reads where each photo was taken.
export async function readPhotoFiles(files: File[]): Promise<{ loaded: LoadedPhoto[]; failed: boolean }> {
  const loaded: LoadedPhoto[] = []
  let failed = false
  for (const file of files) {
    try {
      const [{ image, thumb, width, height }, geo] = await Promise.all([loadPhoto(file), readExif(file)])
      loaded.push({ name: file.name, image, thumb, geo, source: { width, height, bytes: file.size, modified: file.lastModified } })
    } catch {
      failed = true
    }
  }
  return { loaded, failed }
}

// null for backgrounds that are no colour of their own (nothing, a map).
export const collageTone = (c: CollageStyle): Tone | null =>
  c.bgKind === 'gradient' ? toneOf(mixHex(c.gradient.from, c.gradient.to)) : c.bgKind === 'color' ? toneOf(c.bgColor) : c.bgKind === 'scenery' ? toneOf(sceneryGround(c)) : null

// A map or a see-through card has no tone here, so the ground is told from the ink chosen for it.
const toneReadBy = (ink: string): Tone => (toneOf(ink) === 'dark' ? 'light' : 'dark')

// With auto contrast, text and route flip to dark or light when the background does. Over photos
// the background isn't what the text sits on, so the colours are left alone.
export function withContrast(s: AppState, collage: CollageStyle, before: Tone | null, after: Tone | null): Partial<AppState> {
  if (!collage.autoContrast || !after || after === (before ?? 'dark') || hasVisiblePhotos(s.slides, s.carouselKind)) return { collage }
  const color = after === 'light' ? INK : PAPER
  return {
    collage,
    statsStyle: { ...s.statsStyle, color },
    titleStyle: { ...s.titleStyle, color },
    texts: s.texts.map((t) => ({ ...t, color })),
    waypoints: s.waypoints.map((w) => ({ ...w, color })),
    routeStyle: { ...s.routeStyle, color, glowColor: null },
  }
}

function withSlide(slides: Slide[], index: number, update: (slide: Slide) => Slide): Slide[] {
  return slides.map((slide, i) => (i === index ? update(slide) : slide))
}

// Writes a slide's exception; when no part is left the field is removed, so an empty exception never lingers.
function patchOverride(slide: Slide, update: (o: SlideCollageOverride) => SlideCollageOverride): Slide {
  const next = update(slide.collageOverride ?? {})
  const clean: SlideCollageOverride = {}
  if (next.background) clean.background = next.background
  if (next.frame) clean.frame = next.frame
  if (next.spacing) clean.spacing = next.spacing
  const rest = { ...slide }
  delete rest.collageOverride
  return Object.keys(clean).length ? { ...rest, collageOverride: clean } : rest
}

// The project's current value of one part, as a slide's exception copies it when switched on.
function copyPart(collage: CollageStyle, part: keyof SlideCollageOverride): SlideCollageOverride {
  if (part === 'background') {
    const { bgKind } = collage
    return { background: { bgKind: bgKind === 'map' || bgKind === 'scenery' ? 'color' : bgKind, bgColor: bgKind === 'scenery' ? sceneryGround(collage) : collage.bgColor, gradient: { ...collage.gradient } } }
  }
  if (part === 'frame') return { frame: { ...collage.frame } }
  return { spacing: { gap: collage.gap, margin: collage.margin } }
}

// Only a photo slide in a series can take an exception (never a panorama).
const canOverride = (s: AppState, index: number) => takesOverride(s, index)

function cloneOverride(o: SlideCollageOverride): SlideCollageOverride {
  return structuredClone(o)
}

const panoramaRecentred = (slides: Slide[]) =>
  withSlide(slides, 0, (sl) => (sl.slots[0] ? { ...sl, slots: { ...sl.slots, 0: { ...sl.slots[0], ...DEFAULT_SLOT_CROP } } } : sl))

export function createMediaSlice({ set, get, commit }: SliceContext): MediaSlice {
  return {
    photos: [],
    photoError: '',

    loadPhotoFiles: async (files, target) => {
      const { loaded, failed } = await readPhotoFiles(files)
      set({ photoError: failed ? i18n.t('mediaSlice.somePhotosFailed') : '' })
      if (!loaded.length) return

      let relinkedCount = 0
      commit('photos:add', (s) => {
        // A file that a saved project is missing takes that photo's place (and id), so its slots fill again.
        const matched = matchMissing(s.photos, loaded)
        const relinked = new Map(matched.flatMap((id, i) => (id == null ? [] : [[id, loaded[i]] as const])))
        relinkedCount = relinked.size
        const fresh = loaded.filter((_, i) => matched[i] == null)
        const first = takePhotoIds(s.photos, fresh.length)
        let n = 0
        const ids = matched.map((id) => id ?? first + n++)
        const photos = [
          ...s.photos.map((p) => {
            const file = relinked.get(p.id)
            return file ? { ...file, id: p.id, geo: p.geo } : p
          }),
          ...fresh.map((item, i) => ({ id: first + i, ...item })),
        ]
        let slides = s.slides
        const queue = ids.filter((id) => !relinked.has(id))
        if (target && 'trackPos' in target) {
          // A file dropped on the route: a new place shows it, and nothing else moves into the slots.
          const node = { ...styledWaypoint(s, makeWaypoint(nextId(s.waypoints), target.trackPos)), photoId: ids[0] }
          return { photos, waypoints: [...s.waypoints, node], selection: { kind: 'waypoint' as const, id: node.id } }
        }
        if (target && 'waypoint' in target) {
          const photoId = ids[0]
          // The same photo brought back keeps its crop.
          return { photos, waypoints: s.waypoints.map((w) => (w.id === target.waypoint && w.photoId !== photoId ? { ...w, photoId, photoCrop: undefined, pinnedBy: undefined } : w)) }
        }
        if (target) {
          const photoId = ids[0]
          if (queue[0] === photoId) queue.shift()
          slides = withSlide(slides, target.slide, (slide) =>
            slide.slots[target.index]?.photoId === photoId ? slide : { ...slide, slots: { ...slide.slots, [target.index]: { photoId, ...DEFAULT_SLOT_CROP } } },
          )
        }
        // Remaining photos fill empty slots from the first slide on; extras stay in the tape.
        // A panorama has a single slot, so only its photo is placed.
        const panorama = isPanorama(slides, s.carouselKind)
        slides = slides.map((slide, slideIndex) => {
          if (panorama && slideIndex > 0) return slide
          const slots = { ...slide.slots }
          const count = panorama ? 1 : slotCount(slide)
          for (let i = 0; i < count && queue.length; i++) {
            if (!slots[i]) slots[i] = { photoId: queue.shift()!, ...DEFAULT_SLOT_CROP }
          }
          return { ...slide, slots }
        })
        return { photos, slides }
      })
      if (relinkedCount) get().showToast(i18n.t('session.relinked', { count: relinkedCount }))
    },

    assignPhoto: (slide, index, photoId) =>
      commit('slot:assign', (s) => ({
        slides: withSlide(s.slides, slide, (sl) => ({ ...sl, slots: { ...sl.slots, [index]: { photoId, ...DEFAULT_SLOT_CROP } } })),
      })),

    placePhoto: (photoId) => {
      const s = get()
      const panorama = isPanorama(s.slides, s.carouselKind)
      let target: { slide: number; index: number } | null = null
      if (panorama) target = { slide: 0, index: 0 }
      else if (s.selection?.kind === 'slot') target = { slide: s.selection.slide, index: s.selection.index }
      else {
        const order = [Math.min(s.activeSlide, s.slides.length - 1), ...s.slides.map((_, i) => i)]
        for (const slide of order) {
          const index = Array.from({ length: slotCount(s.slides[slide]) }, (_, i) => i).find((i) => !s.slides[slide].slots[i])
          if (index !== undefined) {
            target = { slide, index }
            break
          }
        }
      }
      if (!target) return s.showToast(i18n.t('mediaSlice.slotsFull'))
      s.assignPhoto(target.slide, target.index, photoId)
    },

    // Not an undo step: the library isn't part of the history, so undo couldn't bring the file back.
    removePhoto: (photoId) =>
      set((s) => ({
        photos: s.photos.filter((p) => p.id !== photoId),
        slides: s.slides.map((slide) => ({
          ...slide,
          slots: Object.fromEntries(Object.entries(slide.slots).filter(([, a]) => a.photoId !== photoId)),
        })),
        selection: s.selection?.kind === 'slot' ? null : s.selection,
      })),

    clearSlot: (slide, index) =>
      commit('slot:clear', (s) => ({
        slides: withSlide(s.slides, slide, (sl) => {
          const slots = { ...sl.slots }
          delete slots[index]
          return { ...sl, slots }
        }),
      })),

    updateSlot: (slide, index, patch) =>
      commit(`slot:${slide}:${index}:${Object.keys(patch).join()}`, (s) => ({
        slides: withSlide(s.slides, slide, (sl) =>
          sl.slots[index] ? { ...sl, slots: { ...sl.slots, [index]: { ...sl.slots[index], ...patch } } } : sl,
        ),
      })),

    resetSlotCrop: (slide, index) => get().updateSlot(slide, index, DEFAULT_SLOT_CROP),

    // Filling centres the photo again; a manual crop starts from where it is.
    setCrop: (crop, target) =>
      commit(`slot:crop:${target ? `${target.slide}:${target.index}` : 'all'}`, (s) => ({
        slides: s.slides.map((sl, i) => {
          if (target && i !== target.slide) return sl
          const slots = Object.fromEntries(
            Object.entries(sl.slots).map(([index, a]) =>
              !target || Number(index) === target.index ? [index, { ...a, crop, ...(crop === 'fill' ? DEFAULT_SLOT_CROP : null) }] : [index, a],
            ),
          )
          return { ...sl, slots }
        }),
      })),

    // Photos stay in their slot numbers, so switching layouts reuses them.
    // A slide with its own frame takes the new frame style on that exception; the shared frame stays as it is.
    setLayout: (slide, key) =>
      commit('layout', (s) => {
        const ownFrame = takesOverride(s, slide) ? s.slides[slide].collageOverride?.frame : undefined
        const style = frameStyleFor(key)
        return {
          slides: withSlide(s.slides, slide, (sl) => ({
            ...sl,
            layoutKey: key,
            ...(ownFrame && { collageOverride: { ...sl.collageOverride, frame: { ...ownFrame, style } } }),
          })),
          collage: ownFrame ? s.collage : { ...s.collage, frame: { ...s.collage.frame, style } },
        }
      }),

    // Switches a layout to its twin with (or without) the backdrop. The backdrop is slot 0, so the frames' photos move by one slot;
    // switching it off sends the backdrop photo back to the pool (it stays in the project).
    setSlideBackdrop: (slide, on) => {
      // Nothing to switch: no undo step either.
      const current = get().slides[slide]
      if (!current) return
      const key = backdropPairOf(current.layoutKey)
      if (key === current.layoutKey || hasBackdrop(layoutDef(key)) !== on) return
      commit('layout:backdrop', (s) => {
        const sl = s.slides[slide]
        const shift = on ? 1 : -1
        const slots = Object.fromEntries(
          Object.entries(sl.slots)
            .filter(([index]) => on || Number(index) > 0)
            .map(([index, a]) => [Number(index) + shift, a]),
        )
        const ownFrame = takesOverride(s, slide) ? sl.collageOverride?.frame : undefined
        const style = frameStyleFor(key)
        return {
          slides: withSlide(s.slides, slide, (x) => ({
            ...x,
            layoutKey: key,
            slots,
            ...(ownFrame && { collageOverride: { ...x.collageOverride, frame: { ...ownFrame, style } } }),
          })),
          collage: ownFrame ? s.collage : { ...s.collage, frame: { ...s.collage.frame, style } },
          selection: s.selection?.kind === 'slot' && s.selection.slide === slide ? null : s.selection,
        }
      })
    },

    setCarousel: (on) => {
      const count = get().slides.length
      if (on === count > 1) return
      commit('carousel', (s) => ({
        slides: on
          ? panoramaRecentred([...s.slides, ...Array.from({ length: CAROUSEL_SLIDES - s.slides.length }, (): Slide => ({ layoutKey: 'g1', slots: {} }))])
          : s.slides.slice(0, 1),
        carouselKind: on ? 'panorama' : s.carouselKind,
        activeSlide: 0,
        selection: s.selection?.kind === 'slot' ? null : s.selection,
        texts: on ? s.texts : keepInside(s.texts, FORMATS[s.aspectKey].w),
        arrows: on ? s.arrows : asTexts(s.arrows, (items) => keepInside(items, FORMATS[s.aspectKey].w)),
        markers: on ? s.markers : markersAsTexts(s.markers, (items) => keepInside(items, FORMATS[s.aspectKey].w)),
        ...(on ? null : chatsAsTexts(s, (items) => keepInside(items, FORMATS[s.aspectKey].w))),
      }))
    },

    // How many slides a panorama is cut into; a series grows slide by slide instead.
    setSlideCount: (count) => {
      const next = clamp(count, MIN_CAROUSEL_SLIDES, MAX_SLIDES)
      if (get().slides.length === next) return
      commit('carousel:count', (s) => ({
        slides: panoramaRecentred(
          next > s.slides.length
            ? [...s.slides, ...Array.from({ length: next - s.slides.length }, (): Slide => ({ layoutKey: s.carouselKind === 'ribbon' ? RIBBON_LAYOUT : 'g1', slots: {} }))]
            : s.slides.slice(0, next),
        ),
        activeSlide: Math.min(s.activeSlide, next - 1),
        texts: keepInside(s.texts, FORMATS[s.aspectKey].w * next),
        arrows: asTexts(s.arrows, (items) => keepInside(items, FORMATS[s.aspectKey].w * next)),
        markers: markersAsTexts(s.markers, (items) => keepInside(items, FORMATS[s.aspectKey].w * next)),
        ...chatsAsTexts(s, (items) => keepInside(items, FORMATS[s.aspectKey].w * next)),
      }))
    },

    setCarouselKind: (kind: CarouselKind) => {
      if (get().carouselKind === kind) return
      commit('carousel:kind', (s) => {
        // A photo filling its slide would hide the shared map: a ribbon pins it over the map instead (the photo keeps its slot).
        // A profile or summary slide of a series has no place on the ribbon: it becomes a photo slide (undo brings it back).
        const toRibbon = (sl: Slide): Slide => {
          if ((sl.kind ?? 'photos') !== 'photos') return { layoutKey: RIBBON_LAYOUT, slots: {} }
          return sl.layoutKey === 'g1' ? { ...sl, layoutKey: RIBBON_LAYOUT } : sl
        }
        const pinned = kind === 'ribbon' && s.slides.some((sl) => toRibbon(sl) !== sl)
        return {
          carouselKind: kind,
          activeSlide: 0,
          selection: s.selection?.kind === 'slot' ? null : s.selection,
          slides: panoramaRecentred(pinned ? s.slides.map(toRibbon) : s.slides),
          ...(pinned && { collage: { ...s.collage, frame: { ...s.collage.frame, style: frameStyleFor(RIBBON_LAYOUT) } } }),
        }
      })
    },

    updateCollage: (patch) => commit(`collage:${Object.keys(patch).join()}`, (s) => ({ collage: { ...s.collage, ...patch } })),
    updateFrame: (patch) =>
      commit(`frame:${Object.keys(patch).join()}`, (s) => ({ collage: { ...s.collage, frame: { ...s.collage.frame, ...patch } } })),

    updateBackground: ({ gradient, scenery, ...patch }) =>
      commit('collage:background', (s) => {
        const collage = { ...s.collage, ...patch, gradient: { ...s.collage.gradient, ...gradient }, ...(scenery && { scenery: { ...s.collage.scenery, ...scenery } }) }
        return withContrast(s, collage, collageTone(s.collage) ?? toneReadBy(s.statsStyle.color), collageTone(collage))
      }),

    setSlideOverride: (index, part, on) => {
      const s0 = get()
      if (!canOverride(s0, index)) return
      commit(`slideOverride:${index}:${part}`, (s) => ({
        slides: withSlide(s.slides, index, (sl) =>
          patchOverride(sl, (o) => {
            if (!on) return { ...o, [part]: undefined }
            return o[part] ? o : { ...o, ...copyPart(s.collage, part) }
          }),
        ),
      }))
    },

    updateSlideBackground: (index, { gradient, ...patch }) => {
      const s0 = get()
      if (!canOverride(s0, index) || !s0.slides[index].collageOverride?.background) return
      commit(`slideBg:${index}:${[...Object.keys(patch), ...(gradient ? ['gradient'] : [])].join()}`, (s) => ({
        slides: withSlide(s.slides, index, (sl) =>
          patchOverride(sl, (o) => {
            const bg = o.background
            if (!bg) return o
            return { ...o, background: { ...bg, ...patch, gradient: { ...bg.gradient, ...gradient } } }
          }),
        ),
      }))
    },

    updateSlideFrame: (index, patch) => {
      const s0 = get()
      if (!canOverride(s0, index) || !s0.slides[index].collageOverride?.frame) return
      commit(`slideFrame:${index}:${Object.keys(patch).join()}`, (s) => ({
        slides: withSlide(s.slides, index, (sl) =>
          patchOverride(sl, (o) => (o.frame ? { ...o, frame: { ...o.frame, ...patch } } : o)),
        ),
      }))
    },

    updateSlideSpacing: (index, patch) => {
      const s0 = get()
      if (!canOverride(s0, index) || !s0.slides[index].collageOverride?.spacing) return
      commit(`slideSpacing:${index}:${Object.keys(patch).join()}`, (s) => ({
        slides: withSlide(s.slides, index, (sl) =>
          patchOverride(sl, (o) => (o.spacing ? { ...o, spacing: { ...o.spacing, ...patch } } : o)),
        ),
      }))
    },

    clearSlideOverride: (index) => {
      const s0 = get()
      if (!canOverride(s0, index) || !s0.slides[index].collageOverride) return
      commit(`slideOverride:${index}:clear`, (s) => ({
        slides: withSlide(s.slides, index, (sl) => patchOverride(sl, () => ({}))),
      }))
    },

    applySlideOverrideToPhotoSlides: (from) => {
      if (!canOverride(get(), from)) return
      commit('slideOverride:apply', (s) => {
        const source = s.slides[from].collageOverride
        return {
          slides: s.slides.map((sl, i) =>
            i === from || !takesOverride(s, i) ? sl : patchOverride(sl, () => (source ? cloneOverride(source) : {})),
          ),
        }
      })
    },

    addCaption: (slide, index) => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const slot = slideSlots(s.collage, s, slide, w, h)[index]
      if (!slot) return
      const { frame } = slideCollage(s.collage, s, slide)
      const insets = frameInsets(slot, frame.thickness, frame.style, slot.kind === 'framed' || frame.enabled)
      const fontSize = clamp((insets.bottom || 40) * 0.55, 22, 46)
      const text = makeText(nextId(s.texts), w, h)
      const label = i18n.t('newContent.caption')
      const width = measureTextWidth(label, 'Caveat', fontSize, '400')
      const offset = rotate(-width / 2, slot.h / 2 - (insets.bottom || 40) / 2 - fontSize * 0.55, slot.rotation)
      commit('caption:add', {
        texts: [
          ...s.texts,
          {
            ...text,
            text: label,
            fontFamily: 'Caveat',
            fontSize,
            color: '#2a2a2a',
            shadowEnabled: false,
            rotation: slot.rotation,
            x: slot.x + slot.w / 2 + slide * w + offset.x,
            y: slot.y + slot.h / 2 + offset.y,
          },
        ],
        selection: { kind: 'text', id: text.id },
        activeTab: 'texts',
      })
    },

    setAspectKey: (key) =>
      commit('format:aspect', (s) => reflowTo(s, key)),
    resetFormatLayout: () => commit('format:reset', (s) => resetToAuto(s)),

    setDimOpacity: (value) => commit('dim', { dimOpacity: value }),
  }
}
