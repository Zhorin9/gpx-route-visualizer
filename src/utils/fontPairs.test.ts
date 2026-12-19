import { describe, expect, it } from 'vitest'
import { textSuggestions } from './fontPairs'
import { isBuiltInFont } from './fonts'
import { BUILT_IN_TEMPLATES, templateTextFont } from './templates'

describe('text fonts', () => {
  it('suggests the paired fonts first, never the heading or the font in use', () => {
    expect(textSuggestions('Syne', 'Lora').slice(0, 2)).toEqual(['Great Vibes', 'Raleway'])
    expect(textSuggestions('Pirata One', 'Lora')[0]).toBe('Anton')
    expect(textSuggestions('Raleway', 'Inter')).not.toContain('Raleway')
    expect(textSuggestions('Syne', 'Great Vibes')).not.toContain('Great Vibes')
  })

  it('suggests only fonts the app ships, for any heading', () => {
    for (const heading of ['Syne', 'Cinzel', 'Caveat', 'Bebas Neue', 'Some Uploaded Font']) for (const family of textSuggestions(heading, '')) expect(isBuiltInFont(family)).toBe(true)
  })

  it('gives every built-in style a body-text font the app ships', () => {
    for (const template of BUILT_IN_TEMPLATES) expect(isBuiltInFont(templateTextFont(template)), template.id).toBe(true)
  })
})
