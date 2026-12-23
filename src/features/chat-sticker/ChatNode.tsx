import { Group, Rect, Text } from 'react-konva'
import DraggableElement from '../../core/canvas/DraggableElement'
import { useAppStore } from '../../store/useAppStore'
import { konvaFontStyle } from '../../utils/fonts'
import { measureTextWidth } from '../../utils/measureText'
import { METRICS, layoutChat } from './layout'
import { CHAT_THEMES, chatIdOf, chatKind, type ChatSticker } from '../../core/model/chat'

// Bubbles are drawn in the sticker's own frame: the sticker's box is the widest bubble's width.
export default function ChatBubbles({ sticker }: { sticker: ChatSticker }) {
  useAppStore((s) => s.fontsVersion)
  const fontStyle = konvaFontStyle(sticker.fontFamily)
  const layout = layoutChat(sticker, (text) => measureTextWidth(text, sticker.fontFamily, sticker.fontSize, fontStyle))
  const colors = CHAT_THEMES[sticker.theme]
  const f = sticker.fontSize
  const padX = METRICS.padX * f
  const padY = METRICS.padY * f
  const lineH = METRICS.line * f
  return (
    <DraggableElement kind={chatKind(sticker.id)} width={sticker.width} height={layout.height} slide={sticker.slide} defaultX={sticker.x} defaultY={sticker.y} rotation={sticker.rotation}>
      <Group opacity={sticker.opacity}>
        {layout.label && sticker.replyLabel && (
          <Text text={sticker.replyLabel} x={0} y={layout.label.y} fontSize={f * 0.85} fontFamily={sticker.fontFamily} fontStyle={fontStyle} fill={colors.label} listening={false} perfectDrawEnabled={false} />
        )}
        {layout.bubbles.map((b, i) => {
          const quote = b.from === 'quote'
          const palette = b.from === 'them' ? colors.them : colors.me
          return (
            <Group key={i}>
              <Rect x={b.x} y={b.y} width={b.w} height={b.h} cornerRadius={b.r} fill={palette.bg} opacity={quote ? 0.75 : 1} listening={false} />
              {quote && <Rect x={b.x} y={b.y + b.r * 0.4} width={4} height={Math.max(0, b.h - b.r * 0.8)} cornerRadius={2} fill={colors.me.bg} listening={false} />}
              {b.lines.map((line, j) => (
                <Text
                  key={j}
                  text={line}
                  x={b.x + padX}
                  y={b.y + padY + j * lineH}
                  fontSize={f}
                  fontFamily={sticker.fontFamily}
                  fontStyle={fontStyle}
                  fill={palette.text}
                  listening={false}
                  perfectDrawEnabled={false}
                />
              ))}
            </Group>
          )
        })}
      </Group>
    </DraggableElement>
  )
}

export function ChatInstance({ instance }: { instance: string }) {
  const id = chatIdOf(instance)
  const sticker = useAppStore((s) => s.chatStickers.find((c) => c.id === id))
  return sticker ? <ChatBubbles sticker={sticker} /> : null
}
