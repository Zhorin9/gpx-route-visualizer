import { currentLocale } from '../i18n'

const numberFormats = new Map<string, Intl.NumberFormat>()

export function formatNumber(value: number, fractionDigits = 0): string {
  const locale = currentLocale()
  const key = `${locale}|${fractionDigits}`
  let fmt = numberFormats.get(key)
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits })
    numberFormats.set(key, fmt)
  }
  return fmt.format(value)
}

// The first line with anything in it, cut to `max` characters.
export function firstLine(text: string | undefined, max: number): string {
  const line = (text ?? '').split('\n').find((l) => l.trim())?.trim() ?? ''
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line
}

export function formatDuration(ms: number): string {
  if (!ms || ms <= 0) return '--'
  const totalMinutes = Math.round(ms / 60000)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return h > 0 ? `${h} h ${m} min` : `${m} min`
}

export function formatClock(ms: number): string {
  return new Intl.DateTimeFormat(currentLocale(), { hour: '2-digit', minute: '2-digit' }).format(ms)
}

export function formatDay(date: Date): string {
  return new Intl.DateTimeFormat(currentLocale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(date)
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function formatDateTime(ms: number): string {
  return new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ms)
}

// 5,2 MB · 840 kB
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${formatNumber(bytes / (1024 * 1024), 1)} MB`
  return `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} kB`
}

// 6000×4000 · 24 MP
export function formatResolution(width: number, height: number): string {
  const mp = (width * height) / 1_000_000
  return `${width}×${height} · ${formatNumber(mp, mp < 10 ? 1 : 0)} MP`
}
