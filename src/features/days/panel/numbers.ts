import { currentLocale } from '../../../i18n'

export const plainNumber = (value: number | null, digits: number) => (value == null ? '' : value.toLocaleString(currentLocale(), { maximumFractionDigits: digits, useGrouping: false }))

// null: left empty; undefined: not a number.
export function readNumber(text: string): number | null | undefined {
  const plain = text.replace(/\s/g, '').replace(',', '.')
  if (!plain) return null
  return /^\d{1,6}(\.\d*)?$/.test(plain) ? Number(plain) : undefined
}
