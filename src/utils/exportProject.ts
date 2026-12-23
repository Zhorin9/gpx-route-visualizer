import { beginStageFrames } from '../core/export/frameSource'
import { useAppStore } from '../store/useAppStore'
import { archiveBaseName, downloadFiles, exportFileNames, slideBlob, type ExportFile } from './exportImage'
import { exportedSlides } from './series'
import type { AspectKey, ExportFormat } from '../types'

export async function renderProject(formats: AspectKey[], scale: 1 | 2, format: ExportFormat, trackName: string | null): Promise<ExportFile[]> {
  const frames = await beginStageFrames()
  try {
    const files: ExportFile[] = []
    for (const key of formats) {
      await frames.useFormat(key)
      const slides = exportedSlides(useAppStore.getState().slides)
      const names = exportFileNames(format, scale, key, trackName, slides.length)
      for (const [i, slide] of slides.entries()) files.push({ name: names[i], blob: await slideBlob(await frames.render(slide, scale), format) })
    }
    return files
  } finally {
    frames.end()
  }
}

export async function exportProject(formats: AspectKey[], scale: 1 | 2, format: ExportFormat, trackName: string | null): Promise<void> {
  await downloadFiles(await renderProject(formats, scale, format, trackName), archiveBaseName(trackName))
}
