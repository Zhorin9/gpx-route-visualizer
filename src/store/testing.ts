import { beforeEach, vi } from 'vitest'
import { usePreferences } from './preferences'
import { useAppStore } from './useAppStore'
import type { PhotoSlide } from '../types'

export const initial = useAppStore.getState()

export function freshStore() {
  beforeEach(() => {
    vi.useFakeTimers()
    useAppStore.setState(initial, true)
    usePreferences.setState(usePreferences.getInitialState(), true)
  })
}

export const get = () => useAppStore.getState()
export const override = (i: number) => (get().slides[i] as PhotoSlide).collageOverride

export const fakePhoto = (id: number) => ({ id, name: 'p' + id, image: {} as HTMLCanvasElement, thumb: '' })
