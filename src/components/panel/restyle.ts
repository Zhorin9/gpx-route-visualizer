import { flushSync } from 'react-dom'
import { applyTransform } from '../../utils/geometry'
import { routeScene } from '../../core/route/scene'
import { setPending, settlePending } from '../../store/pendingChange'
import { useAppStore } from '../../store/useAppStore'
import { FORMATS } from '../../core/formats/registry'

const RUNNING = 'is-restyling'

let latest: ViewTransition | null = null

function routeStart(post: DOMRect, viewport: DOMRect) {
  const scene = routeScene.current
  const { w, h } = FORMATS[useAppStore.getState().aspectKey]
  const at = scene && applyTransform({ x: scene.projected[scene.range.start * 2], y: scene.projected[scene.range.start * 2 + 1] }, scene.transform)
  const onCard = at && at.x >= 0 && at.x <= w && at.y >= 0 && at.y <= h
  const scale = post.height / h
  const x = post.left - viewport.left + (onCard ? at.x * scale : post.width / 2)
  const y = post.top - viewport.top + (onCard ? at.y * scale : post.height / 2)
  return { x, y }
}

// Lays the new look over the post outwards from the start of the ride.
export function restyle(change: () => void, onDoubleClick?: () => void) {
  settlePending()
  const viewport = document.querySelector('.canvas-viewport')
  const post = viewport?.querySelector('.stage-wrapper')?.getBoundingClientRect()
  if (!viewport || !post || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()

  const around = viewport.getBoundingClientRect()
  const { x, y } = routeStart(post, around)
  const reach = Math.max(...[post.left, post.right].flatMap((a) => [post.top, post.bottom].map((b) => Math.hypot(a - around.left - x, b - around.top - y))))
  const root = document.documentElement
  root.style.setProperty('--restyle-x', `${x}px`)
  root.style.setProperty('--restyle-y', `${y}px`)
  root.style.setProperty('--restyle-reach', `${Math.ceil(reach)}px`)
  root.classList.add(RUNNING)
  setPending(change)
  // While the browser takes its picture, a second click falls through to the root instead of the card.
  const secondClick = (e: MouseEvent) => e.target === root && onDoubleClick?.()
  document.addEventListener('dblclick', secondClick)
  const transition = document.startViewTransition(() => flushSync(settlePending))
  latest = transition
  // A quicker next click cuts this one short; that is no error.
  transition.ready.catch(() => {})
  void transition.finished.finally(() => {
    document.removeEventListener('dblclick', secondClick)
    if (latest === transition) root.classList.remove(RUNNING)
  })
}
