// iOS/iPadOS maps a picker's `accept` to Uniform Type Identifiers. Extensions it has no
// UTI for (.gpx, .tripcard, unless some app registered them) grey out every file, so the
// picker is unusable. There the filter is dropped and the importer sorts files by name.
export function isAppleTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  // iPadOS 13+ reports itself as a Mac; touch points give it away.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

export function pickerAccept(accept: string): string | undefined {
  return isAppleTouchDevice() ? undefined : accept
}
