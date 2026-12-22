import { expect, it } from 'vitest'
import { plainNumber, readNumber } from './numbers'

it('reads what people type for a distance', () => {
  expect(readNumber('9,4')).toBe(9.4)
  expect(readNumber('1 120')).toBe(1120)
  expect(readNumber('9,')).toBe(9)
  expect(readNumber(' ')).toBeNull()
  expect(readNumber('12,5x')).toBeUndefined()
  expect(readNumber('-3')).toBeUndefined()
  expect(plainNumber(9.44, 1)).toBe('9,4')
  expect(plainNumber(null, 1)).toBe('')
})
