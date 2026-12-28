import { Text } from 'react-konva'
import DraggableElement from '../../../core/canvas/DraggableElement'
import { FORMATS, bottomInset } from '../../../core/formats/registry'
import { useAppStore } from '../../../store/useAppStore'
import { konvaFontStyle } from '../../../utils/fonts'
import { measureTextWidth } from '../../../utils/measureText'
import { creditShown } from '../model/styles'
import { MAP_CREDIT_KIND } from '../../../core/model/map'
import { terrainGround } from '../../../core/model/terrainModel'
import { landPhotos, landShown, landSlide } from '../../../store/sceneryData'
import { INK, PAPER, toneOf } from '../../../utils/color'
import { isTerrainSlide } from '../../../utils/series'

const MARGIN = 24

// The licence requires the credit to stay on the frame.
export default function MapCreditNode() {
  const settings = useAppStore((s) => s.map)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const fontFamily = useAppStore((s) => s.statsStyle.fontFamily)
  const textColor = useAppStore((s) => s.statsStyle.color)
  useAppStore((s) => s.fontsVersion)

  const mapShown = useAppStore((s) => s.collage.bgKind === 'map')
  const models = useAppStore(landShown)
  const photos = useAppStore(landPhotos)
  // With no map behind the slides it stands by the first model.
  const slide = useAppStore((s) => (mapShown ? undefined : landSlide(s)))
  // The land has a ground of its own, and may lie dark or light under the credit.
  const ground = useAppStore((s) => {
    const own = s.slides.find((sl) => sl.id === slide)
    if (own && isTerrainSlide(own)) return terrainGround(own.terrain)
    return !mapShown && s.collage.bgKind === 'terrain' ? terrainGround(s.collage.terrain) : null
  })
  const text = creditShown(mapShown ? settings : null, models, photos)
  const size = settings.creditSize
  const fontStyle = konvaFontStyle(fontFamily)
  const width = Math.ceil(measureTextWidth(text, fontFamily, size, fontStyle))
  const { w, h, safeZone } = FORMATS[aspectKey]
  return (
    <DraggableElement
      kind={MAP_CREDIT_KIND}
      width={width}
      height={size}
      slide={slide}
      defaultX={w - (safeZone?.right ?? 0) - MARGIN - width}
      defaultY={h - Math.min(bottomInset(aspectKey), (safeZone?.bottom ?? 0) + MARGIN) - size}
    >
      <Text
        text={text}
        fontSize={size}
        fontFamily={fontFamily}
        fontStyle={fontStyle}
        fill={settings.creditColor ?? (ground ? (toneOf(ground) === 'dark' ? PAPER : INK) : textColor)}
        {...(ground && { stroke: ground, strokeWidth: size * 0.3, lineJoin: 'round', fillAfterStrokeEnabled: true })}
        opacity={ground ? 1 : 0.8}
        listening={false}
        perfectDrawEnabled={false}
      />
    </DraggableElement>
  )
}
