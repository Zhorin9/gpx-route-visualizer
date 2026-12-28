// A tile list is one small file; tiles come by the dozen and share a slow connection.
export const LIST_MS = 20_000
export const TILE_MS = 60_000

// A connection that is taken up but never answered would keep a file being saved waiting for good.
export const fetchInTime = (url: string, ms: number) => fetch(url, { signal: AbortSignal.timeout(ms) })
