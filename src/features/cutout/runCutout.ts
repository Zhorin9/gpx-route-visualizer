import i18n from '../../i18n'
import { fitSize, maskFromAlpha } from './mask'
import { maskOf, setMask, setState } from './store'
import type { CutoutReply, CutoutRequest } from './worker'
import type { CutoutQuality } from './quality'
import { newCanvas } from '../../utils/image'
import { useAppStore } from '../../store/useAppStore'

// The model sees the photo at its own input size; more pixels would only cost time.
const MODEL_SIDE = 1024
// The model holds hundreds of MB: after this long without work the worker goes, and the next cutout loads it again from the browser's cache.
const IDLE_MS = 3 * 60 * 1000

interface Pending {
  photoId: number
  quality: CutoutQuality
  // The last whole percent shown: the model's download reports far more often than that changes.
  percent: number
  resolve: () => void
  reject: (error: Error) => void
}

let worker: Worker | null = null
let idleTimer: ReturnType<typeof setTimeout> | undefined
let nextRequest = 0
const pending = new Map<number, Pending>()
// One photo at a time: the model holds the memory, and two runs would only slow each other.
let queue: Promise<unknown> = Promise.resolve()

function stopWorker(reason?: Error) {
  clearTimeout(idleTimer)
  worker?.terminate()
  worker = null
  pending.forEach((p) => p.reject(reason ?? new Error('stopped')))
  pending.clear()
}

function onReply(e: MessageEvent<CutoutReply>) {
  const reply = e.data
  const p = pending.get(reply.id)
  if (!p) return
  if (reply.type === 'progress') {
    const percent = Math.round(reply.value * 100)
    if (percent === p.percent) return
    p.percent = percent
    return setState(p.photoId, { status: 'running', progress: reply.value })
  }
  pending.delete(reply.id)
  if (reply.type === 'error') return p.reject(new Error(reply.message))
  setMask(p.photoId, maskFromAlpha(reply.alpha, reply.width, reply.height, reply.quality))
  p.resolve()
}

function startWorker(): Worker {
  clearTimeout(idleTimer)
  if (worker) return worker
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = onReply
  // A worker that dies (out of memory, a script that would not load) never answers: fail what it was doing and start afresh next time.
  w.onerror = (e) => {
    e.preventDefault()
    stopWorker(new Error(e.message || 'worker error'))
  }
  w.onmessageerror = () => stopWorker(new Error('worker message error'))
  worker = w
  return w
}

function idleLater() {
  clearTimeout(idleTimer)
  if (!pending.size) idleTimer = setTimeout(() => stopWorker(), IDLE_MS)
}

function compute(photoId: number, source: HTMLCanvasElement, quality: CutoutQuality): Promise<void> {
  const size = fitSize(source.width, source.height, MODEL_SIDE)
  const { ctx } = newCanvas(size.width, size.height, { willReadFrequently: true })
  if (!ctx) return Promise.reject(new Error('no canvas'))
  ctx.drawImage(source, 0, 0, size.width, size.height)
  const rgba = ctx.getImageData(0, 0, size.width, size.height).data
  const id = ++nextRequest
  const w = startWorker()
  return new Promise<void>((resolve, reject) => {
    pending.set(id, { photoId, quality, percent: -1, resolve, reject })
    const request: CutoutRequest = { id, quality, width: size.width, height: size.height, rgba }
    w.postMessage(request, [rgba.buffer])
  }).finally(idleLater)
}

type Target = { slide: number; index: number }

// A photo being cut out (queued or running): the slots waiting to show it, and a level asked for meanwhile.
interface Job {
  quality: CutoutQuality
  targets: Target[]
  next: CutoutQuality | null
}
const jobs = new Map<number, Job>()

function showIn(photoId: number, targets: Target[]) {
  const s = useAppStore.getState()
  for (const t of targets) if (s.slides[t.slide]?.slots[t.index]?.photoId === photoId) s.updateSlot(t.slide, t.index, { cutout: true })
}

// Cuts the photo's foreground out at this level (again, when the mask came from another level).
// With a target, that slot shows the cutout as soon as it is ready. Asked again while the photo is
// on its way, the slot waits for the same run, and another level is cut right after it.
export function requestCutout(photoId: number, quality: CutoutQuality, target?: Target) {
  const photo = useAppStore.getState().photos.find((p) => p.id === photoId)
  if (!photo) return
  const job = jobs.get(photoId)
  if (job) {
    if (target) job.targets.push(target)
    job.next = quality === job.quality ? null : quality
    return
  }
  if (maskOf(photoId)?.quality === quality) return showIn(photoId, target ? [target] : [])
  const started: Job = { quality, targets: target ? [target] : [], next: null }
  jobs.set(photoId, started)
  setState(photoId, { status: 'running', progress: null })
  queue = queue.then(() =>
    compute(photoId, photo.image, quality).then(
      () => {
        jobs.delete(photoId)
        setState(photoId, null)
        showIn(photoId, started.targets)
        if (started.next) requestCutout(photoId, started.next)
      },
      () => {
        jobs.delete(photoId)
        setState(photoId, { status: 'error' })
        useAppStore.getState().showToast(i18n.t(navigator.onLine ? 'cutout.failed' : 'cutout.offline'), undefined, true)
      },
    ),
  )
}
