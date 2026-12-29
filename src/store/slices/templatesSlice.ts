import { settlePending } from '../pendingChange'
import { DEFAULT_MAP_STICKER, stickerKind, type MapSticker, type MapStickerLookFields } from '../../core/model/mapSticker'
import { elementLayer, framedPhotoLayers, stickersUnderPhotos } from '../../core/canvas/layers'
import { paletteFrom } from '../../core/model/mapColors'
import { scaleBarOf } from '../../core/model/map'
import { frameStyleFor, layoutDef, layoutFits } from '../../utils/layouts'
import { FORMATS } from '../../core/formats/registry'
import { routeFields } from '../../utils/wrappers'
import { joinTrack } from '../derived'
import { withTornInk } from '../tornInk'
import { pickDocument } from '../document'
import { rememberTemplate, setPreferences, usePreferences } from '../preferences'
import { NO_PHOTO_LOOK } from '../../utils/photoLook'
import { BUILT_IN_TEMPLATES, templateTextFont } from '../../utils/templates'
import i18n from '../../i18n'
import { sceneryGround } from '../../core/model/sceneryColors'
import { terrainGround } from '../../core/model/terrainModel'
import { INK, PAPER, contrastRatio, toneOf } from '../../utils/color'
import type { CollageStyle, GradientStyle, Slide, SlideCollageOverride, StyleTemplate, TemplateParts, TextNode, WrapperField } from '../../types'
import type { AppState, DocumentState, SliceContext, TemplatesSlice } from '../types'
import { projectTextFont, textLevel } from '../../utils/fontPairs'
import { isPhotoSlide } from '../../utils/series'

type Look = Pick<AppState, 'collage' | 'map' | 'statsStyle' | 'titleStyle' | 'texts' | 'waypoints'>
type TemplateTarget = DocumentState & Pick<AppState, 'activeSlide'>

const keepsKind = (c: CollageStyle) => c.bgKind === 'map' || c.bgKind === 'terrain' || (c.bgKind === 'scenery' && c.scenery?.palette === 'project')

// The land keeps its own colours, so a style's ink may not read on it.
function onLand(c: CollageStyle, ink: string): string {
  if (c.bgKind !== 'terrain') return ink
  const ground = terrainGround(c.terrain)
  if (contrastRatio(ink, ground) >= 4.5) return ink
  return toneOf(ground) === 'dark' ? PAPER : INK
}

// A map stays the background, repainted in these colours, and so do mountains that take their colours from the style; otherwise the gradient. Titles take `title`, the rest `text`.
function recolor(s: Look, gradient: GradientStyle, wanted: string, wantedTitle = wanted): Look {
  const text = onLand(s.collage, wanted)
  const title = onLand(s.collage, wantedTitle)
  return {
    collage: { ...s.collage, bgKind: keepsKind(s.collage) ? s.collage.bgKind : 'gradient', gradient },
    map: { ...s.map, palette: paletteFrom(gradient, text) },
    statsStyle: { ...s.statsStyle, color: text },
    titleStyle: { ...s.titleStyle, color: title },
    texts: s.texts.map((t) => ({ ...t, color: title })),
    waypoints: s.waypoints.map((w) => ({ ...w, color: text })),
  }
}

export const FONTS_AND_EFFECTS: TemplateParts = { fonts: true, effects: true, route: false, frame: false, colors: false, layout: false, points: false, photo: false }

export const appliedTemplate = (s: Pick<AppState, 'templateId'>, custom = usePreferences.getState().customTemplates): StyleTemplate | undefined =>
  s.templateId ? [...BUILT_IN_TEMPLATES, ...custom].find((t) => t.id === s.templateId) : undefined
// A template that sets colours, frame or layout takes those parts off every slide's own exception, so the shared look shows again.
function dropOverride(slides: Slide[], parts: (keyof SlideCollageOverride)[]): Slide[] {
  return slides.map((slide) => {
    if (!isPhotoSlide(slide)) return slide
    const { collageOverride: current, ...copy } = slide
    if (!current || !parts.some((p) => current[p])) return slide
    const next: SlideCollageOverride = { ...current }
    for (const p of parts) delete next[p]
    return Object.keys(next).length ? { ...copy, collageOverride: next } : copy
  })
}

// The style with the project's heading and text fonts in place of its own: what laying it on again keeps.
export const withProjectFonts = (s: Pick<AppState, 'titleStyle' | 'statsStyle'>, template: StyleTemplate): StyleTemplate => ({
  ...template,
  fonts: { ...template.fonts, title: s.titleStyle.fontFamily, text: projectTextFont(s) },
})

// Whether the person changed a font of the style in use: its heading or its body-text font.
export const hasOwnFonts = (s: Pick<AppState, 'templateId' | 'titleStyle' | 'statsStyle'>): boolean => {
  const template = appliedTemplate(s)
  return !!template && (s.titleStyle.fontFamily !== template.fonts.title || projectTextFont(s) !== templateTextFont(template))
}

// A badge, an icon or a bent caption carries its own outline and shadow, which a style's text effects leave alone.
export const isStickerPiece = (t: TextNode) => t.role !== 'title' && Boolean(t.badge || t.icon || t.warp)

// The look a template gives the document; everything else is left as it is.
export function withTemplate(s: TemplateTarget, template: StyleTemplate, parts: TemplateParts): Partial<DocumentState> {
  let statsStyle = s.statsStyle
  let collage = s.collage
  let texts = s.texts
  let waypoints = s.waypoints
  let slides = s.slides
  let titleStyle = s.titleStyle
  let map = s.map

  if (parts.fonts) {
    statsStyle = { ...statsStyle, ...template.statsStyle, fontFamily: template.fonts.data }
    titleStyle = { ...titleStyle, fontFamily: template.fonts.title, textFont: template.fonts.text, italic: template.titleItalic ?? false, uppercase: template.titleUppercase ?? false }
    const textFont = projectTextFont({ titleStyle, statsStyle })
    texts = texts.map((t) =>
      textLevel(t) === 'text'
        ? { ...t, fontFamily: textFont, italic: false }
        : {
            ...t,
            fontFamily: template.fonts.title,
            italic: template.titleItalic ?? false,
            ...(t.role === 'title' ? { uppercase: titleStyle.uppercase } : null),
          },
    )
    waypoints = waypoints.map((w) => ({ ...w, fontFamily: template.fonts.note }))
  }
  if (parts.colors) {
    // The template picks the scale bar's variant only; whether it is shown stays the person's choice.
    const { scaleBar: variant = 'segment', ...mapLook } = template.map ?? {}
    const look = { collage, map: { ...map, labels: true, hillshade: false, ...mapLook, scaleBar: { ...scaleBarOf(map), variant } }, statsStyle, titleStyle, texts, waypoints }
    ;({ collage, map, statsStyle, titleStyle, texts, waypoints } = recolor(look, { ...template.gradient }, template.textColor, template.titleColor))
  }
  if (parts.layout || template.mapStickerUnderPhoto) {
    const active = Math.min(s.activeSlide, slides.length - 1)
    slides = slides.map((slide, i) => (i === active ? { ...slide, layoutKey: template.layoutKey } : slide))
    collage = { ...collage, frame: { ...collage.frame, style: frameStyleFor(template.layoutKey) } }
  }
  if (parts.frame) collage = { ...collage, frame: { ...template.frame } }
  // Spacing is not part of a template, so it stays on the slides that have it.
  const dropped: (keyof SlideCollageOverride)[] = [...(parts.colors ? (['background'] as const) : []), ...(parts.frame ? (['frame'] as const) : [])]
  if (dropped.length) slides = dropOverride(slides, dropped)
  // A layout reaches only the active slide, so only that slide's own frame gives way to the layout's frame style.
  if (parts.layout && !parts.frame) {
    const active = Math.min(s.activeSlide, slides.length - 1)
    slides = slides.map((slide, i) => (i === active ? dropOverride([slide], ['frame'])[0] : slide))
  }
  if (parts.effects) {
    const { outline, hardShadow, warp, typing } = template.titleEffect ?? {}
    texts = texts.map((t) =>
      isStickerPiece(t)
        ? t
        : {
            ...t,
            outlineEnabled: !!outline,
            ...(outline ? { outlineColor: outline.color, outlineWidth: outline.width } : null),
            hardShadow,
            typing,
            ...(t.role === 'title' ? { warp } : null),
          },
    )
    statsStyle = { ...statsStyle, hardShadow: template.statsEffect?.hardShadow, outline: template.statsEffect?.outline }
  }

  return {
    statsStyle,
    titleStyle,
    collage,
    texts,
    waypoints,
    slides,
    map,
    ...(parts.route ? stickersPatch(s, template, slides) : null),
    ...(parts.route ? { routeStyle: { ...s.routeStyle, ...template.route, casing: template.route.casing, pen: template.route.pen, echo: template.route.echo, styleColor: template.route.color } } : null),
    ...(parts.effects ? { iconFinish: template.iconFinish ?? 'sticker', stamp: !!template.stamp } : null),
    ...(parts.colors ? { sticker: template.sticker ? { ...template.sticker } : null } : null),
    ...(parts.photo ? { photoLook: { ...(template.photoLook ?? NO_PHOTO_LOOK) } } : null),
    ...(parts.points && template.pointStyle ? { pointStyle: { ...template.pointStyle } } : null),
  }
}

function stickersInStyle(stickers: MapSticker[], look: MapStickerLookFields | undefined): MapSticker[] {
  if (!look) return stickers
  return stickers.length ? stickers.map((sticker) => ({ ...sticker, ...look })) : [{ ...DEFAULT_MAP_STICKER, ...look, id: 1 }]
}

function stickersPatch(s: Pick<DocumentState, 'mapStickers' | 'layerOrder'>, template: StyleTemplate, slides: Slide[]): Partial<DocumentState> {
  const mapStickers = stickersInStyle(s.mapStickers, template.mapSticker)
  if (!template.mapStickerUnderPhoto) return { mapStickers }
  const stickers = mapStickers.map((m) => elementLayer(stickerKind(m.id)))
  return { mapStickers, layerOrder: stickersUnderPhotos(s.layerOrder, stickers, framedPhotoLayers(slides)) }
}

const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

// styleColor only records where the colour came from; settings and projects saved before it existed lack it.
const lookOf = (key: string, value: unknown) => {
  if (key !== 'routeStyle' || !value) return value
  const { styleColor: _, ...rest } = value as DocumentState['routeStyle']
  return rest
}

// Whether the look differs from what the template would give it. The layout went to one slide only,
// so the slides are left out: moving to another slide is not a change of look.
export function lookChanged(s: TemplateTarget, template: StyleTemplate, parts: TemplateParts): boolean {
  return Object.entries(withTemplate(s, template, parts)).some(
    ([key, value]) => key !== 'slides' && !sameValue(lookOf(key, value), lookOf(key, s[key as keyof DocumentState])),
  )
}

// A collage of photos alone has no texts or route for a template to restyle, and its photos cover the background:
// there the template also brings its photo look and its layout, so picking one changes what the frame shows.
export const photoOnly = (s: Pick<AppState, 'mode' | 'texts'>) => s.mode === 'collage' && s.texts.length === 0

// The layout goes along by itself only when it is the right way round and has a slot for every photo on the slide.
function layoutTakesPhotos(s: Pick<AppState, 'aspectKey' | 'slides' | 'activeSlide'>, template: StyleTemplate): boolean {
  const def = layoutDef(template.layoutKey)
  const { w, h } = FORMATS[s.aspectKey]
  const slide = s.slides[Math.min(s.activeSlide, s.slides.length - 1)]
  return layoutFits(def, w, h) && Object.keys(slide?.slots ?? {}).every((i) => Number(i) < def.cells.length)
}

type PartsSource = Pick<AppState, 'mode' | 'texts' | 'aspectKey' | 'slides' | 'activeSlide' | 'photoOnlyParts'>

// The parts a template gives this project: the preference, with the photo-only choices on a collage of photos alone.
export function templatePartsFor(s: PartsSource, template: StyleTemplate, preferred = usePreferences.getState().templateParts): TemplateParts {
  if (!photoOnly(s)) return preferred
  const { layout, photo } = s.photoOnlyParts
  return { ...preferred, photo, layout: layout === 'auto' ? layoutTakesPhotos(s, template) : layout }
}

export function createTemplatesSlice({ set, get, commit }: SliceContext): TemplatesSlice {
  return {
    templatePreview: null,
    photoOnlyParts: { layout: 'auto', photo: true },

    applyTemplate: (template, parts) => {
      commit(`template:${template.id}`, (s) => ({ ...withTornInk(s, withTemplate(s, template, parts), parts.colors), templateId: template.id }))
      rememberTemplate(template.id)
    },

    previewTemplate: (template) => {
      const s = get()
      const base = s.templatePreview?.base ?? pickDocument(s)
      const target = { ...s, ...base }
      const parts = templatePartsFor(target, template)
      set({ ...base, ...withTornInk(target, withTemplate(target, template, parts), parts.colors), templatePreview: { template, base } })
    },

    keepPreview: () => {
      settlePending()
      const preview = get().templatePreview
      if (!preview) return
      set({ ...preview.base, templatePreview: null })
      const parts = templatePartsFor(get(), preview.template)
      // With no part ticked the template gives nothing, so there is nothing to keep.
      if (Object.values(parts).some(Boolean)) get().applyTemplate(preview.template, parts)
    },

    endPreview: () => {
      settlePending()
      const preview = get().templatePreview
      if (preview) set({ ...preview.base, templatePreview: null })
    },

    // Unifies the texts by the style's effects and the project's own role fonts, so a font the person picked stays.
    applyStyleEverywhere: () => {
      const template = appliedTemplate(get())
      if (template) commit(`template:${template.id}:everywhere`, (s) => withTemplate(s, withProjectFonts(s, template), FONTS_AND_EFFECTS))
    },

    restoreStyleFonts: () => {
      const template = appliedTemplate(get())
      if (template) get().setProjectFonts({ heading: template.fonts.title, text: templateTextFont(template) })
    },

    setTemplateParts: (parts) => {
      // On a collage of photos alone the photo look and the layout are that project's own choice, not the preference.
      const s = get()
      if (photoOnly(s)) {
        const { layout, photo, ...rest } = parts
        setPreferences({ templateParts: { ...usePreferences.getState().templateParts, ...rest } })
        set({ photoOnlyParts: { layout, photo } })
      } else setPreferences({ templateParts: parts })
      const preview = get().templatePreview
      if (preview) get().previewTemplate(preview.template)
    },

    // Captures the current look; photos, routes and texts are not part of it.
    saveTemplate: (name) => {
      const s = get()
      const { customTemplates } = usePreferences.getState()
      const { shape: _shape, schematicSimplify: _simplify, styleColor: _styleColor, ...route } = s.routeStyle
      const title = s.texts.find((t) => t.role === 'title') ?? s.texts[0]
      const titleFont = title?.fontFamily ?? s.statsStyle.fontFamily
      const titleColor = title && title.color !== s.statsStyle.color ? title.color : undefined
      // Templates always carry a gradient; a plain colour background is saved as a flat one, and so is the mountains' sky.
      const flat = s.collage.bgKind === 'scenery' ? sceneryGround(s.collage) : s.collage.bgKind === 'terrain' ? terrainGround(s.collage.terrain) : s.collage.bgColor
      const gradient = s.collage.bgKind === 'gradient' ? s.collage.gradient : { ...s.collage.gradient, from: flat, to: flat, grain: 0 }
      const template: StyleTemplate = {
        id: `custom-${Date.now()}`,
        name: name.trim() || i18n.t('templatesSlice.customName', { n: customTemplates.length + 1 }),
        desc: 'templatesSlice.customDesc',
        fonts: { title: titleFont, text: s.titleStyle.textFont, data: s.statsStyle.fontFamily, note: s.waypoints[0]?.fontFamily ?? s.statsStyle.fontFamily },
        titleItalic: title?.italic ?? s.titleStyle.italic,
        titleUppercase: s.titleStyle.uppercase,
        titleColor,
        statsStyle: {
          arrangement: s.statsStyle.arrangement,
          stretch: s.statsStyle.stretch,
          labels: s.statsStyle.labels,
          dividers: s.statsStyle.dividers,
          fontSize: s.statsStyle.fontSize,
          spacing: s.statsStyle.spacing,
          heroKey: s.statsStyle.heroKey,
          heroSecondary: s.statsStyle.heroSecondary,
        },
        textColor: s.statsStyle.color,
        route,
        frame: s.collage.frame,
        gradient,
        layoutKey: s.slides[Math.min(s.activeSlide, s.slides.length - 1)].layoutKey,
        pointStyle: s.pointStyle,
        titleEffect: title && {
          outline: title.outlineEnabled ? { color: title.outlineColor, width: title.outlineWidth } : undefined,
          hardShadow: title.hardShadow,
          warp: title.warp,
          typing: title.typing,
        },
        statsEffect: { outline: s.statsStyle.outline, hardShadow: s.statsStyle.hardShadow },
        iconFinish: s.iconFinish,
        photoLook: s.photoLook,
        ...(s.sticker ? { sticker: s.sticker } : null),
        ...(s.collage.bgKind === 'map' ? { map: { styleId: s.map.styleId, hillshade: s.map.hillshade, labels: s.map.labels } } : null),
        custom: true,
      }
      setPreferences({ customTemplates: [...customTemplates, template] })
    },

    // The accent outlines the route (the glow decides whether the outline shows) and is the map's water.
    applyPhotoTheme: (theme, step = 'photoTheme') =>
      commit(step, (s) => {
        const look = recolor(s, { ...s.collage.gradient, from: theme.bg, to: theme.bg }, theme.text)
        return {
          ...look,
          slides: dropOverride(s.slides, ['background']),
          map: { ...look.map, palette: look.map.palette && { ...look.map.palette, water: theme.accent } },
          routeStyle: { ...s.routeStyle, color: theme.route, styleColor: theme.route, glowColor: theme.accent },
        }
      }),

    setTextColor: (color) =>
      commit('textColor', (s) => ({
        statsStyle: { ...s.statsStyle, color },
        titleStyle: { ...s.titleStyle, color },
        texts: s.texts.map((t) => ({ ...t, color })),
        waypoints: s.waypoints.map((w) => ({ ...w, color })),
        map: s.map.palette ? { ...s.map, palette: { ...paletteFrom(s.collage.gradient, color), water: s.map.palette.water } } : s.map,
      })),

    setWrapper: (id, postmark) =>
      commit('wrapper:id', (s) => {
        const joined = joinTrack(s.routeSource, s.trackCache)
        const auto = routeFields(s.routeSource?.name ?? null, joined?.track.points ?? null, joined?.parts ?? [], s.waypoints)
        const fields = { ...s.wrapper.fields }
        for (const key of Object.keys(fields) as WrapperField[]) fields[key] ||= auto[key]
        return { wrapper: { ...s.wrapper, id, fields, postmark: { ...s.wrapper.postmark, ...postmark } } }
      }),

    updateWrapper: ({ fields, postmark }) =>
      commit('wrapper', (s) => ({ wrapper: { ...s.wrapper, fields: { ...s.wrapper.fields, ...fields }, postmark: { ...s.wrapper.postmark, ...postmark } } })),
  }
}
