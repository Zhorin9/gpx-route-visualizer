import { expect, it } from 'vitest'
import { useAppStore } from '../store/useAppStore'
import { storeAtRest } from './useStoreAtRest'

it('keeps the format from before the proofs run the document through the others', () => {
  useAppStore.setState({ aspectKey: '9:16', exporting: false })
  useAppStore.setState({ exporting: true })
  useAppStore.setState({ aspectKey: '4:5' })
  expect(storeAtRest(useAppStore.getState()).aspectKey).toBe('9:16')
  useAppStore.setState({ aspectKey: '1:1', exporting: false })
  expect(storeAtRest(useAppStore.getState()).aspectKey).toBe('1:1')
})
