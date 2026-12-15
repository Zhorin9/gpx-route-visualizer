import { DEFAULT_PEN, PEN_KINDS, clampSize, type PenSettings } from '../marker/model'

// Whether photo files go with a saved project: the save dialog starts from the user's last choice.
const KEY = 'tripcard.sessionPhotos'

export function keepPhotosPref(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'skip'
  } catch {
    return true
  }
}

export function setKeepPhotosPref(keep: boolean) {
  try {
    localStorage.setItem(KEY, keep ? 'keep' : 'skip')
  } catch {
    // Private mode: the choice lasts for this dialog.
  }
}

// The marker starts from the last pen used.
const PEN_KEY = 'tripcard.markerPen'

export function markerPenPref(): PenSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(PEN_KEY) ?? 'null') as Partial<PenSettings> | null
    if (!saved || typeof saved !== 'object') return DEFAULT_PEN
    return {
      pen: PEN_KINDS.includes(saved.pen as PenSettings['pen']) ? (saved.pen as PenSettings['pen']) : DEFAULT_PEN.pen,
      color: typeof saved.color === 'string' && /^#[0-9a-f]{6}$/i.test(saved.color) ? saved.color : DEFAULT_PEN.color,
      size: typeof saved.size === 'number' ? clampSize(saved.size) : DEFAULT_PEN.size,
      closeLoops: typeof saved.closeLoops === 'boolean' ? saved.closeLoops : DEFAULT_PEN.closeLoops,
      smooth: typeof saved.smooth === 'boolean' ? saved.smooth : DEFAULT_PEN.smooth,
    }
  } catch {
    return DEFAULT_PEN
  }
}

export function setMarkerPenPref(pen: PenSettings) {
  try {
    localStorage.setItem(PEN_KEY, JSON.stringify(pen))
  } catch {
    // Private mode: the pen lasts for this session.
  }
}
