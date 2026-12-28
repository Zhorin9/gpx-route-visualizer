import { useEffect, useMemo } from 'react'
import { Group } from 'react-konva'
import { useOthersOpacity } from '../core/animation/layers'
import { frameOverlays } from '../core/canvas/chrome'
import { canvasElement } from '../core/canvas/registry'
import { ROUTE_LAYER, elementLayer, publishLayerKeys } from '../core/canvas/layers'
import useLayerOrder from '../hooks/useLayerOrder'
import { filmModel } from '../store/sceneryData'
import { useAppStore } from '../store/useAppStore'
import EditableText from './EditableText'
import { FramedPhoto } from './PhotoLayer'
import LooseIcon from './place/LooseIcon'
import RouteGroup from './RouteGroup'
import SlideBox from '../core/canvas/SlideBox'

function TextLayer({ id }: { id: number }) {
  const node = useAppStore((s) => s.texts.find((t) => t.id === id))
  if (!node) return null
  return node.icon ? <LooseIcon node={node} /> : <EditableText node={node} />
}

function LayerNode({ layer }: { layer: string }) {
  if (layer === ROUTE_LAYER) {
    return (
      <SlideBox slide={0}>
        <RouteGroup />
      </SlideBox>
    )
  }
  const [kind, ...rest] = layer.split(':')
  if (kind === 'slot') return <FramedPhoto slide={Number(rest[0])} index={Number(rest[1])} />
  if (kind === 'text') return <TextLayer id={Number(rest[0])} />
  const element = rest.join(':')
  const def = canvasElement(element)
  return def ? <def.Node instance={element} /> : null
}

function OtherLayer({ layer }: { layer: string }) {
  const opacity = useOthersOpacity()
  // A model that carries the route stays, as the route does.
  const carries = useAppStore((s) => layer === elementLayer(filmModel(s) ?? ''))
  const node = useMemo(() => <LayerNode layer={layer} />, [layer])
  return opacity == null ? node : <Group opacity={carries ? 1 : opacity}>{node}</Group>
}

export default function OrderedLayers() {
  const keys = useLayerOrder()
  useEffect(() => publishLayerKeys(keys), [keys])
  return (
    <>
      {keys.map((key) => (key === ROUTE_LAYER ? <LayerNode key={key} layer={key} /> : <OtherLayer key={key} layer={key} />))}
      {frameOverlays().map((Overlay, i) => (
        <Overlay key={i} />
      ))}
    </>
  )
}
