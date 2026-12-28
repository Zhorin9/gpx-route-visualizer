import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Group, Rect, Text } from 'react-konva'
import { useShallow } from 'zustand/react/shallow'
import DraggableElement from '../../core/canvas/DraggableElement'
import { terrainHeightOf, terrainIdOf, terrainKind, terrainPlace, type TerrainModelItem } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { UI_ONLY } from '../../utils/exportImage'
import { SubjectImage } from './SceneNode'
import { itemSubject } from './scenes'
import usePictureForPng from './usePictureForPng'
import { tryAgain, useModelPicture } from './useModelPicture'

const PAPER = '#fbf8f0'
const INK = '#2c332e'
const FONT = 'Archivo, sans-serif'

// Never exported. It stands where the block will, and is the same calm paper on any background.
function Notice({ width, height, text, action, onAction }: { width: number; height: number; text: string; action?: string; onAction?: () => void }) {
  const size = Math.min(36, width * 0.045)
  const w = Math.min(width * 0.86, 620)
  const h = action ? size * 6.4 : size * 3.4
  const buttonW = size * 10
  return (
    <Group name={UI_ONLY} x={(width - w) / 2} y={(height - h) / 2}>
      <Rect width={w} height={h} cornerRadius={size * 0.3} fill={PAPER} stroke={INK} strokeWidth={1} opacity={0.95} listening={false} />
      <Text text={text} x={size} width={w - size * 2} height={action ? size * 3.6 : h} align="center" verticalAlign="middle" fontSize={size} lineHeight={1.25} fontFamily={FONT} fill={INK} listening={false} />
      {action && (
        <Group x={(w - buttonW) / 2} y={size * 3.8} onClick={onAction} onTap={onAction}>
          <Rect width={buttonW} height={size * 1.9} cornerRadius={size * 0.2} fill={INK} />
          <Text text={action} width={buttonW} height={size * 1.9} align="center" verticalAlign="middle" fontSize={size * 0.9} fontFamily={FONT} fontStyle="600" fill={PAPER} listening={false} />
        </Group>
      )}
    </Group>
  )
}

function Model({ item }: { item: TerrainModelItem }) {
  const { t } = useTranslation()
  const subject = useMemo(() => itemSubject(item), [item])
  const { hasRoute, picture, problem, waiting } = useModelPicture(subject)
  usePictureForPng(item.id)
  const place = useAppStore(useShallow((s) => terrainPlace(item, s.aspectKey)))
  const own = useAppStore((s) => s.placements[terrainKind(item.id)])
  const { width } = item
  const height = terrainHeightOf(item)
  return (
    <DraggableElement kind={terrainKind(item.id)} width={width} height={height} slide={item.slide} defaultX={place.x} defaultY={place.y}>
      <SubjectImage subject={subject} picture={picture} at={{ x: own?.x ?? place.x, y: own?.y ?? place.y }} />
      {!hasRoute && <Notice width={width} height={height} text={t('terrainModel.noRoute')} />}
      {hasRoute && waiting && !picture && <Notice width={width} height={height} text={t('terrainModel.waiting')} />}
      {hasRoute && problem && <Notice width={width} height={height} text={t(`terrainModel.problems.${problem}`)} action={t('terrainModel.retry')} onAction={() => tryAgain(subject.key)} />}
    </DraggableElement>
  )
}

export function ModelInstance({ instance }: { instance: string }) {
  const id = terrainIdOf(instance)
  const item = useAppStore((s) => s.terrainModels.find((m) => m.id === id))
  return item ? <Model item={item} /> : null
}
