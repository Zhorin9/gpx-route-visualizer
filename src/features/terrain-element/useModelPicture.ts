import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import useSettled from '../../hooks/useSettled'
import { DEFAULT_TERRAIN_SETTINGS, DEFAULT_TERRAIN_VIEW } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { selectBoards, type BoardSet } from './boards'
import { failureOf, isAbort, pictures, pictureSize, type Failure, type PictureWant, type Route } from './pictures'
import { selectModelRoute } from './route'
import type { Subject } from './scenes'

interface ModelStates {
  problems: Record<string, Failure | undefined>
  tries: Record<string, number>
  // While a file is made: its own picture of each subject, null for one left out of it.
  files: Record<string, HTMLCanvasElement | null>
  // Those of them that are as large as the slide.
  wide: Record<string, boolean>
  // The last picture of each: seen until the next is ready.
  last: Record<string, { route: string; area?: number; picture: HTMLCanvasElement } | undefined>
}

const EMPTY: ModelStates = { problems: {}, tries: {}, files: {}, wide: {}, last: {} }

// What isn't in the document: how the pictures are doing.
export const useModelStates = create<ModelStates>(() => EMPTY)

export const forgetStates = () => useModelStates.setState(EMPTY)

export const setFilePicture = (key: string, picture: HTMLCanvasElement | null, wide = false) => useModelStates.setState((s) => ({ files: { ...s.files, [key]: picture }, wide: { ...s.wide, [key]: wide } }))

// A film's last picture, for what follows the picture but not the film.
export const lastViewKey = (key: string) => `${key}|last`

export function dropFilePicture(key: string) {
  useModelStates.setState((s) => {
    const { [key]: _gone, ...files } = s.files
    return { files }
  })
}

export const setLast = (key: string, route: string, picture: HTMLCanvasElement, area?: number) =>
  useModelStates.setState((s) => (s.last[key]?.picture === picture ? s : { last: { ...s.last, [key]: { route, area, picture } } }))

export const setProblem = (key: string, problem: Failure | undefined) =>
  useModelStates.setState((s) => (s.problems[key] === problem ? s : { problems: { ...s.problems, [key]: problem } }))

export const tryAgain = (key: string) => useModelStates.setState((s) => ({ tries: { ...s.tries, [key]: (s.tries[key] ?? 0) + 1 }, problems: { ...s.problems, [key]: undefined } }))

export function wantOf({ settings: own, view, width, height, ground }: Omit<Subject, 'key'>, route: Route, scale: number, places: Omit<BoardSet, 'size'>): PictureWant {
  const { boards: shownBoards, boardSize, area, sights: choices, ...settings } = { ...DEFAULT_TERRAIN_SETTINGS, ...own }
  const sights = choices.flatMap(({ name, lat, lon, shown }) => (shown === undefined ? [] : [{ name, lat, lon, shown }]))
  const captions = { choices, size: shownBoards === 'none' ? 1 : boardSize }
  return { route, area, settings: { ...settings, sights }, captions, boards: { ...places, size: boardSize }, view: { ...DEFAULT_TERRAIN_VIEW, ...view }, ground, ...pictureSize(width, height, scale) }
}

// The picture for the preview. The last one of the same route stays until the next is ready.
export function useModelPicture(subject: Subject) {
  const { key } = subject
  const route = useAppStore(selectModelRoute)
  const places = useAppStore((s) => selectBoards(s, subject))
  const problem = useModelStates((s) => s.problems[key])
  const tries = useModelStates((s) => s.tries[key] ?? 0)
  const last = useModelStates((s) => s.last[key])
  const want = useMemo(() => (route ? wantOf(subject, route, 1, places) : null), [route, subject, places])
  const settled = useSettled(want)

  useEffect(() => {
    if (!settled) return
    const stop = new AbortController()
    setProblem(key, undefined)
    pictures.draw(settled, stop.signal).then(
      (picture) => !stop.signal.aborted && setLast(key, settled.route.key, picture, settled.area),
      (err) => {
        if (stop.signal.aborted || isAbort(err)) return
        const reason = failureOf(err)
        if (reason === 'failed') console.error(err)
        setProblem(key, reason)
      },
    )
    return () => stop.abort()
  }, [settled, tries, key])

  const ready = want && pictures.ready(want)
  // One made for another shape of the slide would be stretched.
  const fits = last && want && last.route === want.route.key && Math.abs(last.picture.width / last.picture.height - want.width / want.height) < 0.02
  const picture = ready ?? (fits ? last.picture : null)
  return { hasRoute: !!route, picture, problem: ready ? undefined : problem, waiting: !!want && !ready && !problem }
}
