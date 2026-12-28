import type { ComponentType } from 'react'
import type { RouteColoring } from './coloring'
import type { RouteGeometry } from './geometry'
import type { CameraView } from './view'
import type { RouteTransform } from '../../types'

// Features plug in at start-up, so the route never imports them.

type Hook<T> = () => T

let headHook: Hook<number | null> = () => null
let coloringHook: Hook<RouteColoring | null> = () => null
let viewHook: Hook<CameraView | null> = () => null
const decorations: ComponentType<{ geometry: RouteGeometry }>[] = []
const labelLayers: ComponentType<{ transform: RouteTransform }>[] = []

// Fractional track index the route is drawn up to, or null for the static view.
export function provideRouteHead(hook: Hook<number | null>) {
  headHook = hook
}

// A colouring that replaces the route colour, or null to keep it.
export function provideRouteColoring(hook: Hook<RouteColoring | null>) {
  coloringHook = hook
}

// What the camera shows right now, or null for the static view.
export function provideWorldView(hook: Hook<CameraView | null>) {
  viewHook = hook
}

// Drawn inside the route group, above the line (e.g. the glowing head of the animation).
export function addRouteDecoration(component: ComponentType<{ geometry: RouteGeometry }>) {
  if (!decorations.includes(component)) decorations.push(component)
}

// Drawn beside the route, outside its group, so text stays upright as the route turns (as place labels are).
export function addRouteLabels(component: ComponentType<{ transform: RouteTransform }>) {
  if (!labelLayers.includes(component)) labelLayers.push(component)
}

export const useRouteHead = () => headHook()
export const useProvidedColoring = () => coloringHook()
export const useWorldView = () => viewHook()
export const routeDecorations = (): readonly ComponentType<{ geometry: RouteGeometry }>[] => decorations
export const routeLabelLayers = (): readonly ComponentType<{ transform: RouteTransform }>[] => labelLayers

// The head of the ride on a 3D model that carries the route, in parts of the slide; null when the flat line does.
let modelHead: () => { x: number; y: number } | null = () => null

export function provideModelHead(hook: typeof modelHead) {
  modelHead = hook
}

export const useModelHead = () => modelHead()
