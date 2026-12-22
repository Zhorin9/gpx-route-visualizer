import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import ColorField from '../../../components/fields/ColorField'
import CheckboxField from '../../../components/fields/CheckboxField'
import Button from '../../../components/ui/Button'
import Section from '../../../components/ui/Section'
import Segmented from '../../../components/ui/Segmented'
import usePhotoPalette from '../../../hooks/usePhotoPalette'
import { useAppStore } from '../../../store/useAppStore'
import { contrastRatio } from '../../../utils/color'
import { DEFAULT_BACKGROUND } from '../../../utils/series'
import { photoTheme } from '../../../utils/photoPalette'
import type { DaysInks, DaysLayout, DaysPoster, OwnLook } from '../../../types'
import { autoBoardSubtitle, boardColors, boardLook } from '../board'
import { STAMPS_LOOK, bookColors, stampsLook } from '../book'
import { yearSpan } from '../dates'
import { DAY_PRESETS, presetLook, readable, rolesOf, type DayPresetId, type DayRoles } from '../roles'
import { pageRows } from '../model'
import { AutoTextField } from './fields'
import useDays from './useDays'

const PRESETS = Object.keys(DAY_PRESETS) as DayPresetId[]
const ORIGINAL: DayPresetId = 'brick'
const LAYOUTS: DaysLayout[] = ['bars', 'board', 'stamps']
const ROW_PARTS: { key: NonNullable<DaysPoster['hide']>[number]; label: 'daysTab.rowProfile' | 'daysTab.rowPlaces' | 'daysTab.rowGain' }[] = [
  { key: 'profile', label: 'daysTab.rowProfile' },
  { key: 'places', label: 'daysTab.rowPlaces' },
  { key: 'gain', label: 'daysTab.rowGain' },
]

function SetThumb({ roles }: { roles: DayRoles }) {
  return (
    <svg viewBox="0 0 72 62" aria-hidden="true">
      <rect width="72" height="62" fill={roles.from} />
      <path d="M6 7h60v11H6z" fill={roles.on} />
      <path d="M0 22 72 18v8L0 30Z" fill={roles.paper} />
      {[34, 43, 52].map((y) => (
        <g key={y}>
          <path d={`M6 ${y}h60v7H6z`} fill={roles.paper} />
          <path d={`M6 ${y}h10v7H6z`} fill={roles.deep} />
          <path d={`M50 ${y}h16v7H46z`} fill={roles.accent} />
        </g>
      ))}
    </svg>
  )
}

function BoardThumb({ roles }: { roles: DayRoles }) {
  const c = boardColors(roles)
  const tiles = (y: number, h: number, color: string, xs: number[]) => xs.map((x) => (
    <g key={`${x}:${y}`}>
      <path d={`M${x} ${y}h9v${h}h-9z`} fill={c.high} />
      <path d={`M${x + 2.5} ${y + h * 0.22}h4v${h * 0.56}h-4z`} fill={color} />
    </g>
  ))
  return (
    <svg viewBox="0 0 72 62" aria-hidden="true">
      <rect width="72" height="62" fill={c.ground} />
      {tiles(6, 14, c.accent, [6, 16, 26, 36, 46, 56])}
      {[27, 38, 49].map((y) => [...tiles(y, 8, c.accent, [6]), ...tiles(y, 8, c.text, [20, 30, 40, 56])])}
    </svg>
  )
}

function BookThumb({ roles, original }: { roles: DayRoles; original: boolean }) {
  const c = bookColors(roles, original)
  return (
    <svg viewBox="0 0 72 62" aria-hidden="true">
      <rect width="72" height="62" fill={roles.from} />
      <path d="M6 6h34v8H6z" fill={roles.on} />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={6 + (i % 2) * 31} y={19 + Math.floor(i / 2) * 20} width="29" height="18" fill={c.page} />
      ))}
      <g fill="none" strokeWidth="2">
        <circle cx="20.5" cy="28" r="6" stroke={c.inks[0]} />
        <path d="m51.5 21 7 12h-14z" stroke={c.inks[1]} />
        <path d="M13 43h15v10H13z" stroke={c.inks[2]} />
        <path d="M48 42h7l4 6-4 6h-7l-4-6z" stroke={c.inks[3]} />
      </g>
    </svg>
  )
}

const withoutInk = (inks: DaysInks = {}, key: keyof DaysInks): DaysInks | undefined => {
  const { [key]: _, ...rest } = inks
  return Object.keys(rest).length ? rest : undefined
}

export default function DaysLook() {
  const { t } = useTranslation()
  const { index, slide, poster, layout, scene, projectLook, roles, rows, change } = useDays()
  const updateDays = useAppStore((s) => s.updateDays)
  const applyPhotoTheme = useAppStore((s) => s.applyPhotoTheme)
  const showToast = useAppStore((s) => s.showToast)
  const showDaysField = useAppStore((s) => s.showDaysField)
  const field = useAppStore((s) => s.daysField)
  const photos = useAppStore((s) => s.photos)
  const palette = usePhotoPalette(photos)
  const focused = useCallback(() => showDaysField(index, null), [showDaysField, index])

  const font = slide.ownLook?.font
  const theme = palette && photoTheme(palette, 0)
  const ownGround = slide.background?.source === 'color'
  const chosen = slide.ownLook ? (slide.ownLook.preset ?? null) : 'style'
  const sets: { id: string; look: OwnLook | undefined; roles: DayRoles }[] = [
    { id: 'style', look: undefined, roles: rolesOf(projectLook, scene.gradient) },
    ...(theme ? [{ id: 'photos', look: { paper: theme.bg, ink: theme.text, accent: theme.route, font, preset: 'photos' } }] : []).map((s) => ({ ...s, roles: rolesOf(s.look) })),
    ...PRESETS.map((id) => ({ id, look: presetLook(id, font) })).map((s) => ({ ...s, roles: rolesOf(s.look) })),
  ]
  // A set comes with its own background, so picking one takes the user's colours off.
  const ground = ownGround ? { background: undefined } : null
  const pick = (look: OwnLook | undefined) => updateDays(index, 'colors', (s) => ({ ownLook: look, ...ground, days: { ...s.days, inks: undefined } }))
  const board = layout === 'board'
  const picked = poster.inks?.[layout]
  const bars = layout === 'bars'
  const original = bars ? presetLook(ORIGINAL, font) : board ? boardLook(font) : stampsLook(font)
  const isOriginal = !ownGround && !picked && chosen === original.preset && (!bars || poster.fonts === 'poster')
  const parts = !bars ? ROW_PARTS.filter((p) => p.key === 'gain') : ROW_PARTS

  const boardInks = boardColors(roles)
  const bookInks = bookColors(roles, slide.ownLook?.preset === STAMPS_LOOK)
  const inks: { key: keyof DaysInks; value: string }[] = [
    { key: 'title', value: board ? boardInks.title : (picked?.title ?? readable(roles.on, [roles.from, roles.to])) },
    { key: 'text', value: board ? boardInks.text : bars ? roles.ink : bookInks.pen },
    layout === 'stamps' ? { key: 'stamps', value: bookInks.inks[0] } : { key: 'dates', value: board ? boardInks.day : roles.onDeep },
  ]

  function toProject() {
    // The route lies straight on the ground there, where the slide's accent only ever meets paper.
    const route = [roles.accent, roles.deep, roles.paper].find((c) => contrastRatio(c, roles.from) >= 3) ?? readable(roles.accent, roles.from, 3)
    applyPhotoTheme({ bg: roles.from, text: picked?.title ?? roles.on, route, accent: roles.deep }, 'slide:projectColors')
    showToast(t('daysTab.toProjectDone'), 'undo')
  }

  const shown = pageRows(rows, poster.page)
  const year = board ? autoBoardSubtitle(poster, shown) : yearSpan(shown.flatMap((r) => (r.date ? [r.date] : [])))
  const own = (key: 'title' | 'band', auto: string, source: string, label = t(`daysTab.${key}`)) => (
    <AutoTextField
      label={label}
      value={poster[key] ?? auto}
      auto={auto}
      source={auto ? source : undefined}
      edited={poster[key] !== undefined}
      focused={field === key}
      onFocused={focused}
      onReset={() => change(key, (p) => ({ ...p, [key]: undefined }))}
      onChange={(value) => change(key, (p) => ({ ...p, [key]: value === auto ? undefined : value }))}
    />
  )

  return (
    <>
      <Segmented
        label={t('daysTab.layout')}
        showLabel
        value={layout}
        options={LAYOUTS.map((value) => ({ value, label: t(`daysTab.layout_${value}`) }))}
        onChange={(next) => change('layout', (p) => ({ ...p, layout: next === 'bars' ? undefined : next }))}
      />
      <Section title={t('daysTab.colors')}>
        <div className="days-sets" role="radiogroup" aria-label={t('daysTab.colors')}>
          {sets.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={s.id === chosen} className={s.id === chosen ? 'days-set active' : 'days-set'} onClick={() => pick(s.look)}>
              {bars ? <SetThumb roles={s.roles} /> : board ? <BoardThumb roles={s.roles} /> : <BookThumb roles={s.roles} original={s.look?.preset === STAMPS_LOOK} />}
              {t(`daysTab.set_${s.id as 'style' | 'photos' | DayPresetId}`)}
            </button>
          ))}
        </div>
        <div className="days-colors">
          <ColorField
            label={t('daysTab.ground')}
            value={board ? boardInks.ground : roles.from}
            onChange={(color) => updateDays(index, 'ground', (s) => ({ background: { ...(s.background ?? DEFAULT_BACKGROUND), source: 'color', color } }))}
            reset={ownGround ? { label: t('daysTab.groundReset'), onReset: () => updateDays(index, 'groundReset', () => ({ background: undefined })) } : null}
          />
          {inks.map(({ key, value }) => (
            <ColorField
              key={key}
              label={t(`daysTab.ink_${key}`)}
              value={value}
              onChange={(color) => change(`ink:${key}`, (p) => ({ ...p, inks: { ...p.inks, [layout]: { ...p.inks?.[layout], [key]: color } } }))}
              reset={picked?.[key] ? { label: t('daysTab.groundReset'), onReset: () => change(`inkReset:${key}`, (p) => ({ ...p, inks: { ...p.inks, [layout]: withoutInk(p.inks?.[layout], key) } })) } : null}
            />
          ))}
        </div>
        {!isOriginal && (
          <Button
            block
            onClick={() => updateDays(index, 'original', (s) => ({ ownLook: original, days: { ...s.days, inks: undefined, ...(bars && { fonts: 'poster' as const }) }, ...ground }))}
          >
            {t('daysTab.original')}
          </Button>
        )}
        {slide.ownLook && (
          <Button block variant="ghost" onClick={toProject}>
            {t('daysTab.toProject')}
          </Button>
        )}
      </Section>
      <Section title={t('daysTab.titles')}>
        {own('title', scene.trip.title, t('daysTab.fromProject'))}
        {own('band', year, t('daysTab.fromGpx'), bars ? undefined : t(board ? 'daysTab.under' : 'daysTab.beside'))}
        {layout === 'stamps' && (
          <AutoTextField
            label={t('daysTab.closing')}
            value={poster.closing ?? ''}
            placeholder={t('daysTab.closingPlaceholder')}
            edited={false}
            focused={field === 'closing'}
            onFocused={focused}
            onReset={() => {}}
            onChange={(closing) => change('closing', (p) => ({ ...p, closing: closing || undefined }))}
          />
        )}
        {bars && (
          <>
            <AutoTextField
              label={t('daysTab.note')}
              value={poster.note ?? ''}
              placeholder={t('daysTab.notePlaceholder')}
              edited={false}
              onReset={() => {}}
              onChange={(note) => change('note', (p) => ({ ...p, note: note || undefined }))}
            />
            <Segmented
              label={t('daysTab.fonts')}
              showLabel
              value={poster.fonts ?? 'style'}
              options={[
                { value: 'style', label: t('daysTab.fontsStyle') },
                { value: 'poster', label: t('daysTab.fontsPoster') },
              ]}
              onChange={(fonts) => change('fonts', (p) => ({ ...p, fonts: fonts === 'style' ? undefined : fonts }))}
            />
          </>
        )}
      </Section>
      <Section title={t(layout === 'stamps' ? 'daysTab.onPage' : 'daysTab.inRow')}>
        {parts.map(({ key, label }) => (
          <CheckboxField
            key={key}
            label={t(label)}
            checked={!poster.hide?.includes(key)}
            onChange={(on) => change(`show:${key}`, (p) => ({ ...p, hide: ROW_PARTS.map((r) => r.key).filter((k) => (k === key ? !on : p.hide?.includes(k))) }))}
          />
        ))}
      </Section>
    </>
  )
}
