import { currentLocale } from '../../i18n'
import type { DateFormat } from '../../types'
import i18n from '../../i18n'

const DAY_MS = 86_400_000

// Calendar days are counted in UTC, where every day has 24 hours.
const utc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))

const pad = (n: number) => String(n).padStart(2, '0')

export function localIso(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const addDays = (iso: string, n: number) => new Date(utc(iso) + n * DAY_MS).toISOString().slice(0, 10)

export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY_MS)

// A date field left half typed gives an empty string or a year like 0002.
export const isIsoDate = (value: string) => /^[12]\d{3}-\d\d-\d\d$/.test(value) && !Number.isNaN(utc(value))

const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(currentLocale(), { ...options, timeZone: 'UTC' }).format(utc(iso))

const capitals = (text: string) => text.replace(/\.$/, '').toLocaleUpperCase(currentLocale())

export interface DateLabel {
  big: string
  small: string
}

export function dateLabel(iso: string | null, n: number, kind: DateFormat = 'date'): DateLabel {
  if (!iso || kind === 'number') return { big: String(n), small: i18n.t('days.day') }
  const big = String(Number(iso.slice(8, 10)))
  return { big, small: capitals(format(iso, kind === 'weekday' ? { weekday: 'short' } : { month: 'short' })).slice(0, 4) }
}

// "12 CZE", "PT 12" or "DZIEŃ 1", as one line.
export function dateLine(iso: string | null, n: number, kind: DateFormat = 'date'): string {
  const { big, small } = dateLabel(iso, n, kind)
  return iso && kind === 'date' ? `${big} ${small}` : `${small} ${big}`
}

// "12–16 czerwca"
export function dateSpan(dates: string[]): string {
  if (!dates.length) return ''
  const sorted = [...dates].sort()
  return new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).formatRange(utc(sorted[0]), utc(sorted[sorted.length - 1]))
}

// "12–16 czerwca 2026"
export function tripSpan(dates: string[]): string {
  if (!dates.length) return ''
  const sorted = [...dates].sort()
  return new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).formatRange(utc(sorted[0]), utc(sorted[sorted.length - 1]))
}

export function yearSpan(dates: string[]): string {
  const years = [...new Set(dates.map((d) => d.slice(0, 4)))].sort()
  if (years.length < 2) return years[0] ?? ''
  return `${years[0]}/${years[years.length - 1].slice(2)}`
}
