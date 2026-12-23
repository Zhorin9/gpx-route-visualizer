import { useTranslation } from 'react-i18next'
import Button from '../../../components/ui/Button'
import Section from '../../../components/ui/Section'
import Segmented from '../../../components/ui/Segmented'
import { IconEye, IconEyeOff, IconPlus, IconSlides } from '../../../components/icons'
import { formatClock } from '../../../utils/format'
import { useAppStore } from '../../../store/useAppStore'
import type { DateFormat } from '../../../types'
import { figuresText, gainText, kmText, nameText } from '../bars'
import { dateLabel, dateLine } from '../dates'
import { DAYS_PER_SLIDE, autoFirstDate, shownRows, tripTotals, withDayEdit, withExtraDay, withPhotoDays, type DayRow } from '../model'
import { tripSlides, daysOf } from '../../../utils/series'
import { AutoDateField } from './fields'
import { PictureThumb } from './Pictures'
import useDays, { type Days } from './useDays'

const FORMATS: DateFormat[] = ['date', 'weekday', 'number']

function Row({ row, days }: { row: DayRow; days: Days }) {
  const { t } = useTranslation()
  const setOpenDay = useAppStore((s) => s.setOpenDay)
  const { poster, layout, roles, scene, change } = days
  const place = row.kind === 'place'
  // A hidden day has no number of its own; its date says which one it is.
  const label = place ? { big: row.time != null ? formatClock(row.time) : String(row.n || '·'), small: '' } : dateLabel(row.date, row.n || 1, row.n ? poster.dateFormat : 'date')
  const name = nameText({ ...row, n: row.n || days.rows.indexOf(row) + 1 })
  const figures = figuresText(row, scene.units, poster) || t(row.name.trim() ? 'daysTab.noFigures' : 'daysTab.describe')
  const toggle = t(place ? (row.hidden ? 'daysTab.showPlace' : 'daysTab.hidePlace') : row.hidden ? 'daysTab.show' : 'daysTab.hide')
  return (
    <li className={row.hidden ? 'days-row is-hidden' : 'days-row'}>
      <button type="button" className="days-row-open" onClick={() => setOpenDay(row.key)}>
        <span className={place && row.time != null ? 'days-date is-clock' : 'days-date'} style={{ background: roles.deep, color: roles.onDeep }}>
          <b>{label.big}</b>
          {label.small && <i>{label.small}</i>}
        </span>
        <span className="days-row-text">
          <b>{name}</b>
          <span>{figures}</span>
        </span>
        {layout === 'bars' && <PictureThumb picture={row.picture} shape={row.shape} roles={roles} />}
      </button>
      <button
        type="button"
        className="element-row-action"
        aria-label={`${toggle}: ${name}`}
        title={toggle}
        aria-pressed={row.hidden}
        onClick={() => change(`hide:${row.key}`, (p) => withDayEdit(p, row.key, { hidden: row.hidden ? undefined : true }))}
      >
        {row.hidden ? <IconEyeOff /> : <IconEye />}
      </button>
    </li>
  )
}

export default function DaysList() {
  const { t } = useTranslation()
  const days = useDays()
  const { index, poster, scene, rows, places, change } = days
  const setOpenDay = useAppStore((s) => s.setOpenDay)
  const addRestOfDays = useAppStore((s) => s.addRestOfDays)
  const slides = useAppStore((s) => s.slides)
  const totals = tripTotals(scene.trip, poster)
  const shown = shownRows(rows)
  const first = autoFirstDate(scene.trip, poster)
  const firstRow = shown[0]
  const pages = Math.ceil(shown.length / DAYS_PER_SLIDE)
  const covered = new Set(tripSlides(slides, index).map((i) => daysOf(slides[i])?.page ?? 0))
  const uncovered = Array.from({ length: pages }, (_, p) => p).some((p) => !covered.has(p))
  const withPhotos = withPhotoDays(poster, scene.trip)
  const canUsePhotos = !scene.route && scene.trip.photos.length > 0
  const sum = [totals.km != null && kmText(totals.km, scene.units), totals.gain != null && gainText(totals.gain, scene.units)].filter(Boolean).join(' · ')

  function add() {
    const { poster: next, key } = withExtraDay(poster, scene.trip)
    change(`add:${key}`, () => next)
    setOpenDay(key)
  }

  return (
    <>
      <div>
        <div className="legend-head">
          <h2>{places ? t('daysTab.places') : t('days.count', { count: totals.days })}</h2>
          <span className="legend-order">{sum || t('daysTab.noRoute')}</span>
        </div>
        {rows.length > 0 && (
          <ul className="days-list">
            {rows.map((row) => (
              <Row key={row.key} row={row} days={days} />
            ))}
          </ul>
        )}
      </div>
      {places ? <p className="hint">{t('daysTab.placesList')}</p> : rows.length === 0 && <p className="hint">{t('daysTab.emptyList')}</p>}
      {uncovered && (
        <div className="days-rest">
          <p className="hint">{t('daysTab.restHint', { max: DAYS_PER_SLIDE })}</p>
          <Button block variant="primary" icon={<IconSlides />} onClick={() => addRestOfDays(index, pages)}>
            {t('daysTab.rest')}
          </Button>
        </div>
      )}
      <div className="days-add">
        <Button block icon={<IconPlus />} onClick={add}>
          {t(scene.route ? 'daysTab.addNoRoute' : 'daysTab.add')}
        </Button>
        {canUsePhotos && withPhotos !== poster && (
          <Button block variant="ghost" onClick={() => change('photos', () => withPhotos)}>
            {t('daysTab.fromPhotos')}
          </Button>
        )}
        {canUsePhotos && !rows.length && withPhotos === poster && <p className="hint">{t('daysTab.fromPhotosNone')}</p>}
      </div>
      {!places && rows.length > 0 && (
        <Section title={t('daysTab.dates')}>
          <AutoDateField
            label={t('daysTab.firstDate')}
            value={poster.firstDate ?? first ?? ''}
            auto={first ? dateLine(first, 1) : ''}
            source={first ? t(rows.some((r) => r.auto.dateFrom === 'gpx') ? 'daysTab.fromGpx' : 'daysTab.fromPhoto') : undefined}
            edited={!!poster.firstDate}
            onReset={() => change('firstDate', (p) => ({ ...p, firstDate: undefined }))}
            onChange={(iso) => change('firstDate', (p) => ({ ...p, firstDate: iso === first ? undefined : iso }))}
          />
          <p className="hint">{t('daysTab.firstDateHint')}</p>
          <Segmented
            label={t('daysTab.dateFormat')}
            showLabel
            value={poster.dateFormat ?? 'date'}
            options={FORMATS.map((value) => ({ value, label: dateLine(firstRow?.date ?? '2026-06-12', 1, value) }))}
            onChange={(dateFormat) => change('dateFormat', (p) => ({ ...p, dateFormat }))}
          />
        </Section>
      )}
    </>
  )
}
