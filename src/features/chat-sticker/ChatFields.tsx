import { useTranslation } from 'react-i18next'
import CheckboxField from '../../components/fields/CheckboxField'
import FontField from '../../components/fields/FontField'
import RotationField from '../../components/fields/RotationField'
import SliderField from '../../components/fields/SliderField'
import TextField from '../../components/fields/TextField'
import ElementPngSection from '../../components/panel/ElementPngSection'
import { IconCopy, IconTrash } from '../../components/icons'
import Button from '../../components/ui/Button'
import Segmented from '../../components/ui/Segmented'
import { nextId } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import { chatIdOf, chatKind, type ChatMessage, type ChatSender, type ChatSticker, type ChatTheme } from '../../core/model/chat'

export default function ChatFields() {
  const sticker = useAppStore((s) => {
    const id = s.selection?.kind === 'element' ? chatIdOf(s.selection.element) : null
    return s.chatStickers.find((c) => c.id === id)
  })
  return sticker ? <ChatEditor sticker={sticker} /> : null
}

function ChatEditor({ sticker }: { sticker: ChatSticker }) {
  const { t } = useTranslation()
  const update = useAppStore((s) => s.updateChatSticker)
  const duplicate = useAppStore((s) => s.duplicateChatSticker)
  const remove = useAppStore((s) => s.removeChatSticker)
  const set = (patch: Partial<ChatSticker>) => update(sticker.id, patch)
  const setMessages = (messages: ChatMessage[]) => set({ messages })
  const patchMessage = (id: number, patch: Partial<ChatMessage>) => setMessages(sticker.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  const moveMessage = (index: number, dir: -1 | 1) => {
    const next = [...sticker.messages]
    const to = index + dir
    if (to < 0 || to >= next.length) return
    ;[next[index], next[to]] = [next[to], next[index]]
    setMessages(next)
  }
  const senders: ChatSender[] = ['me', 'them', 'quote']
  const themes: ChatTheme[] = ['light', 'dark', 'green', 'blue']
  return (
    <>
      <div className="chat-messages">
        {sticker.messages.map((m, i) => (
          <div key={m.id} className="chat-message">
            <TextField label={t('chat.message')} value={m.text} multiline onChange={(text) => patchMessage(m.id, { text })} />
            <Segmented
              label={t('chat.sender')}
              showLabel
              value={m.from}
              options={senders.map((value) => ({ value, label: t(`chat.senders.${value}`) }))}
              onChange={(from) => patchMessage(m.id, { from })}
            />
            <div className="button-row">
              <Button size="sm" variant="ghost" disabled={i === 0} aria-label={t('chat.up')} onClick={() => moveMessage(i, -1)}>
                ↑
              </Button>
              <Button size="sm" variant="ghost" disabled={i === sticker.messages.length - 1} aria-label={t('chat.down')} onClick={() => moveMessage(i, 1)}>
                ↓
              </Button>
              <Button size="sm" variant="ghost" icon={<IconTrash />} aria-label={t('chat.deleteMessage')} onClick={() => setMessages(sticker.messages.filter((x) => x.id !== m.id))}>
                {t('chat.deleteMessage')}
              </Button>
            </div>
          </div>
        ))}
        <Button size="sm" onClick={() => setMessages([...sticker.messages, { id: nextId(sticker.messages), text: '', from: 'them' }])}>
          {t('chat.addMessage')}
        </Button>
      </div>
      <Segmented
        label={t('chat.theme')}
        showLabel
        value={sticker.theme}
        options={themes.map((value) => ({ value, label: t(`chat.themes.${value}`) }))}
        onChange={(theme) => set({ theme })}
      />
      <FontField value={sticker.fontFamily} onChange={(fontFamily) => set({ fontFamily })} />
      <SliderField label={t('chat.size')} value={sticker.fontSize} min={16} max={72} defaultValue={34} onChange={(fontSize) => set({ fontSize })} />
      <SliderField label={t('chat.width')} value={sticker.width} min={200} max={1000} step={10} defaultValue={600} onChange={(width) => set({ width })} />
      <SliderField label={t('chat.opacity')} unit="%" value={Math.round(sticker.opacity * 100)} min={0} max={100} defaultValue={100} onChange={(v) => set({ opacity: v / 100 })} />
      <RotationField value={sticker.rotation} onChange={(rotation) => set({ rotation })} />
      <CheckboxField label={t('chat.replyLabelOn')} checked={sticker.replyLabel !== null} onChange={(on) => set({ replyLabel: on ? t('chat.replyLabel') : null })} />
      {sticker.replyLabel !== null && <TextField label={t('chat.replyLabelText')} value={sticker.replyLabel} onChange={(replyLabel) => set({ replyLabel })} />}
      <div className="button-row">
        <Button size="sm" variant="ghost" icon={<IconCopy />} onClick={() => duplicate(sticker.id)}>
          {t('chat.duplicate')}
        </Button>
        <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => remove(sticker.id)}>
          {t('chat.delete')}
        </Button>
      </div>
      <ElementPngSection target={{ kind: 'element', element: chatKind(sticker.id) }} />
    </>
  )
}
