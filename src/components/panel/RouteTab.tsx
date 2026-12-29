import PinPhotosButton from '../place/PinPhotosButton'
import SpreadPhotosButton from '../place/SpreadPhotosButton'
import { Fragment, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import useInlineEditing from '../../hooks/useInlineEditing'
import { useTranslation } from 'react-i18next'
import ColorField from '../fields/ColorField'
import Button from '../ui/Button'
import { useShallow } from 'zustand/react/shallow'
import FileButton from '../ui/FileButton'
import Section from '../ui/Section'
import Segmented from '../ui/Segmented'
import StatusCard from '../ui/StatusCard'
import GpxErrorCard from '../GpxErrorCard'
import { IconArrowLeft, IconBarChart, IconClose, IconEye, IconEyeOff, IconMap, IconMapPin, IconPlus, IconRoute, IconUpload } from '../icons'
import KindIcon from '../place/KindIcon'
import { panelSections } from '../../core/panel/registry'
import RangeTab from './RangeTab'
import { EffectsSections, LineStyleSections } from './StyleTab'
import RouteHead from './RouteHead'
import { FocusBar, FocusHead } from './Focus'
import type { KeyFamily } from '../../core/canvas/registry'
import PlaceEditor from './PlaceEditor'
import ElementRow from './ElementRow'
import useGpxImport, { GPX_ACCEPT } from '../../hooks/useGpxImport'
import { useHasRoute, useTrackCumKm } from '../../store/selectors'
import { backgroundCarriesRoute, backgroundHidesRoute, modelsBesideRoute, modelsHidingRoute, placesOnModel, terrainInSight } from '../../store/sceneryData'
import { useAppStore } from '../../store/useAppStore'
import { formatDistance } from '../../core/units'
import { distanceAt } from '../../utils/geometry'
import { selectTrack, selectRouteDays } from '../../store/derived'
import type { KmInterval, RoutePart } from '../../types'
import type { TKey } from '../../i18n'
import './RouteTab.css'

// The trip planner's page, added by the travel feature.
const TRIP_PAGE = 'stops'
// Mapa, added by the map feature.
const MAP_PAGE = 'map'

const KM_OPTIONS: { value: string; label: TKey }[] = [
  { value: '10', label: 'routeTab.every10' },
  { value: '25', label: 'routeTab.every25' },
  { value: '50', label: 'routeTab.every50' },
  { value: '0', label: 'routeTab.off' },
]

const LINE_OPTIONS: { value: 'solid' | 'dashed'; label: TKey }[] = [
  { value: 'solid', label: 'routeTab.solid' },
  { value: 'dashed', label: 'routeTab.dashed' },
]

function RouteEmpty() {
  const { t } = useTranslation()
  const gpxError = useAppStore((s) => s.gpxError)
  const setSubTab = useAppStore((s) => s.setSubTab)
  const { importFiles } = useGpxImport()
  if (gpxError) return <GpxErrorCard />
  return (
    <StatusCard
      icon={<IconUpload />}
      title={t('routeTab.emptyTitle')}
      actions={
        <>
          <FileButton accept={GPX_ACCEPT} onFiles={importFiles} variant="primary">
            {t('routeTab.addGpx')}
          </FileButton>
          <Button onClick={() => setSubTab('route', TRIP_PAGE)}>{t('routeTab.planTrip')}</Button>
        </>
      }
    >
      {t('routeTab.emptyText')}
    </StatusCard>
  )
}

function GpxFileButton() {
  const { t } = useTranslation()
  const gpxError = useAppStore((s) => s.gpxError)
  const { importFiles } = useGpxImport()
  return (
    <>
      <FileButton accept={GPX_ACCEPT} onFiles={importFiles} icon={<IconUpload />} block>
        {t('routeTab.changeGpx')}
      </FileButton>
      {gpxError && (
        <p className="error" role="alert">
          {gpxError}
        </p>
      )}
    </>
  )
}

// A map sticker or a model of the land can take the route off the card (it draws its own); here, where the missing route is looked for,
// it says so and brings it back in one step, or takes it off again.
function RouteOnCardNote() {
  const { t } = useTranslation()
  const hiding = useAppStore(useShallow((s) => s.mapStickers.filter((m) => !m.routeOutside).map((m) => m.id)))
  const models = useAppStore(useShallow(modelsHidingRoute))
  const beside = useAppStore(useShallow(modelsBesideRoute))
  const land = useAppStore(terrainInSight)
  const covered = useAppStore(backgroundHidesRoute)
  const carried = useAppStore(backgroundCarriesRoute)
  if (covered)
    return (
      <div className="route-hidden-note" role="status">
        <p className="hint">{t(land ? 'routeTab.hiddenByModel' : 'routeTab.hiddenByMountains')}</p>
        <Button size="sm" onClick={() => useAppStore.getState().showRouteOnBackground()}>
          {t('routeTab.showOnCard')}
        </Button>
      </div>
    )
  if (!hiding.length && !models.length) {
    if (!carried && !beside.length) return null
    const hide = () => {
      const s = useAppStore.getState()
      s.startDraft()
      if (carried) s.showRouteOnBackground(false)
      for (const id of beside) s.updateTerrainModel(id, { routeOutside: false })
      s.endDraft(true)
    }
    return (
      <div className="route-hidden-note" role="status">
        <p className="hint">{t(land || beside.length ? 'routeTab.besideModel' : 'routeTab.besideMountains')}</p>
        <Button size="sm" onClick={hide}>
          {t('routeTab.hideOnCard')}
        </Button>
      </div>
    )
  }
  const show = () => {
    const s = useAppStore.getState()
    s.startDraft()
    for (const id of hiding) s.updateMapSticker(id, { routeOutside: true })
    for (const id of models) s.updateTerrainModel(id, { routeOutside: true })
    s.endDraft(true)
  }
  return (
    <div className="route-hidden-note" role="status">
      <p className="hint">{hiding.length ? t('routeTab.hiddenBySticker', { count: hiding.length }) : t('routeTab.hiddenByModel')}</p>
      <Button size="sm" onClick={show}>
        {t('routeTab.showOnCard')}
      </Button>
    </div>
  )
}

function RoutesSection() {
  const { t } = useTranslation()
  const track = useAppStore(selectTrack)
  const days = useAppStore(selectRouteDays)
  const routeStyle = useAppStore((s) => s.routeStyle)
  const updatePart = useAppStore((s) => s.updatePart)
  const removePart = useAppStore((s) => s.removePart)
  const loadGpxFile = useAppStore((s) => s.loadGpxFile)
  const cum = useTrackCumKm()
  const [selectedId, setSelectedId] = useState<number | null>(null)

  if (!track || !cum) return null

  const multi = days.length > 1
  // A planned leg is named by its places; a file is one day of the trip.
  const rows: { id: number; name: string; km: number; color: string; visible: boolean }[] = multi
    ? days.map((d, i) => ({ id: d.id, name: d.plan ? d.name : t('routeTab.dayName', { n: i + 1, name: d.name }), km: cum[d.endIdx] - cum[d.startIdx], color: d.color, visible: d.visible }))
    : [{ id: 0, name: track.name ?? t('routeTab.unnamedRoute'), km: cum[cum.length - 1], color: routeStyle.color, visible: true }]
  const total = multi ? cum[cum.length - 1] : 0
  const selected: RoutePart | undefined = multi ? (days.find((d) => d.id === selectedId) ?? days[0]) : undefined

  return (
    <Section title={t('routeTab.daysAndFiles')} collapseId="route-days" startCollapsed summary={multi ? t('routeHead.days', { count: days.length }) : t('routeTab.oneFile')}>
      {multi && <p className="hint">{t('routeTab.total', { km: formatDistance(total, 'metric', 1) })}</p>}
      <div className="item-list" role="listbox" aria-label={t('routeTab.routes')}>
        {rows.map((row, i) => (
          <div key={row.id} className={multi && row.id === selected?.id ? 'day-row active' : 'day-row'}>
            <button type="button" className="day-row-main" disabled={!multi} aria-selected={multi && row.id === selected?.id} onClick={() => setSelectedId(row.id)}>
              <span className="day-dot" style={{ background: row.color }} />
              <span className="day-name">{row.name}</span>
              <span className="day-km">{formatDistance(row.km, 'metric', 1)}</span>
            </button>
            {multi && (
              <>
                <button
                  type="button"
                  className="day-icon-btn"
                  aria-label={row.visible ? t('routeTab.hideDay', { n: i + 1 }) : t('routeTab.showDay', { n: i + 1 })}
                  onClick={() => updatePart(row.id, { visible: !row.visible })}
                >
                  {row.visible ? <IconEye /> : <IconEyeOff />}
                </button>
                <button type="button" className="day-icon-btn" aria-label={t('routeTab.removeDay', { n: i + 1 })} onClick={() => removePart(row.id)}>
                  <IconClose width={14} height={14} />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
      <GpxFileButton />
      <FileButton
        accept={GPX_ACCEPT}
        multiple
        icon={<IconUpload />}
        block
        onFiles={async (files) => {
          for (const file of Array.from(files ?? [])) await loadGpxFile(file, true)
        }}
      >
        {t('routeTab.addGpxDay')}
      </FileButton>

      {selected && (
        <>
          <h6 className="subhead">{t('routeTab.selected', { name: selected.plan ? selected.name : t('routeTab.day',{ n: days.indexOf(selected) + 1 }) })}</h6>
          <ColorField label={t('routeTab.lineColor')} value={selected.color} onChange={(color) => updatePart(selected.id, { color })} />
          <Segmented
            label={t('routeTab.lineStyle')}
            value={selected.dashed ? 'dashed' : 'solid'}
            options={LINE_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
            onChange={(v) => updatePart(selected.id, { dashed: v === 'dashed' })}
          />
        </>
      )}
    </Section>
  )
}

function MarkersSection() {
  const { t } = useTranslation()
  const interval = useAppStore((s) => s.kmInterval)
  const setKmInterval = useAppStore((s) => s.setKmInterval)
  return (
    <Section title={t('routeTab.kmMarkers')}>
      <Segmented
        label={t('routeTab.kmMarkers')}
        value={String(interval)}
        options={KM_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
        onChange={(v) => setKmInterval(Number(v) as KmInterval)}
      />
    </Section>
  )
}

// `open`: the place whose settings fold out under its row, when they open in the list.
// On a model a place is a board, and the flat line comes back only to take the click.
function PlacesOnModelNote({ adding }: { adding: boolean }) {
  const { t } = useTranslation()
  const model = useAppStore(useShallow(placesOnModel))
  if (!model) return null
  const { key, boards } = model
  const named = boards === 'names' || boards === 'both'
  return (
    <div className="route-hidden-note" role="status">
      <p className="hint">{t(adding ? 'routeTab.modelAdding' : named ? 'routeTab.modelPlaces' : 'routeTab.modelNoNames')}</p>
      {!named && (
        <Button size="sm" onClick={() => useAppStore.getState().updateTerrainScene(key, { settings: { boards: boards === 'photos' ? 'both' : 'names' } })}>
          {t('routeTab.modelShowNames')}
        </Button>
      )}
    </div>
  )
}

function PoiSection({ open }: { open: number | null }) {
  const { t } = useTranslation()
  const waypoints = useAppStore((s) => s.waypoints)
  const adding = useAppStore((s) => s.addingWaypoint)
  const select = useAppStore((s) => s.select)
  const setAddingWaypoint = useAppStore((s) => s.setAddingWaypoint)
  const scatterPointTilts = useAppStore((s) => s.scatterPointTilts)
  const withPhoto = useAppStore((s) => s.waypoints.filter((w) => s.photos.some((p) => p.id === w.photoId)).length)
  const cum = useTrackCumKm()
  const units = useAppStore((s) => s.statsContent.units)
  // Counted like the place editor's slider and the km markers.
  const at = (pos: number) => (cum ? formatDistance(distanceAt(cum, pos), units, 1) : '')
  // Along the route, as a map legend lists stops: from the start, each with its kilometre.
  const ordered = [...waypoints].sort((a, b) => a.trackPos - b.trackPos)

  return (
    <Section title={t('routeTab.places')}>
      {ordered.length > 0 && (
        <div className="legend-list" role="listbox" aria-label={t('routeTab.places')}>
          {ordered.map((w) => (
            <Fragment key={w.id}>
              <ElementRow
                icon={<KindIcon kind={w.kind} icon={w.icon} />}
                family="route"
                label={w.text || t('routeTab.emptyPlace')}
                meta={t('elementsTab.kindPlace')}
                active={w.id === open}
                onClick={() => select(w.id === open ? null : { kind: 'waypoint', id: w.id })}
                legend={at(w.trackPos)}
              />
              {w.id === open && (
                <InlineRow key={w.id}>
                  <PlaceFocus id={w.id} inline />
                </InlineRow>
              )}
            </Fragment>
          ))}
        </div>
      )}
      <Button pressed={adding} icon={<IconPlus />} block onClick={() => setAddingWaypoint(!adding)}>
        {adding ? t('common.cancel') : t('routeTab.addPoint')}
      </Button>
      <PlacesOnModelNote adding={adding} />
      {withPhoto > 1 && (
        <Button size="sm" variant="ghost" title={t('placeEditor.scatterHint')} onClick={scatterPointTilts}>
          {t('placeEditor.scatter')}
        </Button>
      )}
      <PinPhotosButton />
      <SpreadPhotosButton block />
    </Section>
  )
}

// Settings folded out under a row; a place picked on the card brings its row into sight when it is off the panel.
function InlineRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.previousElementSibling?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <div ref={ref} className="legend-inline" role="region">
      {children}
    </div>
  )
}

// A place picked on the card or in the list takes the page, as a text takes Teksty; or, in the list, folds out.
function PlaceFocus({ id, inline = false }: { id: number; inline?: boolean }) {
  const { t } = useTranslation()
  const place = useAppStore((s) => s.waypoints.find((w) => w.id === id))
  const deleteWaypoint = useAppStore((s) => s.deleteWaypoint)
  const cum = useTrackCumKm()
  const units = useAppStore((s) => s.statsContent.units)
  if (!place) return null
  const km = cum ? formatDistance(distanceAt(cum, place.trackPos), units, 1) : null
  return (
    <div className={inline ? 'place-inline' : 'element-focus'}>
      <FocusBar inline={inline} backLabel={t('routeTab.onRoute')} backTitle={t('routeTab.backToOnRoute')} onDelete={() => deleteWaypoint(id)} deleteLabel={t('placeEditor.delete')} />
      {!inline && (
        <FocusHead meta={km == null ? t('elementsTab.kindPlace') : `${t('elementsTab.kindPlace')} · ${km}`}>
          <p className="focus-name">{place.text || t('routeTab.emptyPlace')}</p>
        </FocusHead>
      )}
      <PlaceEditor id={id} />
    </div>
  )
}

function SectionsInside({ page }: { page: string }) {
  const mode = useAppStore((s) => s.mode)
  return panelSections('route', mode)
    .filter((s) => s.insidePage === page)
    .map((s) => <s.Component key={s.id} />)
}

function LinePage() {
  const { t } = useTranslation()
  const effects = useEffectsSummary()
  const range = useRangeSummary()
  return (
    <>
      <RouteOnCardNote />
      <LineStyleSections />
      <SectionsInside page="line" />
      <Section title={t('routeTab.effects')} collapseId="route-effects" startCollapsed summary={effects}>
        <div className="fold-body">
          <EffectsSections />
        </div>
      </Section>
      <Section title={t('routeTab.rangeFold')} collapseId="route-range" startCollapsed summary={range}>
        <div className="fold-body">
          <RangeTab />
        </div>
      </Section>
      <RoutesSection />
    </>
  )
}

// What Efekty holds, for its folded heading: "kontur · poświata", or that nothing is on.
function useEffectsSummary(): string {
  const { t } = useTranslation()
  const style = useAppStore((s) => s.routeStyle)
  const on = [style.pen && t('styleTab.lookPen'), style.echo && t('styleTab.lookEcho'), style.casing && t('styleTab.lookCasing'), style.glowEnabled && t('styleTab.glowSection')].filter(Boolean)
  return on.length ? on.join(' · ').toLowerCase() : t('styleTab.noEffects')
}

// "cała trasa", or the kilometres of the part shown.
function useRangeSummary(): string {
  const { t } = useTranslation()
  const cum = useTrackCumKm()
  const range = useAppStore((s) => s.range)
  if (!cum) return ''
  const last = cum.length - 1
  if (range.start <= 0 && range.end >= last) return t('routeTab.wholeRoute')
  const km = (i: number) => formatDistance(cum[Math.max(0, Math.min(last, i))], 'metric', 1)
  return `${km(range.start)} – ${km(range.end)}`
}

function DataPage() {
  return <SectionsInside page="data" />
}

function OnRoutePage() {
  const focus = useAppStore((s) => (s.selection?.kind === 'waypoint' ? s.selection.id : null))
  const exists = useAppStore((s) => focus != null && s.waypoints.some((w) => w.id === focus))
  const inline = useInlineEditing()
  const open = focus != null && exists ? focus : null
  if (open != null && !inline) return <PlaceFocus key={open} id={open} />
  return (
    <>
      <PoiSection open={open} />
      <MarkersSection />
      <SectionsInside page="onRoute" />
    </>
  )
}

interface RoutePage {
  id: string
  label: TKey
  family: KeyFamily
  icon: ReactNode
  Component: ComponentType
}

const OWN_PAGES: RoutePage[] = [
  { id: 'line', label: 'routeTab.line', family: 'text', icon: <IconRoute />, Component: LinePage },
  { id: 'onRoute', label: 'routeTab.onRoute', family: 'route', icon: <IconMapPin />, Component: OnRoutePage },
  { id: 'data', label: 'routeTab.data', family: 'data', icon: <IconBarChart />, Component: DataPage },
]

// Pages that were folded into others keep working from old projects and links.
const MOVED: Record<string, string> = { effects: 'line', range: 'line', sections: 'onRoute' }

function RoutePages() {
  const { t } = useTranslation()
  const mode = useAppStore((s) => s.mode)
  const chosen = useAppStore((s) => s.subTabs.route)
  const setSubTab = useAppStore((s) => s.setSubTab)
  const map = panelSections('route', mode).find((p) => p.id === MAP_PAGE)
  const pages: RoutePage[] = map ? [...OWN_PAGES, { id: map.id, label: map.label, family: 'map', icon: <IconMap />, Component: map.Component }] : OWN_PAGES
  const wanted = chosen && (MOVED[chosen] ?? chosen)
  const active = pages.find((p) => p.id === wanted) ?? pages[0]
  return (
    <>
      <div className="subtabs route-pages" role="tablist" aria-label={t('subTabs.label')}>
        <div className="subtabs-row" role="presentation">
          {pages.map((page) => (
            <button
              key={page.id}
              type="button"
              role="tab"
              id={`route-page-${page.id}`}
              aria-selected={page.id === active.id}
              aria-controls="route-page"
              data-family={page.family}
              className={page.id === active.id ? 'subtab active' : 'subtab'}
              onClick={() => setSubTab('route', page.id)}
            >
              <span className="subtab-icon">{page.icon}</span>
              {t(page.label)}
            </button>
          ))}
        </div>
      </div>
      <div className="focus-page" role="tabpanel" id="route-page" aria-labelledby={`route-page-${active.id}`}>
        <active.Component />
      </div>
    </>
  )
}

// The trip planner is a way of making the route, not a part of its look: it opens from the head and has a way back.
function TripPage({ Component }: { Component: ComponentType }) {
  const { t } = useTranslation()
  const setSubTab = useAppStore((s) => s.setSubTab)
  return (
    <>
      <div className="focus-bar">
        <button type="button" className="focus-back" onClick={() => setSubTab('route', 'line')}>
          <IconArrowLeft />
          <span>{t('routeTab.backToRoute')}</span>
        </button>
      </div>
      <Component />
    </>
  )
}

export default function RouteTab() {
  const hasRoute = useHasRoute()
  const mode = useAppStore((s) => s.mode)
  const planning = useAppStore((s) => s.subTabs.route === TRIP_PAGE)
  // A trip planned from stops alone, without a GPX file, opens on its plan.
  const tripOnly = useAppStore((s) => s.subTabs.route === undefined && (s.routeSource?.parts ?? []).every((p) => p.plan))
  const trip = panelSections('route', mode).find((p) => p.id === TRIP_PAGE)
  // Without a route only the trip planner works, so it is shown alone.
  if (!hasRoute) return planning && trip ? <trip.Component /> : <RouteEmpty />
  if (trip && (planning || tripOnly)) return <TripPage Component={trip.Component} />
  return (
    <>
      <RouteHead onPlan={trip ? () => useAppStore.getState().setSubTab('route', TRIP_PAGE) : undefined} />
      <RoutePages />
    </>
  )
}
