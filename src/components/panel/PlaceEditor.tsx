import SpreadPhotosButton from '../place/SpreadPhotosButton'
import { useTranslation } from 'react-i18next'
import SliderField from '../fields/SliderField'
import ColorField from '../fields/ColorField'
import CheckboxField from '../fields/CheckboxField'
import TextField from '../fields/TextField'
import Button from '../ui/Button'
import Section from '../ui/Section'
import Segmented from '../ui/Segmented'
import FileButton from '../ui/FileButton'
import { IconFit, IconImage } from '../icons'
import FontField from '../fields/FontField'
import KindIcon from '../place/KindIcon'
import IconField from '../fields/IconField'
import { DEFAULT_ICON_SIZE } from '../place/placeLayout'
import { canTilt, markerTilt, pointLook } from '../../utils/pointLook'
import IconFinishField from '../fields/IconFinishField'
import { POINT_KIND_ORDER, POINT_KINDS } from '../place/pointKinds'
import { DEFAULT_SLOT_CROP } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import { useTrackCumKm } from '../../store/selectors'
import { distanceIn, distanceToKm, distanceUnit } from '../../core/units'
import { distanceAt, posAtDistance } from '../../utils/geometry'
import PlaceStopField from '../../features/animation/panel/PlaceStopField'
import type { PhotoMarker, PointStyle, SelectOption, Waypoint, WaypointKind } from '../../types'
import type { TKey } from '../../i18n'

const MARKER_OPTIONS: { value: PhotoMarker; label: TKey }[] = [
  { value: 'polaroid', label: 'placeEditor.markerPolaroid' },
  { value: 'circle', label: 'placeEditor.markerCircle' },
  { value: 'square', label: 'placeEditor.markerFrame' },
  { value: 'film', label: 'placeEditor.markerFilm' },
  { value: 'label', label: 'placeEditor.markerLabel' },
]

const SIZE_OPTIONS: SelectOption<PointStyle['size']>[] = [
  { value: 'S', label: 'S' },
  { value: 'M', label: 'M' },
  { value: 'L', label: 'L' },
]

function PointPhoto({ waypoint }: { waypoint: Waypoint }) {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const pointStyle = useAppStore((s) => s.pointStyle)
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  const updatePointLook = useAppStore((s) => s.updatePointLook)
  const setSharedPointLook = useAppStore((s) => s.setSharedPointLook)
  const resetPointLook = useAppStore((s) => s.resetPointLook)
  const scatterPointTilts = useAppStore((s) => s.scatterPointTilts)
  const anyOwnLook = useAppStore((s) => s.waypoints.some((w) => w.look))
  const loadPhotoFiles = useAppStore((s) => s.loadPhotoFiles)
  const has = photos.some((p) => p.id === waypoint.photoId)
  const crop = waypoint.photoCrop ?? DEFAULT_SLOT_CROP
  const look = pointLook(waypoint, pointStyle)
  return (
    <>
      {photos.length > 0 && (
        <div className="field">
          <span className="field-label" id={`place-photo-${waypoint.id}`}>
            {t('placeEditor.photo')}
          </span>
          {/* Thumbnails, not file names: IMG_4821.jpg says nothing about what is on it. */}
          <div className="place-photo-picker" role="radiogroup" aria-labelledby={`place-photo-${waypoint.id}`}>
            <button
              type="button"
              role="radio"
              aria-checked={!has}
              className="place-photo-none"
              onClick={() => updateWaypoint(waypoint.id, { photoId: undefined, photoCrop: undefined })}
            >
              {t('placeEditor.noPhoto')}
            </button>
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={p.id === waypoint.photoId}
                aria-label={p.name}
                title={p.name}
                onClick={() => p.id !== waypoint.photoId && updateWaypoint(waypoint.id, { photoId: p.id, photoCrop: undefined })}
              >
                <img src={p.thumb} alt="" draggable={false} />
              </button>
            ))}
          </div>
          <p className="hint">{t('placeEditor.dragHint')}</p>
        </div>
      )}
      <FileButton accept="image/*" icon={<IconImage />} onFiles={(files) => files?.length && void loadPhotoFiles([files[0]], { waypoint: waypoint.id })}>
        {has ? t('placeEditor.changePhoto') : t('placeEditor.addPhoto')}
      </FileButton>
      {has && (
        <>
          <Segmented
            label={t('placeEditor.shape')}
            showLabel
            value={look.marker}
            options={MARKER_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
            onChange={(marker) => updatePointLook(waypoint.id, { marker })}
          />
          {look.marker !== 'label' && (
            <Segmented label={t('placeEditor.photoSize')} showLabel value={look.size} options={SIZE_OPTIONS} onChange={(size) => updatePointLook(waypoint.id, { size })} />
          )}
          {canTilt(look.marker) && (
            <>
              <SliderField
                label={t('placeEditor.tilt')}
                unit="°"
                min={-15}
                max={15}
                value={markerTilt(look)}
                defaultValue={markerTilt({ ...look, tilt: undefined })}
                onChange={(tilt) => updatePointLook(waypoint.id, { tilt })}
              />
              <Button size="sm" variant="ghost" onClick={scatterPointTilts}>
                {t('placeEditor.scatter')}
              </Button>
              <p className="hint">{t('placeEditor.scatterHint')}</p>
            </>
          )}
          {waypoint.look ? (
            <div className="button-row">
              <span className="tag tag-outline" title={t('placeEditor.ownLookHint')}>
                {t('placeEditor.ownLook')}
              </span>
              <Button size="sm" variant="ghost" onClick={() => resetPointLook(waypoint.id)}>
                {t('placeEditor.asOthers')}
              </Button>
            </div>
          ) : (
            <p className="hint">{t('placeEditor.sharedLookHint')}</p>
          )}
          <Button size="sm" disabled={!anyOwnLook} onClick={() => setSharedPointLook(waypoint.id)}>
            {t('placeEditor.setForAll')}
          </Button>
          {look.marker !== 'label' && (
            <>
              <SliderField
                label={t('placeEditor.cropZoom')}
                unit="%"
                min={100}
                max={400}
                step={10}
                value={Math.round(crop.zoom * 100)}
                defaultValue={100}
                onChange={(zoom) => updateWaypoint(waypoint.id, { photoCrop: { ...crop, zoom: zoom / 100 } })}
              />
              <p className="hint">{t('placeEditor.cropHint')}</p>
              <Button size="sm" variant="ghost" icon={<IconFit />} disabled={!waypoint.photoCrop} onClick={() => updateWaypoint(waypoint.id, { photoCrop: undefined })}>
                {t('placeEditor.centerCrop')}
              </Button>
            </>
          )}
        </>
      )}
    </>
  )
}

// Where along the route the place sits, in the project's distance unit, counted like the km markers.
function PlacePosition({ waypoint }: { waypoint: Waypoint }) {
  const { t } = useTranslation()
  const cum = useTrackCumKm()
  const range = useAppStore((s) => s.range)
  const units = useAppStore((s) => s.statsContent.units)
  const moveWaypoint = useAppStore((s) => s.moveWaypoint)
  if (!cum || range.end <= range.start) return null
  const start = Math.floor(range.start)
  const end = Math.ceil(range.end)
  const min = Math.floor(distanceIn(distanceAt(cum, range.start), units) * 10) / 10
  const max = Math.ceil(distanceIn(distanceAt(cum, range.end), units) * 10) / 10
  return (
    <>
      <SliderField
        label={t('placeEditor.position')}
        unit={distanceUnit(units)}
        min={min}
        max={max}
        step={0.1}
        value={distanceIn(distanceAt(cum, waypoint.trackPos), units)}
        onChange={(v) => moveWaypoint(waypoint.id, posAtDistance(cum, start, end, distanceToKm(v, units)))}
      />
      <p className="hint">{t('placeEditor.positionHint')}</p>
    </>
  )
}

export default function PlaceEditor({ id }: { id: number }) {
  const { t } = useTranslation()
  const selected = useAppStore((s) => s.waypoints.find((w) => w.id === id))
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)

  if (!selected) return null

  const kindOptions: SelectOption<WaypointKind>[] = POINT_KIND_ORDER.map((kind) => ({ value: kind, label: t(POINT_KINDS[kind].label), icon: <KindIcon kind={kind} /> }))

  return (
    <>
      <Section title={t('placeEditor.labelSection')}>
        <TextField label={t('placeEditor.name')} value={selected.text} onChange={(text) => updateWaypoint(selected.id, { text })} />
        <PlacePosition waypoint={selected} />
        <Segmented
          label={t('placeEditor.kind')}
          showLabel
          wrap
          value={selected.kind}
          options={kindOptions}
          onChange={(kind) => updateWaypoint(selected.id, { kind, ...(kind === 'icon' && !selected.icon ? { icon: 'coffee' as const } : null) })}
        />
        {selected.kind === 'icon' && (
          <>
            <IconField value={selected.icon} onChange={(icon) => updateWaypoint(selected.id, { icon })} />
            <CheckboxField
              label={t('placeEditor.iconAsLabel')}
              checked={!!selected.iconAsLabel}
              onChange={(iconAsLabel) => updateWaypoint(selected.id, { iconAsLabel })}
            />
            {selected.iconAsLabel && <p className="hint">{t('placeEditor.iconAsLabelHint')}</p>}
            <SliderField
              label={t('placeEditor.iconSize')}
              unit="px"
              min={16}
              max={200}
              value={selected.iconSize ?? DEFAULT_ICON_SIZE}
              defaultValue={DEFAULT_ICON_SIZE}
              onChange={(iconSize) => updateWaypoint(selected.id, { iconSize })}
            />
            <IconFinishField />
          </>
        )}
        <FontField value={selected.fontFamily} sample={selected.text} onChange={(fontFamily) => updateWaypoint(selected.id, { fontFamily })} />
        <SliderField
          label={t('placeEditor.textSize')}
          unit="px"
          min={10}
          max={80}
          value={selected.fontSize}
          defaultValue={26}
          onChange={(fontSize) => updateWaypoint(selected.id, { fontSize })}
        />
        <ColorField label={t('placeEditor.color')} value={selected.color} onChange={(color) => updateWaypoint(selected.id, { color })} />
        <CheckboxField label={t('placeEditor.shadow')} checked={selected.shadowEnabled ?? true} onChange={(shadowEnabled) => updateWaypoint(selected.id, { shadowEnabled })} />
        <CheckboxField label={t('placeEditor.leader')} checked={selected.leaderEnabled ?? true} onChange={(leaderEnabled) => updateWaypoint(selected.id, { leaderEnabled })} />
      </Section>
      <Section title={t('placeEditor.photoSection')}>
        <PointPhoto waypoint={selected} />
        <PlaceStopField waypoint={selected} />
        <SpreadPhotosButton block />
      </Section>
    </>
  )
}
