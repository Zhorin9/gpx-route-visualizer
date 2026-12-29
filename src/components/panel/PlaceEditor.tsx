import { useId, useState } from 'react'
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
import { IconChevron, IconFit, IconImage } from '../icons'
import FontField from '../fields/FontField'
import KindIcon from '../place/KindIcon'
import IconField from '../fields/IconField'
import IconSvg from '../place/IconSvg'
import { iconById, type IconId } from '../place/icons'
import { DEFAULT_ICON_SIZE } from '../place/placeLayout'
import { canTilt, markerTilt, pointLook } from '../../utils/pointLook'
import IconFinishField from '../fields/IconFinishField'
import { POINT_KIND_ORDER, POINT_KINDS } from '../place/pointKinds'
import { DEFAULT_SLOT_CROP } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import { useTrackCumKm } from '../../store/selectors'
import { placesOnModel } from '../../store/sceneryData'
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

const BESIDE = (
  <svg viewBox="0 0 28 16" width="28" height="16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
    <path d="M1 13H27" />
    <circle cx="8" cy="13" r="2" fill="currentColor" stroke="none" />
    <path d="M10 10.5 14.5 7.5" />
    <rect x="16.5" y="1" width="8" height="8" rx="2" />
  </svg>
)

const ON_LINE = (
  <svg viewBox="0 0 28 16" width="28" height="16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
    <path d="M1 8H9M19 8H27" />
    <rect x="10" y="4" width="8" height="8" rx="2" />
  </svg>
)

// The chosen icon in one row; the whole set opens under it only while one is being picked.
function IconChoice({ value, open, onToggle, onChange }: { value: IconId; open: boolean; onToggle: () => void; onChange: (icon: IconId) => void }) {
  const { t } = useTranslation()
  const id = useId()
  const label = iconById(value)?.label
  return (
    <>
      <button type="button" className="place-icon-choice" aria-expanded={open} aria-controls={open ? id : undefined} onClick={onToggle}>
        <IconSvg icon={value} size={24} />
        <span className="place-icon-name">{label && t(label)}</span>
        <span className="place-icon-change">{t(open ? 'placeEditor.closeIcons' : 'placeEditor.changeIcon')}</span>
        <IconChevron className={open ? 'chevron' : 'chevron collapsed'} />
      </button>
      {open && (
        <div id={id}>
          <IconField value={value} labelled={false} onChange={onChange} />
        </div>
      )}
    </>
  )
}

function PlaceIcon({ waypoint, icon, onModel, startOpen }: { waypoint: Waypoint; icon: IconId; onModel: boolean; startOpen: boolean }) {
  const { t } = useTranslation()
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  const [open, setOpen] = useState(startOpen)
  const beside = !!waypoint.iconAsLabel
  return (
    <Section title={t('placeEditor.iconSection')}>
      <Segmented
        label={t('placeEditor.iconPlace')}
        showLabel
        value={beside ? 'beside' : 'line'}
        options={[
          { value: 'line', label: t('placeEditor.iconOnLine'), icon: ON_LINE },
          { value: 'beside', label: t('placeEditor.iconBeside'), icon: BESIDE },
        ]}
        onChange={(place) => updateWaypoint(waypoint.id, { iconAsLabel: place === 'beside' })}
      />
      <p className="hint">{t(onModel ? 'placeEditor.iconNotOnModel' : beside ? 'placeEditor.iconBesideHint' : 'placeEditor.iconOnLineHint')}</p>
      <IconChoice value={icon} open={open} onToggle={() => setOpen(!open)} onChange={(next) => updateWaypoint(waypoint.id, { icon: next })} />
      <SliderField
        label={t('placeEditor.iconSize')}
        unit="px"
        min={16}
        max={200}
        value={waypoint.iconSize ?? DEFAULT_ICON_SIZE}
        defaultValue={DEFAULT_ICON_SIZE}
        onChange={(iconSize) => updateWaypoint(waypoint.id, { iconSize })}
      />
      <IconFinishField />
    </Section>
  )
}

export default function PlaceEditor({ id }: { id: number }) {
  const { t } = useTranslation()
  const selected = useAppStore((s) => s.waypoints.find((w) => w.id === id))
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  const onModel = useAppStore((s) => placesOnModel(s) != null)
  const [firstIcon, setFirstIcon] = useState(false)

  if (!selected) return null
  const withIcon = selected.kind === 'icon' && selected.icon
  // The icon stands where the name would, so nothing on the card is written.
  const nameless = withIcon && selected.iconAsLabel && !onModel

  const kindOptions: SelectOption<WaypointKind>[] = POINT_KIND_ORDER.map((kind) => ({ value: kind, label: t(POINT_KINDS[kind].label), icon: <KindIcon kind={kind} icon={selected.icon ?? 'coffee'} /> }))

  return (
    <>
      <Section title={t('placeEditor.pointSection')}>
        <TextField label={t('placeEditor.name')} value={selected.text} onChange={(text) => updateWaypoint(selected.id, { text })} />
        <PlacePosition waypoint={selected} />
        <Segmented
          label={t('placeEditor.kind')}
          showLabel
          wrap
          value={selected.kind}
          options={kindOptions}
          onChange={(kind) => {
            const first = kind === 'icon' && !selected.icon
            setFirstIcon(first)
            updateWaypoint(selected.id, { kind, ...(first ? { icon: 'coffee' as const } : null) })
          }}
        />
      </Section>
      {withIcon && <PlaceIcon key={selected.id} waypoint={selected} icon={withIcon} onModel={onModel} startOpen={firstIcon} />}
      <Section title={t(nameless ? 'placeEditor.lookSection' : 'placeEditor.textSection')}>
        {!nameless && (
          <>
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
          </>
        )}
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
