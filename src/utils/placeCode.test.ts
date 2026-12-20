import { describe, expect, it } from 'vitest'
import { placeCode } from './placeCode'

describe('placeCode', () => {
  it('takes three plain capitals', () => {
    expect(placeCode('Kraków')).toBe('KRA')
    expect(placeCode('Łódź')).toBe('LOD')
    expect(placeCode('Reykjavík')).toBe('REY')
  })

  it('skips what is not a letter and keeps short names short', () => {
    expect(placeCode('St. Ives')).toBe('STI')
    expect(placeCode('Bo')).toBe('BO')
    expect(placeCode('')).toBe('')
  })
})
