import { useEffect, useRef } from 'react'
import useGpxImport from '../hooks/useGpxImport'
import { useAppStore } from '../store/useAppStore'
import { opensLibrary, trayIsShown } from '../utils/photoRequest'

export default function PhotoPicker() {
  const request = useAppStore((s) => s.photoRequest)
  const requestPhoto = useAppStore((s) => s.requestPhoto)
  const { importFiles } = useGpxImport()
  const inputRef = useRef<HTMLInputElement>(null)

  // The library tray (SlotToolbar) answers a request when it can; the file dialog takes the rest.
  useEffect(() => {
    if (!request) return
    if (!opensLibrary(useAppStore.getState(), request)) {
      inputRef.current?.click()
      return
    }
    // Still the user's click as far as the browser is concerned, one frame later.
    const frame = requestAnimationFrame(() => {
      if (!trayIsShown() && useAppStore.getState().photoRequest === request) inputRef.current?.click()
    })
    return () => cancelAnimationFrame(frame)
  }, [request])

  useEffect(() => {
    const input = inputRef.current
    const cancel = () => requestPhoto(null)
    input?.addEventListener('cancel', cancel)
    return () => input?.removeEventListener('cancel', cancel)
  }, [requestPhoto])

  return (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      multiple
      hidden
      onChange={(e) => {
        if (e.target.files?.length && request) importFiles(e.target.files, { slide: request.slide, index: request.index })
        requestPhoto(null)
        e.target.value = ''
      }}
    />
  )
}
