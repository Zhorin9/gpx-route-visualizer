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
