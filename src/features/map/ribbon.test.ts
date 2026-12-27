import { describe, expect, it } from 'vitest'
import { SKETCH_EXTRAS } from '../../core/model/map'
import { useAppStore } from '../../store/useAppStore'
import { sketchPalette } from './sketch/draw'

const get = useAppStore.getState
const badge = () => get().texts.find((t) => t.role === 'title')?.badge

describe('the ribbon under the title', () => {
  it('comes and goes with the sketch, in one step, and takes the palette’s paper', () => {
    get().showMapBackground()
    const id = get().texts.find((t) => t.role === 'title')?.id ?? get().addText()
    get().updateText(id, { role: 'title', text: 'Tatry' })
    get().updateMap({ kind: 'sketch', sketch: { ...SKETCH_EXTRAS, ribbon: true, ...get().map.sketch } })
    expect(badge()).toEqual({ shape: 'ribbon', color: sketchPalette(get().map).paper })
    get().undo()
    expect([get().map.kind, badge()]).toEqual(['tiles', undefined])
    get().redo()

    get().updateMap({ palette: { land: '#202226', water: '#101114', green: '#2b3a2b', road: '#555555', label: '#eeeeee' } })
    expect(badge()?.color).toBe('#202226')
    get().updateMap({ kind: 'tiles' })
    expect(badge()).toBeUndefined()
    get().updateMap({ kind: 'sketch' })
    expect(badge()?.color).toBe('#202226')

    get().updateText(id, { badge: undefined })
    get().updateMap({ kind: 'tiles' })
    get().updateMap({ kind: 'sketch' })
    expect(badge()).toBeUndefined()

    get().updateText(id, { badge: { shape: 'ribbon', color: '#ff3399' } })
    get().updateMap({ kind: 'tiles' })
    expect(badge()?.color).toBe('#ff3399')
  })
})
