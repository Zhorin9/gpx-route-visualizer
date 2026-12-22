import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FocusBar } from '../../../components/panel/Focus'
import '../../../components/panel/Photos.css'
import Button from '../../../components/ui/Button'
import FileButton from '../../../components/ui/FileButton'
import Segmented from '../../../components/ui/Segmented'
import Section from '../../../components/ui/Section'
import SliderField from '../../../components/fields/SliderField'
import { IconArrowLeft, IconEye, IconEyeOff, IconUpload } from '../../../components/icons'
import { distanceIn, distanceToKm, distanceUnit, heightIn, heightUnit } from '../../../core/units'
import { useAppStore } from '../../../store/useAppStore'
import type { DayEdit, StampShape } from '../../../types'
import type { Box } from '../../../utils/geometry'
import { barsLayout, drawRow } from '../bars'
import { SHORT_MAX, autoShort, boardColors, boardLayout, drawBoardRow, shortName } from '../board'
import { STAMPS_LOOK, autoStampText, bookColors, bookLayout, drawStampCell, stampWords } from '../book'
import { dateLine } from '../dates'
import { barsInput } from '../draw'
import { DAYS_PER_SLIDE, withDayEdit, withoutDay, type DayRow } from '../model'
import { STAMP_MAX, STAMP_SHAPES } from '../stamps'
import { AutoDateField, AutoNumberField, AutoTextField } from './fields'
import { plainNumber } from './numbers'
import { ShapeThumb } from './Pictures'
import type { Days } from './useDays'

const measuring = document.createElement('canvas').getContext('2d')

const SHAPES: Record<StampShape, string> = {
  circle: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18Z',
  hexagon: 'M7 4h10l5 8-5 8H7L2 12Z',
  triangle: 'M12 3 22 20H2Z',
  oval: 'M12 5C6 5 2 8 2 12s4 7 10 7 10-3 10-7-4-7-10-7Z',
  rect: 'M3 6h18v12H3Z',
}

// The rows of the slide this one is on; a hidden day stands where it would come back.
function neighbours(row: DayRow, all: DayRow[]) {
  const shown = all.filter((r) => !r.hidden || r.key === row.key)
  const at = shown.findIndex((r) => r.key === row.key)
  const from = at - (at % DAYS_PER_SLIDE)
  return { rows: shown.slice(from, from + DAYS_PER_SLIDE), place: at - from }
}

function StampSection({ row, days, set }: { row: DayRow; days: Days; set: (field: string, patch: Partial<DayEdit>) => void }) {
  const { t } = useTranslation()
  if (!measuring) return null
  const { rows, place } = neighbours(row, days.rows)
  const input = barsInput(measuring, days.slide, days.scene)
  const shapeOf = (r: DayRow) => bookLayout(measuring!, { ...input, rows: rows.map((x, i) => (i === place ? r : x)) }).stamps[place].plan.shape
  const asked = row.edit.stamp
  const auto = shapeOf({ ...row, edit: { ...row.edit, stamp: undefined } })
  const words = autoStampText(row)
  return (
    <>
      <AutoTextField
        label={t('daysTab.stampText')}
        value={stampWords(row)}
        auto={words}
        source={words ? t(row.edit.short?.trim() ? 'daysTab.fromBoard' : row.to.trim() ? 'daysTab.fromTo' : 'daysTab.fromName') : undefined}
        edited={row.edit.stampText !== undefined}
        maxLength={STAMP_MAX}
        onReset={() => set('stampText', { stampText: undefined })}
        onChange={(value) => set('stampText', { stampText: value === words ? undefined : value })}
      />
      <div>
        <Segmented
          label={t('daysTab.shape')}
          showLabel
          iconOnly
          value={asked ?? auto}
          options={STAMP_SHAPES.map((value) => ({
            value,
            label: t(`daysTab.shape_${value}`),
            icon: (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d={SHAPES[value]} />
              </svg>
            ),
          }))}
          onChange={(stamp) => set('stamp', { stamp })}
        />
        {asked && (
          <button type="button" className="field-reset" onClick={() => set('stamp', { stamp: undefined })}>
            {t('daysTab.restore', { value: t(`daysTab.shape_${auto}`) })}
          </button>
        )}
        {asked && shapeOf(row) !== asked && <p className="hint">{t('daysTab.shapeTooSmall')}</p>}
      </div>
    </>
  )
}

// The row as the slide draws it, cut out of a real layout, so it never says anything the slide won't.
function LiveRow({ row, days }: { row: DayRow; days: Days }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const input = barsInput(ctx, days.slide, days.scene)
    const { rows, place } = neighbours(row, days.rows)
    const cut = (box: Box, pad: number) => {
      const k = (canvas.clientWidth * window.devicePixelRatio) / (box.w + pad * 2)
      canvas.width = Math.round((box.w + pad * 2) * k)
      canvas.height = Math.round((box.h + pad * 2) * k)
      ctx.scale(k, k)
      ctx.translate(pad - box.x, pad - box.y)
    }
    if (days.layout === 'board') {
      const line = boardLayout(ctx, { ...input, rows }).rows[place]
      const colors = boardColors(input.roles)
      cut(line.box, 20)
      ctx.fillStyle = colors.ground
      ctx.fillRect(line.box.x - 20, line.box.y - 20, line.box.w + 40, line.box.h + 40)
      drawBoardRow(ctx, line, colors)
      return
    }
    if (days.layout === 'stamps') {
      const stamp = bookLayout(ctx, { ...input, rows }).stamps[place]
      cut(stamp.box, 2)
      drawStampCell(ctx, stamp, bookColors(input.roles, input.preset === STAMPS_LOOK), input.version ?? 0)
      return
    }
    const bar = barsLayout(ctx, { ...input, rows }).rows[place]
    cut(bar.box, 0)
    drawRow(ctx, bar, input, Math.max(1, ...rows.flatMap((r) => r.profile ?? [])))
  })
  return <canvas ref={ref} className={['days-live', days.layout === 'stamps' && 'is-page', row.hidden && 'is-hidden'].filter(Boolean).join(' ')} aria-hidden="true" />
}

function PictureSection({ row, days, set }: { row: DayRow; days: Days; set: (field: string, patch: Partial<DayEdit>) => void }) {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const loadPhotoFiles = useAppStore((s) => s.loadPhotoFiles)
  const [all, setAll] = useState(false)
  const usable = photos.filter((p) => !p.missing)
  const near = [...new Set([...row.photos, ...(typeof row.picture === 'number' ? [row.picture] : [])])]
  const list = all ? usable : near.flatMap((id) => usable.find((p) => p.id === id) ?? [])
  const pick = (picture: DayEdit['picture']) => set('picture', { picture: picture === row.auto.picture ? undefined : picture, crop: undefined })
  const crop = row.edit.crop ?? { zoom: 1, offsetX: 0, offsetY: 0 }

  async function upload(files: FileList | null) {
    if (!files?.length) return
    const known = new Set(useAppStore.getState().photos.map((p) => p.id))
    await loadPhotoFiles([files[0]])
    const added = useAppStore.getState().photos.find((p) => !known.has(p.id))
    if (added) pick(added.id)
  }

  return (
    <Section
      title={t('daysTab.picture')}
      actions={
        row.edit.picture !== undefined && (
          <button type="button" className="field-reset" onClick={() => set('picture', { picture: undefined, crop: undefined })}>
            {t('daysTab.restorePicture')}
          </button>
        )
      }
    >
      <ul className="slot-library days-pictures" aria-label={t('daysTab.picture')}>
        {(row.shape || row.auto.picture != null || row.picture != null) && (
          <li>
            <button
              type="button"
              className={typeof row.picture === 'number' ? 'slot-library-photo' : 'slot-library-photo here'}
              aria-pressed={typeof row.picture !== 'number'}
              aria-label={t(row.shape ? 'daysTab.routeShape' : 'daysTab.noPicture')}
              title={t(row.shape ? 'daysTab.routeShape' : 'daysTab.noPicture')}
              onClick={() => pick('route')}
            >
              {row.shape ? <ShapeThumb shape={row.shape} roles={days.roles} /> : <span className="days-none" />}
            </button>
          </li>
        )}
        {list.map((photo) => (
          <li key={photo.id}>
            <button
              type="button"
              className={photo.id === row.picture ? 'slot-library-photo here' : 'slot-library-photo'}
              aria-pressed={photo.id === row.picture}
              aria-label={photo.name}
              title={photo.name}
              onClick={() => photo.id !== row.picture && pick(photo.id)}
            >
              <img src={photo.thumb} alt="" draggable={false} />
            </button>
          </li>
        ))}
      </ul>
      {typeof row.picture === 'number' && (
        <>
          <SliderField
            label={t('daysTab.zoom')}
            unit="%"
            min={100}
            max={400}
            step={10}
            value={Math.round(crop.zoom * 100)}
            defaultValue={100}
            onChange={(v) => set('crop', { crop: { ...crop, zoom: v / 100 } })}
          />
          <p className="hint">{t('daysTab.pictureHint')}</p>
        </>
      )}
      {usable.length > near.length && (
        <Button block onClick={() => setAll(!all)}>
          {t(all ? 'daysTab.lessPhotos' : 'daysTab.allPhotos')}
        </Button>
      )}
      <FileButton accept="image/*" block variant="ghost" icon={<IconUpload />} onFiles={(files) => void upload(files)}>
        {t('daysTab.upload')}
      </FileButton>
    </Section>
  )
}

export default function DayFocus({ row, days }: { row: DayRow; days: Days }) {
  const { t } = useTranslation()
  const setOpenDay = useAppStore((s) => s.setOpenDay)
  const { rows, scene, layout, change } = days
  const { units } = scene
  const { auto, edit } = row
  const at = rows.indexOf(row)
  const place = row.kind === 'place'
  const set = (field: string, patch: Partial<DayEdit>) => change(`${field}:${row.key}`, (p) => withDayEdit(p, row.key, patch))

  const text = (field: 'name' | 'from' | 'to', source?: string) => (
    <AutoTextField
      label={t(`daysTab.${field}`)}
      value={row[field]}
      auto={auto[field]}
      source={auto[field] ? source : undefined}
      edited={edit[field] !== undefined}
      placeholder={field === 'name' && !place ? t('days.unnamed', { n: row.n || at + 1 }) : undefined}
      onReset={() => set(field, { [field]: undefined })}
      onChange={(value) => set(field, { [field]: value === auto[field] ? undefined : value })}
    />
  )
  const number = (field: 'km' | 'gain', digits: number, unit: string, shown: (v: number) => number, stored: (v: number) => number) => {
    const autoShown = auto[field] == null ? null : shown(auto[field])
    return (
      <AutoNumberField
        label={t(`daysTab.${field}`)}
        value={row[field] == null ? null : shown(row[field])}
        digits={digits}
        unit={unit}
        auto={autoShown == null ? '' : `${plainNumber(autoShown, digits)} ${unit}`}
        source={autoShown == null ? undefined : t('daysTab.fromGpx')}
        edited={edit[field] !== undefined}
        onReset={() => set(field, { [field]: undefined })}
        onChange={(value) => {
          const same = value == null ? autoShown == null : autoShown != null && plainNumber(value, digits) === plainNumber(autoShown, digits)
          set(field, { [field]: same ? undefined : value == null ? null : stored(value) })
        }}
      />
    )
  }
  const step = (by: number, label: 'daysTab.prev' | 'daysTab.next') => (
    <button type="button" className="element-row-action" aria-label={t(label)} title={t(label)} disabled={!rows[at + by]} onClick={() => setOpenDay(rows[at + by].key)}>
      <IconArrowLeft style={by > 0 ? { transform: 'scaleX(-1)' } : undefined} />
    </button>
  )

  return (
    <div className="element-focus">
      <FocusBar
        backLabel={t(place ? 'daysTab.places' : 'daysTab.all')}
        backTitle={t('daysTab.backTitle')}
        onBack={() => setOpenDay(null)}
        onDelete={
          row.kind === 'extra'
            ? () => {
                change(`remove:${row.key}`, (p) => withoutDay(p, row.key))
                setOpenDay(null)
              }
            : undefined
        }
        deleteLabel={t('daysTab.remove')}
        deleteTitle={t('daysTab.remove')}
      >
        <span className="days-steps">
          {step(-1, 'daysTab.prev')}
          <span aria-live="polite" title={place ? undefined : t('daysTab.nav', { n: at + 1, total: rows.length })}>
            {at + 1}/{rows.length}
          </span>
          {step(1, 'daysTab.next')}
        </span>
      </FocusBar>
      <LiveRow row={row} days={days} />
      <div className="focus-page" key={row.key}>
        {text('name', t(place || (auto.from && auto.name.startsWith(auto.from)) ? 'daysTab.fromPlaces' : 'daysTab.fromGpx'))}
        {layout === 'board' && (
          <AutoTextField
            label={t('daysTab.short')}
            value={shortName(row)}
            auto={autoShort(row)}
            source={autoShort(row) ? t(row.to.trim() ? 'daysTab.fromTo' : 'daysTab.fromName') : undefined}
            edited={edit.short !== undefined}
            maxLength={SHORT_MAX}
            onReset={() => set('short', { short: undefined })}
            onChange={(short) => set('short', { short: short === autoShort(row) ? undefined : short })}
          />
        )}
        {layout === 'stamps' && <StampSection row={row} days={days} set={set} />}
        {!place && (
          <>
            <AutoDateField
              label={t('daysTab.date')}
              value={row.date ?? ''}
              auto={auto.date ? dateLine(auto.date, 1) : ''}
              source={auto.dateFrom ? t(auto.dateFrom === 'gpx' ? 'daysTab.fromGpx' : 'daysTab.fromPhoto') : undefined}
              edited={!!edit.date}
              onReset={() => set('date', { date: undefined })}
              onChange={(iso) => set('date', { date: iso === auto.date ? undefined : iso })}
            />
            <div className="days-pair">
              {text('from')}
              {text('to')}
            </div>
          </>
        )}
        <div className="days-pair">
          {number('km', 1, distanceUnit(units), (v) => distanceIn(v, units), (v) => distanceToKm(v, units))}
          {!place && number('gain', 0, heightUnit(units), (v) => heightIn(v, units), (v) => v / heightIn(1, units))}
        </div>
        {layout === 'bars' && <PictureSection key={row.key} row={row} days={days} set={set} />}
        <Button block variant="ghost" icon={row.hidden ? <IconEye /> : <IconEyeOff />} onClick={() => set('hide', { hidden: row.hidden ? undefined : true })}>
          {t(place ? (row.hidden ? 'daysTab.showPlace' : 'daysTab.hidePlace') : row.hidden ? 'daysTab.show' : 'daysTab.hide')}
        </Button>
      </div>
    </div>
  )
}
