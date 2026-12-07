import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Button from '../../components/ui/Button'
import Dialog from '../../components/ui/Dialog'
import CheckboxField from '../../components/fields/CheckboxField'
import TextField from '../../components/fields/TextField'
import { IconDownload, IconInfo } from '../../components/icons'
import { useAppStore } from '../../store/useAppStore'
import { formatDateTime } from '../../utils/format'
import { projectTitle } from './model'
import { keepPhotosPref, setKeepPhotosPref } from './prefs'
import { downloadProjectFile, saveProject, useProjectStatus } from './projects'
import './session.css'

// Saving is the user's act: the dialog says where the project goes and whether its photos go with it.
export default function SaveDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const status = useProjectStatus()
  const loaded = useAppStore((s) => s.photos.filter((p) => !p.missing).length)
  const missing = useAppStore((s) => s.photos.filter((p) => p.missing).length)
  const suggested = useAppStore((s) => projectTitle(s))
  const [name, setName] = useState(status.name ?? suggested ?? '')
  const [keepPhotos, setKeepPhotos] = useState(keepPhotosPref)
  const [busy, setBusy] = useState<'save' | 'copy' | 'file' | null>(null)
  const [failed, setFailed] = useState<'save' | 'file' | null>(null)
  const finalName = name.trim() || suggested || t('topBar.newProject')

  const changeKeep = (on: boolean) => {
    setKeepPhotos(on)
    setKeepPhotosPref(on)
  }

  async function save(asCopy: boolean) {
    setBusy(asCopy ? 'copy' : 'save')
    setFailed(null)
    try {
      const { noSpace } = await saveProject({ name: finalName, keepPhotos, asCopy })
      const toast = useAppStore.getState().showToast
      if (noSpace) toast(t('session.photosNoSpace'), undefined, true)
      else toast(t('session.saved', { name: finalName }))
      onClose()
    } catch {
      setFailed('save')
      setBusy(null)
    }
  }

  async function download() {
    setBusy('file')
    setFailed(null)
    try {
      await downloadProjectFile({ name: finalName, keepPhotos })
    } catch {
      setFailed('file')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog title={t('session.saveTitle')} onClose={onClose} className="save-dialog" closeButton>
      <form
        className="save-dialog-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy) void save(false)
        }}
      >
        <TextField label={t('session.nameLabel')} value={name} placeholder={suggested ?? t('topBar.newProject')} onChange={setName} />

        <div className="save-dialog-where">
          <IconInfo width={18} height={18} />
          <div>
            <strong>{t('session.whereTitle')}</strong>
            <p>{t('session.whereBody')}</p>
          </div>
        </div>

        {loaded > 0 && (
          <div className="save-dialog-photos">
            <CheckboxField label={t('session.keepPhotos', { count: loaded })} checked={keepPhotos} onChange={changeKeep} />
            <p className="hint">{t('session.keepPhotosNote')}</p>
          </div>
        )}
        {missing > 0 && <p className="hint">{t('session.stillMissing', { count: missing })}</p>}

        {status.id && status.savedAt != null && <p className="save-dialog-updates">{t('session.updates', { name: status.name, date: formatDateTime(status.savedAt) })}</p>}
        {failed && (
          <p className="error" role="alert">
            {failed === 'file' ? t('session.fileFailed') : t('session.saveFailed')}
          </p>
        )}

        <div className="dialog-actions">
          {status.id && (
            <Button variant="ghost" disabled={!!busy} onClick={() => save(true)}>
              {busy === 'copy' ? t('session.saving') : t('session.saveCopy')}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!!busy}>
            {busy === 'save' ? t('session.saving') : status.id ? t('session.save') : t('session.saveNew')}
          </Button>
        </div>

        <div className="save-dialog-file">
          <div>
            <strong>{t('session.fileTitle')}</strong>
            <p className="hint">{t('session.fileBody')}</p>
          </div>
          <Button icon={<IconDownload />} disabled={!!busy} onClick={download}>
            {busy === 'file' ? t('session.fileWorking') : t('session.fileDownload')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
