import { Fragment, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import CheckboxField from '../../../components/fields/CheckboxField'
import ColorField from '../../../components/fields/ColorField'
import SliderField from '../../../components/fields/SliderField'
import Section from '../../../components/ui/Section'
import Button from '../../../components/ui/Button'
import { useAppStore } from '../../../store/useAppStore'
import { MOODS, moodOf } from '../model/mood'
import { creditFor, lightGround, MAP_STYLES, mapStyle, OFM_TERMS, type MapSwatch } from '../model/styles'
import { paletteFrom } from '../../../core/model/mapColors'
import Segmented from '../../../components/ui/Segmented'
import { selectTrack } from '../../../store/derived'
import { seedOf } from '../../../store/derived'
import { DEFAULT_MAP, embroideryOf, needsSketchExtras, paperOf, scaleBarOf, SKETCH_EXTRAS, type MapSettings, type SketchSettings, type TreeKind } from '../../../core/model/map'
import { DEFAULT_PAPER, MAX_LAYERS, MIN_LAYERS, PAPER_LOOKS, type PaperPalette } from '../../../core/model/paper'
import { EMBROIDERY_LOOKS, type EmbroideryPalette } from '../../../core/model/embroidery'
import type { TKey } from '../../../i18n'
import { sketchArea } from '../sketch/area'
import { sketchPalette } from '../sketch/draw'
import ScaleBarFields from '../scaleBar/ScaleBarFields'
import { bordersOf } from '../../../core/model/borders'
import BorderSettingsFields from '../../borders/BorderFields'
import { parkKey } from '../../borders/parks'
import { useParks, useParksLooked } from '../../borders/scene'
import { useBorderScene, useMapView, useRouteLonLat } from '../../borders/useBorderScene'
import { useThread, useTrackFit } from '../../../store/selectors'
import { useViewTransform } from '../../../core/route/view'
import { paperAreaOf } from '../paper/frame'
import { FORMATS } from '../../../core/formats/registry'

const SKETCH = 'sketch'
const PAPER = 'paper'
const EMBROIDERY = 'embroidery'
const SKETCH_SWATCH: MapSwatch = { land: '#f3ead6', water: '#dce3dd', road: '#3b342b' }

function MapSwatchPicture({ swatch }: { swatch: MapSwatch }) {
  return (
    <svg className="preset-swatch" viewBox="0 0 60 40" preserveAspectRatio="none" aria-hidden="true">
      <rect width="60" height="40" fill={swatch.land} />
      <path d="M0 28C12 22 22 34 34 30S52 22 60 26V40H0Z" fill={swatch.water} />
      <path d="M8 0C14 12 30 9 36 19S47 33 52 40" fill="none" stroke={swatch.road} strokeWidth="3" />
    </svg>
  )
}

// Three sheets, the lake and the thread, in the colours of the chosen paper.
function PaperSwatchPicture({ palette }: { palette: PaperPalette }) {
  const { stops, water, thread } = PAPER_LOOKS[palette]
  return (
    <svg className="preset-swatch" viewBox="0 0 60 40" preserveAspectRatio="none" aria-hidden="true">
      <rect width="60" height="40" fill={stops[0]} />
      <path d="M0 14C10 8 18 16 28 11S48 4 60 9V40H0Z" fill={stops[2]} />
      <path d="M0 24C9 17 17 25 27 19S46 12 60 19V40H0Z" fill={stops[3]} />
      <path d="M9 40C12 31 22 33 29 28S46 21 60 30V40Z" fill={stops[5]} />
      <ellipse cx="14" cy="27" rx="5" ry="2.4" fill={water} />
      <path d="M8 8C17 12 24 20 34 21S47 27 52 33" fill="none" stroke={thread} strokeWidth="2.4" />
    </svg>
  )
}

const PALETTES = Object.keys(PAPER_LOOKS) as PaperPalette[]

function PaperFields() {
  const { t } = useTranslation()
  const map = useAppStore((s) => s.map)
  const updateMap = useAppStore((s) => s.updateMap)
  const thread = useThread()
  const paper = paperOf(map)
  return (
    <>
      <div className="field">
        <span className="field-label">{t('map.paper.palette')}</span>
        <div className="preset-grid" role="radiogroup" aria-label={t('map.paper.palette')}>
          {PALETTES.map((palette) => (
            <button
              key={palette}
              type="button"
              role="radio"
              aria-checked={palette === paper.palette}
              className={palette === paper.palette ? 'preset-tile active' : 'preset-tile'}
              onClick={() => updateMap({ paper: { ...paper, palette } })}
            >
              <PaperSwatchPicture palette={palette} />
              <span>{t(`map.paper.palettes.${palette}`)}</span>
            </button>
          ))}
        </div>
      </div>
      <SliderField label={t('map.paper.layers')} min={MIN_LAYERS} max={MAX_LAYERS} value={paper.layers} defaultValue={DEFAULT_PAPER.layers} onChange={(layers) => updateMap({ paper: { ...paper, layers } })} />
      <p className="hint">{t('map.paper.flatHint')}</p>
      <CheckboxField label={t('map.paper.names')} checked={paper.names} onChange={(names) => updateMap({ paper: { ...paper, names } })} />
      {thread && <p className="hint">{t('map.paper.threadHint')}</p>}
    </>
  )
}

// Cloth in its hoop: two trees, a lake and the chain between its flowers.
function EmbroiderySwatchPicture({ palette }: { palette: EmbroideryPalette }) {
  const { cloth, loose, route, start, threads } = EMBROIDERY_LOOKS[palette]
  return (
    <svg className="preset-swatch" viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x="-20" width="100" height="40" fill={loose} />
      <circle cx="30" cy="20" r="17" fill={cloth} stroke="#b98a55" strokeWidth="2.6" />
      <path d="M21 13l-3 4M21 13l3 4M21 16l-3.6 4.4M21 16l3.6 4.4M37 23l-2.6 3.6M37 23l2.6 3.6M37 26l-3 4M37 26l3 4" stroke={threads.trees[1]} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M33 11h7M32 13h8.6M34 15h5.4" stroke={threads.lake[0]} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M19 26C24 31 27 21 32 20S40 21 42 18" fill="none" stroke={route} strokeWidth="2.6" strokeDasharray="3 0.9" />
      <circle cx="19" cy="26" r="2.2" fill={start} />
      <circle cx="42" cy="18" r="2.2" fill={route} />
    </svg>
  )
}

const CLOTHS = Object.keys(EMBROIDERY_LOOKS) as EmbroideryPalette[]

function EmbroideryFields() {
  const { t } = useTranslation()
  const map = useAppStore((s) => s.map)
  const updateMap = useAppStore((s) => s.updateMap)
  const thread = useThread()
  // Bent letters and letters filled with a photo stay as they are.
  const plain = useAppStore((s) => s.texts.some((x) => x.role === 'title' && !x.warp && !x.photoFill))
  const embroidery = embroideryOf(map)
  const update = (patch: Partial<typeof embroidery>) => updateMap({ embroidery: { ...embroidery, ...patch } })
  return (
    <>
      <div className="field">
        <span className="field-label">{t('map.embroidery.palette')}</span>
        <div className="preset-grid" role="radiogroup" aria-label={t('map.embroidery.palette')}>
          {CLOTHS.map((palette) => (
            <button
              key={palette}
              type="button"
              role="radio"
              aria-checked={palette === embroidery.palette}
              className={palette === embroidery.palette ? 'preset-tile active' : 'preset-tile'}
              onClick={() => update({ palette })}
            >
              <EmbroiderySwatchPicture palette={palette} />
              <span>{t(`map.embroidery.palettes.${palette}`)}</span>
            </button>
          ))}
        </div>
      </div>
      <CheckboxField label={t('map.embroidery.hoop')} checked={embroidery.hoop} onChange={(hoop) => update({ hoop })} />
      {embroidery.hoop && <p className="hint">{t('map.embroidery.hoopHint')}</p>}
      <CheckboxField label={t('map.embroidery.crossTitle')} checked={embroidery.crossTitle} disabled={!plain} onChange={(crossTitle) => update({ crossTitle })} />
      {!plain && <p className="hint">{t('map.embroidery.crossTitleHint')}</p>}
      {thread && <p className="hint">{t('map.embroidery.threadHint')}</p>}
    </>
  )
}

function PaperStatus() {
  const { t } = useTranslation()
  // undefined while fetching, null when the terrain couldn't be fetched.
  const ground = useAppStore((s) => {
    const points = selectTrack(s)?.points
    return points ? s.paperGrounds[seedOf(points)] : false
  })
  const loadPaperGround = useAppStore((s) => s.loadPaperGround)
  const fit = useTrackFit()
  return (
    <>
      {ground === undefined && <p className="hint">{t('map.paper.loading')}</p>}
      {ground === null && (
        <>
          <p className="hint">{t('map.paper.failed')}</p>
          <Button size="sm" onClick={() => fit && void loadPaperGround(paperAreaOf(useAppStore.getState(), fit))}>
            {t('map.sketch.retry')}
          </Button>
        </>
      )}
      <p className="hint">{t('map.paper.fetchedOnce')}</p>
    </>
  )
}

function MapStylePicker() {
  const { t } = useTranslation()
  const kind = useAppStore((s) => s.map.kind)
  const styleId = useAppStore((s) => s.map.styleId)
  const updateMap = useAppStore((s) => s.updateMap)
  // Shading a style brought on leaves with it; otherwise it stays as set.
  const tiles = (id: string) => {
    const shading = !!mapStyle(id).hillshade
    updateMap({ kind: 'tiles', styleId: id, ...(shading || mapStyle(styleId).hillshade ? { hillshade: shading } : null) })
  }
  const palette = useAppStore((s) => paperOf(s.map).palette)
  const cloth = useAppStore((s) => embroideryOf(s.map).palette)
  const chosen = kind === 'tiles' ? styleId : kind
  // A newly chosen sketch starts with everything drawn; what was switched off before stays off.
  const sketch = () => {
    const { map } = useAppStore.getState()
    if (map.kind === 'sketch') return
    const first = map.sketch.peaks === undefined
    updateMap({ kind: 'sketch', sketch: { ...SKETCH_EXTRAS, ...(first && { ribbon: true }), ...map.sketch } })
  }
  const choices: { id: string; label: TKey; swatch?: MapSwatch }[] = [...MAP_STYLES, { id: SKETCH, label: 'map.kinds.sketch', swatch: SKETCH_SWATCH }, { id: PAPER, label: 'map.kinds.paper' }, { id: EMBROIDERY, label: 'map.kinds.embroidery' }]
  return (
    <div className="field">
      <span className="field-label">{t('map.kind')}</span>
      <div className="preset-grid" role="radiogroup" aria-label={t('map.kind')}>
      {choices.map((tile) => (
        <button
          key={tile.id}
          type="button"
          role="radio"
          aria-checked={tile.id === chosen}
          className={tile.id === chosen ? 'preset-tile active' : 'preset-tile'}
          onClick={() => (tile.id === SKETCH ? sketch() : tile.id === PAPER || tile.id === EMBROIDERY ? updateMap({ kind: tile.id }) : tiles(tile.id))}
        >
          {tile.swatch ? <MapSwatchPicture swatch={tile.swatch} /> : tile.id === EMBROIDERY ? <EmbroiderySwatchPicture palette={cloth} /> : <PaperSwatchPicture palette={palette} />}
          <span>{t(tile.label)}</span>
        </button>
      ))}
      </div>
    </div>
  )
}

// The ribbon is the sheet's own paper, so the title keeps its contrast on it.
const ribbon = (map: MapSettings) => ({ shape: 'ribbon', color: sketchPalette(map).paper }) as const
const TREES: TreeKind[] = ['conifer', 'mixed', 'broadleaf']
const EXTRAS = ['peaks', 'summits', 'forest', 'lakes', 'tint', 'crayon', 'ends', 'compass'] as const

// The sketch's drawings, each on its own switch; the ribbon is the title's own badge.
function SketchExtrasFields() {
  const { t } = useTranslation()
  const map = useAppStore((s) => s.map)
  const title = useAppStore((s) => s.texts.find((x) => x.role === 'title'))
  const updateMap = useAppStore((s) => s.updateMap)
  const updateText = useAppStore((s) => s.updateText)
  return (
    <>
      {EXTRAS.map((key) => (
        <Fragment key={key}>
          <CheckboxField label={t(`map.sketch.extras.${key}`)} checked={!!map.sketch[key]} onChange={(on) => updateMap({ sketch: { ...map.sketch, [key]: on } })} />
          {key === 'forest' && map.sketch.forest && (
            <Segmented
              label={t('map.sketch.extras.trees')}
              value={map.sketch.trees ?? 'conifer'}
              options={TREES.map((value) => ({ value, label: t(`map.sketch.extras.treeKinds.${value}`) }))}
              onChange={(trees) => updateMap({ sketch: { ...map.sketch, trees } })}
            />
          )}
        </Fragment>
      ))}
      {map.sketch.crayon && !map.sketch.paper && <p className="hint">{t('map.sketch.extras.crayonNeedsPaper')}</p>}
      <CheckboxField label={t('map.sketch.extras.ribbon')} checked={title?.badge?.shape === 'ribbon'} disabled={!title} onChange={(on) => title && updateText(title.id, { badge: on ? ribbon(map) : undefined })} />
    </>
  )
}

const WATERS: SketchSettings['water'][] = ['hatch', 'wash', 'none']

const MARKS: SketchSettings['marks'][] = ['icons', 'dots']

export function MapCreditFields() {
  const { t } = useTranslation()
  const map = useAppStore((s) => s.map)
  const textColor = useAppStore((s) => s.statsStyle.color)
  const updateMap = useAppStore((s) => s.updateMap)
  return (
    <>
      <SliderField label={t('map.creditSize')} unit="px" min={6} max={24} value={map.creditSize} defaultValue={DEFAULT_MAP.creditSize} onChange={(creditSize) => updateMap({ creditSize })} />
      <ColorField label={t('map.creditColor')} value={map.creditColor ?? textColor} onChange={(creditColor) => updateMap({ creditColor })} />
    </>
  )
}

export default function MapPanel() {
  const { t } = useTranslation()
  const map = useAppStore((s) => s.map)
  const gradient = useAppStore((s) => s.collage.gradient)
  const textColor = useAppStore((s) => s.statsStyle.color)
  const updateMap = useAppStore((s) => s.updateMap)
  const sketch = map.kind === 'sketch'
  const paper = map.kind === 'paper'
  const embroidery = map.kind === 'embroidery'
  const tiles = map.kind === 'tiles'
  const fixed = paper || embroidery || (tiles && !!mapStyle(map.styleId).fixedPalette)
  const scaleBar = scaleBarOf(map)
  const borders = bordersOf(map)
  // undefined while fetching, null when the features couldn't be fetched.
  const layers = useAppStore((s) => {
    const points = selectTrack(s)?.points
    return points ? s.sketchLayers[seedOf(points)] : false
  })
  const loadSketchLayers = useAppStore((s) => s.loadSketchLayers)
  const fit = useTrackFit()
  const extras = useAppStore((s) => {
    const points = selectTrack(s)?.points
    return points && (s.map.kind === 'embroidery' || needsSketchExtras(s.map.sketch)) ? s.sketchExtras[seedOf(points)] : false
  })
  const loadSketchExtras = useAppStore((s) => s.loadSketchExtras)

  return (
    <>
      <Section title={t('map.label')}>
        <MapStylePicker />
        {paper && <PaperFields />}
        {embroidery && <EmbroideryFields />}
        {sketch && (
          <>
            <CheckboxField label={t('map.sketch.paper')} checked={map.sketch.paper} onChange={(paper) => updateMap({ sketch: { ...map.sketch, paper } })} />
            {!map.sketch.paper && <p className="hint">{t('map.sketch.noPaperHint')}</p>}
            <CheckboxField label={t('map.sketch.lines')} checked={map.sketch.lines} onChange={(lines) => updateMap({ sketch: { ...map.sketch, lines } })} />
            {!map.sketch.lines && <p className="hint">{t('map.sketch.noLinesHint')}</p>}
            <CheckboxField label={t('map.sketch.names')} checked={map.labels} onChange={(labels) => updateMap({ labels })} />
            {!map.labels && <p className="hint">{t('map.sketch.noNamesHint')}</p>}
            <Segmented
              label={t('map.sketch.marks')}
              showLabel
              value={map.sketch.marks ?? 'icons'}
              options={MARKS.map((value) => ({ value, label: t(`map.sketch.markKinds.${value}`) }))}
              onChange={(marks) => updateMap({ sketch: { ...map.sketch, marks } })}
            />
            <Segmented label={t('map.sketch.water')} showLabel value={map.sketch.water} options={WATERS.map((value) => ({ value, label: t(`map.sketch.waters.${value}`) }))} onChange={(water) => updateMap({ sketch: { ...map.sketch, water } })} />
            <CheckboxField label={t('map.sketch.shores')} checked={map.sketch.shores} onChange={(shores) => updateMap({ sketch: { ...map.sketch, shores } })} />
            {map.sketch.water === 'none' && !map.sketch.shores && <p className="hint">{t('map.sketch.noWaterHint')}</p>}
            <SliderField
              label={t('map.sketch.roughness')}
              unit="%"
              min={50}
              max={200}
              value={Math.round(map.sketch.roughness * 100)}
              defaultValue={100}
              onChange={(v) => updateMap({ sketch: { ...map.sketch, roughness: v / 100 } })}
            />
          </>
        )}
        {!fixed && (
          <>
            <CheckboxField label={t('map.paletteFromStyle')} checked={map.palette != null} onChange={(on) => updateMap({ palette: on ? paletteFrom(gradient, textColor) : null })} />
            {map.palette && (
              <Button size="sm" onClick={() => updateMap({ palette: paletteFrom(gradient, textColor) })}>
                {t('map.refreshPalette')}
              </Button>
            )}
          </>
        )}
        {paper ? (
          <PaperStatus />
        ) : sketch || embroidery ? (
          <>
            {(layers === undefined || extras === undefined) && <p className="hint">{t(embroidery ? 'map.embroidery.loading' : 'map.sketch.loading')}</p>}
            {(layers === null || extras === null) && (
              <>
                <p className="hint">{t(embroidery ? 'map.embroidery.failed' : 'map.sketch.failed')}</p>
                <Button size="sm" onClick={() => {
                    const area = sketchArea(useAppStore.getState(), fit)
                    if (layers === null) void loadSketchLayers(area, true)
                    if (extras === null) void loadSketchExtras(area, true)
                  }}>
                  {t('map.sketch.retry')}
                </Button>
              </>
            )}
            <p className="hint">{t('map.sketch.fetchedOnce')}</p>
          </>
        ) : (
          <>
            <CheckboxField label={t('map.labels')} checked={map.labels} onChange={(labels) => updateMap({ labels })} />
            <CheckboxField label={t('map.hillshade')} checked={map.hillshade} onChange={(hillshade) => updateMap({ hillshade })} />
            <CheckboxField label={t('map.borders.toggle')} checked={borders.shown} onChange={(shown) => updateMap({ borders: { ...borders, shown } })} />
          </>
        )}
        <CheckboxField label={t('map.scaleBar.label')} checked={scaleBar.shown} onChange={(shown) => updateMap({ scaleBar: { ...scaleBar, shown } })} />
        {scaleBar.shown && <p className="hint">{t('map.scaleBar.panelHint')}</p>}
        <p className="hint">{t('map.hint')}</p>
      </Section>
      {sketch && (
        <Section title={t('map.sketch.extras.title')} collapseId="map-sketch-extras">
          <SketchExtrasFields />
        </Section>
      )}
      {tiles && borders.shown && (
        <Section title={t('map.borders.toggle')} collapseId="map-borders" startCollapsed>
          <BorderFields />
        </Section>
      )}
      {scaleBar.shown && (
        <Section title={t('map.scaleBar.label')} collapseId="map-scale-bar" startCollapsed>
          <ScaleBarFields />
        </Section>
      )}
      <MoodSection />
      {tiles && <MapLookSection />}
      <Section title={t('map.credit')} collapseId="map-credit" startCollapsed summary={creditFor(map)}>
        <p className="hint">
          {t('map.creditHint', { credit: creditFor(map) })} {t(!tiles ? OFM_TERMS : mapStyle(map.styleId).terms)}
        </p>
        <MapCreditFields />
      </Section>
    </>
  )
}

function BorderFields() {
  const map = useAppStore((s) => s.map)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slideCount = useAppStore((s) => s.slides.length)
  const updateMap = useAppStore((s) => s.updateMap)
  const fit = useTrackFit()
  const transform = useViewTransform()
  const { w, h } = FORMATS[aspectKey]
  const borders = bordersOf(map)
  const route = useRouteLonLat()
  const view = useMapView(fit, transform, w * slideCount, h)
  const scene = useBorderScene(borders, route, view)
  const parks = useParks(parkKey(route))
  const looked = useParksLooked(parkKey(route))
  // Parks are found by the live map: with the map off nothing looks, so nothing is said.
  const onMap = useAppStore((s) => s.collage.bgKind === 'map')
  const parkNames = useMemo(() => (!onMap ? undefined : looked ? parks.map((p) => p.name) : null), [onMap, looked, parks])
  return <BorderSettingsFields borders={borders} onChange={(patch) => updateMap({ borders: { ...borders, ...patch } })} lightGround={lightGround(map)} scene={scene} parks parkNames={parkNames} />
}

function MoodSection() {
  const { t } = useTranslation()
  const map = useAppStore((s) => s.map)
  const updateMap = useAppStore((s) => s.updateMap)
  const current = moodOf(map)
  const named = MOODS.find((m) => m.id === current)
  return (
    <Section title={t('map.mood')} collapseId="map-mood" startCollapsed summary={named ? t(named.label) : t('map.ownMood')}>
      <Segmented
        label={t('map.mood')}
        value={current ?? ''}
        options={MOODS.map(({ id, label }) => ({ value: id, label: t(label) }))}
        onChange={(id) => {
          const mood = MOODS.find((m) => m.id === id)?.mood
          if (mood) updateMap(mood)
        }}
      />
      <SliderField label={t('map.opacity')} unit="%" min={10} max={100} step={5} value={Math.round(map.opacity * 100)} defaultValue={100} onChange={(v) => updateMap({ opacity: v / 100 })} />
      <ColorField label={t('map.ground')} value={map.ground} onChange={(ground) => updateMap({ ground })} />
      <SliderField label={t('map.vignette')} unit="%" min={0} max={100} value={Math.round(map.vignette * 100)} defaultValue={0} onChange={(v) => updateMap({ vignette: v / 100 })} />
      <SliderField label={t('map.sepia')} unit="%" min={0} max={100} value={Math.round(map.sepia * 100)} defaultValue={0} onChange={(v) => updateMap({ sepia: v / 100 })} />
      <SliderField label={t('map.grain')} unit="%" min={0} max={40} value={Math.round(map.grain * 100)} defaultValue={0} onChange={(v) => updateMap({ grain: v / 100 })} />
      <p className="hint">{t('map.moodHint')}</p>
    </Section>
  )
}

function MapLookSection() {
  const { t } = useTranslation()
  const map = useAppStore((s) => s.map)
  const updateMap = useAppStore((s) => s.updateMap)
  const changed = map.dim !== 0 || map.saturation !== 1 || map.blur !== DEFAULT_MAP.blur
  return (
      <Section title={t('map.look')} collapseId="map-look" startCollapsed summary={changed ? t('map.lookChanged') : t('map.lookAsIs')}>
        <SliderField label={t('map.dim')} unit="%" min={-80} max={80} value={Math.round(map.dim * 100)} defaultValue={0} onChange={(v) => updateMap({ dim: v / 100 })} />
        <SliderField label={t('map.saturation')} unit="%" min={0} max={200} value={Math.round(map.saturation * 100)} defaultValue={100} onChange={(v) => updateMap({ saturation: v / 100 })} />
        <SliderField label={t('map.blur')} unit="px" min={0} max={12} value={map.blur} defaultValue={DEFAULT_MAP.blur} onChange={(blur) => updateMap({ blur })} />
      </Section>
  )
}
