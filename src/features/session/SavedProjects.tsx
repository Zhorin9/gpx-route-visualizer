import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { IconTrash, IconUpload } from '../../components/icons'
import { formatBytes, formatDateTime } from '../../utils/format'
import { ProjectFileError, type ProjectMeta } from './model'
import { deleteProject, listProjects, openProject, openProjectFile } from './projects'
import './session.css'
import { pickerAccept } from '../../utils/fileAccept'

const REASONS = { newer: 'session.fileNewer', older: 'session.fileOlder', notProject: 'session.fileNotProject' } as const
const openFailure = (e: unknown) => (e instanceof ProjectFileError ? REASONS[e.reason] : 'session.restoreFailed')

const PROJECT_FILE_ACCEPT = pickerAccept('.json,.tripcard,application/json')

// A project without photos still gets a print: the sheet's terrain with a route across it.
function RoutePrint() {
  return (
    <svg className="saved-print-blank" viewBox="0 0 100 110" fill="none" aria-hidden="true">
      <path d="M-5 30 C 20 18, 40 40, 60 28 S 90 20, 105 32" className="saved-print-contour" />
      <path d="M-5 46 C 22 34, 42 56, 62 44 S 92 36, 105 48" className="saved-print-contour" />
      <path d="M18 92 C 30 70, 44 78, 52 60 S 74 40, 84 22" className="saved-print-route" />
    </svg>
  )
}

function ProjectPrint({ project, busy, onOpen, onDelete }: { project: ProjectMeta; busy: boolean; onOpen: () => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const name = project.name || t('topBar.newProject')
  const toAdd = project.photos - project.keptPhotos
  return (
    <li className="saved-print">
      <button type="button" className="saved-print-open" onClick={onOpen} disabled={busy}>
        <span className="saved-print-photo">{project.thumb ? <img src={project.thumb} alt="" /> : <RoutePrint />}</span>
        <span className="saved-print-name">{name}</span>
        <span className="saved-print-meta">{formatDateTime(project.savedAt)}</span>
        <span className="saved-print-meta">
          {project.photos > 0 && <>{t('session.photoCount', { count: project.photos })} · </>}
          {formatBytes(project.bytes)}
        </span>
        {toAdd > 0 && <span className="saved-print-missing">{t('session.photosToAdd', { count: toAdd })}</span>}
      </button>
      <button
        type="button"
        className={confirming ? 'saved-print-delete confirming' : 'saved-print-delete'}
        aria-label={t('session.delete', { name })}
        title={t('session.delete', { name })}
        disabled={busy}
        onClick={() => (confirming ? onDelete() : setConfirming(true))}
        onBlur={() => setConfirming(false)}
      >
        {confirming ? t('session.deleteConfirm') : <IconTrash width={16} height={16} />}
      </button>
    </li>
  )
}

// Projects saved in this browser, laid on the sheet as prints above the ways in, and a project file to load.
// With nothing saved, loading a file is one quiet line under the ways in.
export default function SavedProjects({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    void listProjects().then((list) => live && setProjects(list))
    return () => {
      live = false
    }
  }, [])

  async function open(id: string) {
    setBusy(id)
    setError('')
    try {
      await openProject(id)
    } catch (e) {
      setError(t(openFailure(e)))
      setBusy(null)
    }
  }

  async function remove(id: string) {
    setError('')
    try {
      await deleteProject(id)
      setProjects((list) => list?.filter((p) => p.id !== id) ?? null)
    } catch {
      setError(t('session.deleteFailed'))
    }
  }

  async function load(file: File | undefined) {
    if (!file) return
    setBusy('file')
    setError('')
    try {
      await openProjectFile(file)
    } catch (e) {
      setError(t(openFailure(e)))
      setBusy(null)
    }
  }

  const pickFile = () => fileRef.current?.click()
  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept={PROJECT_FILE_ACCEPT}
      hidden
      onChange={(e) => {
        void load(e.target.files?.[0])
        e.target.value = ''
      }}
    />
  )
  const errorLine = error && (
    <p className="error saved-projects-error" role="alert">
      {error}
    </p>
  )

  const shelf = projects && projects.length > 0
  return (
    <>
      {shelf && (
        <section className="saved-projects" aria-labelledby="saved-projects-title">
          <h2 id="saved-projects-title" className="start-stamp">
            {t('session.projectsStamp')}
          </h2>
          <ul className="saved-prints">
            {projects.map((p) => (
              <ProjectPrint key={p.id} project={p} busy={busy != null} onOpen={() => open(p.id)} onDelete={() => remove(p.id)} />
            ))}
            <li className="saved-print saved-print-load">
              <button type="button" className="saved-print-open" onClick={pickFile} disabled={busy != null}>
                <span className="saved-print-photo">
                  <IconUpload width={22} height={22} />
                  <span>{busy === 'file' ? t('session.openingFile') : t('session.loadFromFile')}</span>
                </span>
              </button>
            </li>
          </ul>
          {errorLine}
        </section>
      )}
      {children}
      {projects && !shelf && (
        <div className="start-screen-file">
          {t('session.haveFile')}{' '}
          <button type="button" className="start-screen-file-link" onClick={pickFile} disabled={busy != null}>
            {busy === 'file' ? t('session.openingFile') : t('session.openFile')}
          </button>
          {errorLine}
        </div>
      )}
      {fileInput}
    </>
  )
}
