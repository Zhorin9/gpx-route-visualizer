import { useEffect, useRef } from 'react'
import type Konva from 'konva'
import { Group, Image as KonvaImage, Rect } from 'react-konva'
import SlideBox from '../../core/canvas/SlideBox'
import { TERRAIN_BACKGROUND, terrainGround } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { onLiveDrawn, useAdjusting } from './adjust'
import { sceneOf, useSubject, type Subject } from './scenes'
import Haze from './Haze'
import { useModelPicture, useModelStates } from './useModelPicture'

// What of the subject is drawn on the slide: the picture for a file, the open model, or the last picture.
export function SubjectImage({ subject, picture }: { subject: Subject; picture: HTMLCanvasElement | null }) {
  const file = useModelStates((s) => s.files[subject.key])
  const live = useAdjusting((s) => (s.key === subject.key ? s.live : null))
  const node = useRef<Konva.Image>(null)
  useEffect(() => (live ? onLiveDrawn(() => node.current?.getLayer()?.batchDraw()) : undefined), [live])
  const image = file === undefined ? (live?.canvas ?? picture) : file
  return image && <KonvaImage ref={node} image={image} width={subject.width} height={subject.height} listening={false} perfectDrawEnabled={false} />
}

function SceneImage({ subject }: { subject: Subject }) {
  return <SubjectImage subject={subject} picture={useModelPicture(subject).picture} />
}

function Scene({ sceneKey, width, height }: { sceneKey: string; width: number; height: number }) {
  const subject = useSubject(sceneKey)
  const ground = useAppStore((s) => terrainGround(sceneOf(s, sceneKey)))
  return (
    <Group listening={false}>
      <Rect width={width} height={height} fill={ground} />
      {subject && <SceneImage subject={subject} />}
      {sceneKey === TERRAIN_BACKGROUND && <Haze />}
    </Group>
  )
}

export const TerrainFill = ({ width, height }: { width: number; height: number }) => <Scene sceneKey={TERRAIN_BACKGROUND} width={width} height={height} />

export function TerrainSlideNode({ id, index, width, height }: { id: string; index: number; width: number; height: number }) {
  return (
    <SlideBox slide={index}>
      <Scene sceneKey={id} width={width} height={height} />
    </SlideBox>
  )
}
