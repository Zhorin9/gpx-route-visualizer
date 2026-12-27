// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { useAppStore } from '../../store/useAppStore'
import BoardingFields from './BoardingFields'

it('opens in a project of photos alone, without a route', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  expect(useAppStore.getState().routeSource).toBeNull()
  useAppStore.getState().addBoardingPass()
  const box = document.createElement('div')
  const root = createRoot(box)
  act(() => root.render(createElement(BoardingFields)))
  expect(box.textContent).toContain('Skąd')
  act(() => root.unmount())
  vi.unstubAllGlobals()
})
