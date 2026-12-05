import { useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import useGpxImport, { GPX_ACCEPT } from '../hooks/useGpxImport'
import { useAppStore } from '../store/useAppStore'
import { FORMATS } from '../core/formats/registry'
import { LAYOUTS, layoutFits } from '../utils/layouts'
import Button from './ui/Button'
import FileButton from './ui/FileButton'
import LanguageSwitch from './LanguageSwitch'
import useMediaQuery from '../hooks/useMediaQuery'
import type { ProjectMode } from '../types'
import './StartScreen.css'

const TOUCH_QUERY = '(pointer: coarse)'

function ModeCard({ kicker, title, body, art, action, note, onDropFiles }: { kicker: string; title: string; body: string; art: ReactNode; action: ReactNode; note: string; onDropFiles?: (files: FileList) => void }) {
  const [over, setOver] = useState(false)
  const touch = useMediaQuery(TOUCH_QUERY)
  const drop = onDropFiles && {
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setOver(false)
      onDropFiles(e.dataTransfer.files)
    },
  }
  return (
    <section className={over ? 'mode-card over' : 'mode-card'} {...drop}>
      <h2>{kicker}</h2>
      <p className="mode-card-title">{title}</p>
      <p className="mode-card-body">{body}</p>
      <svg className="mode-card-art" viewBox="0 0 300 80" fill="none" aria-hidden="true">
        {art}
      </svg>
      <div className="mode-card-action">
        {action}
        {!(onDropFiles && touch) && <span className="mode-card-note">{note}</span>}
      </div>
    </section>
  )
}

// Contours, a lake and a river drawn as a sheet under the three ways in. Decoration only.
function StartMapBackdrop() {
  return (
    <svg className="start-screen-map" viewBox="0 0 1440 640" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
      <path className="start-map-terrain" d="M-20 120 C 120 30, 330 160, 560 90 S 900 20, 1100 100 S 1340 170, 1460 110 L1460 -20 L-20 -20 Z" />
      <path className="start-map-terrain" d="M880 660 C 960 520, 1120 480, 1220 540 S 1400 500, 1460 470 L1460 660 Z" />
      <path className="start-map-water" d="M80 560 C 120 500, 260 490, 300 530 S 250 630, 180 625 S 60 600, 80 560 Z" />
      <g className="start-map-contours">
        <path d="M-20 300 C 160 240, 300 360, 480 300 S 760 230, 940 300 S 1240 360, 1460 290" />
        <path d="M-20 340 C 170 282, 310 400, 490 340 S 770 270, 950 340 S 1250 400, 1460 330" />
        <path d="M-20 382 C 180 326, 320 442, 500 382 S 780 312, 960 382 S 1260 442, 1460 372" />
        <path d="M-20 426 C 190 372, 330 486, 510 426 S 790 356, 970 426 S 1270 486, 1460 416" />
        <path d="M600 200 C 660 150, 760 165, 790 215 S 720 290, 650 275 S 560 240, 600 200 Z" />
        <path d="M630 210 C 680 175, 750 185, 768 222 S 710 268, 660 258 S 600 236, 630 210 Z" />
      </g>
      <path className="start-map-river" d="M300 530 C 460 500, 520 590, 760 560 S 1100 610, 1460 600" />
    </svg>
  )
}

export default function StartScreen() {
  const startProject = useAppStore((s) => s.startProject)
  const { importFiles } = useGpxImport()
  const { t } = useTranslation()

  const setLayout = useAppStore((s) => s.setLayout)
  const format = useAppStore((s) => FORMATS[s.aspectKey])

  const start = (mode: ProjectMode, page?: string) => (files?: FileList | null) => {
    if (files && !files.length) return
    startProject(mode, page)
    // A collage opens on a grid with a slot for every photo, when there is one.
    const photos = Array.from(files ?? []).filter((f) => f.type.startsWith('image/')).length
    const grid = LAYOUTS.find((l) => l.group === 'grid' && l.cells.length === photos && layoutFits(l, format.w, format.h))
    if (mode === 'collage' && grid) setLayout(0, grid.key)
    if (files) importFiles(files)
  }

  return (
    <main className="start-screen">
      <header className="start-screen-header">
        <div className="start-screen-heading">
          <h1>{t('startScreen.question')}</h1>
          <p>{t('startScreen.intro')}</p>
        </div>
        <div className="start-screen-brand">
          <span className="start-screen-wordmark">Tripcard</span>
          <LanguageSwitch />
        </div>
      </header>
      <div className="start-screen-sheet">
        <StartMapBackdrop />
        <div className="start-screen-cards">
        <ModeCard
          kicker={t('startScreen.activityKicker')}
          title={t('startScreen.activityTitle')}
          body={t('startScreen.activityBody')}
          art={<path d="M4 70 C40 66 50 30 90 36 S140 66 180 40 S250 8 296 16" />}
          action={
            <FileButton accept={GPX_ACCEPT} variant="primary" onFiles={start('map')}>
              {t('startScreen.chooseGpx')}
            </FileButton>
          }
          note={t('startScreen.orDragHere')}
          onDropFiles={start('map')}
        />
        <ModeCard
          kicker={t('startScreen.tripKicker')}
          title={t('startScreen.tripTitle')}
          body={t('startScreen.tripBody')}
          art={
            <>
              <path d="M30 60 Q80 0 130 40 T230 30 T280 56" strokeDasharray="2 6" />
              {[
                [30, 60],
                [130, 40],
                [230, 30],
                [280, 56],
              ].map(([cx, cy]) => (
                <circle key={cx} cx={cx} cy={cy} r="5" className="mode-card-stop" />
              ))}
            </>
          }
          action={
            <Button variant="primary" onClick={() => start('map', 'stops')()}>
              {t('startScreen.openMap')}
            </Button>
          }
          note={t('startScreen.tripNote')}
        />
        <ModeCard
          kicker={t('startScreen.collageKicker')}
          title={t('startScreen.collageTitle')}
          body={t('startScreen.collageBody')}
          art={
            <>
              <rect x="30" y="8" width="110" height="64" />
              <rect x="150" y="8" width="60" height="30" />
              <rect x="150" y="42" width="60" height="30" />
              <rect x="220" y="8" width="50" height="64" />
            </>
          }
          action={
            <FileButton accept="image/*" multiple variant="primary" onFiles={start('collage')}>
              {t('startScreen.choosePhotos')}
            </FileButton>
          }
          note={t('startScreen.orDragHere')}
          onDropFiles={start('collage')}
        />
        </div>
      </div>
    </main>
  )
}
