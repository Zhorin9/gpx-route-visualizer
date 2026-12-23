import { FORMATS } from '../../core/formats/registry'
import i18n from '../../i18n'
import { nextId } from '../../store/defaults'
import { dropElement, duplicated, selected, slideInView } from '../../store/elements'
import type { SliceContext } from '../../store/types'
import { DEFAULT_CHAT, chatKind, type ChatSticker } from '../../core/model/chat'

export interface ChatSlice {
  // Starts with a question and two answers, on the slide in view.
  addChatSticker: () => string
  duplicateChatSticker: (id: number) => void
  removeChatSticker: (id: number) => void
  updateChatSticker: (id: number, patch: Partial<ChatSticker>) => void
}

export function createChatSlice({ get, commit }: SliceContext): ChatSlice {
  return {
    addChatSticker: () => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const sticker: ChatSticker = {
        ...DEFAULT_CHAT,
        id: nextId(s.chatStickers),
        slide: slideInView(s).id,
        x: (w - DEFAULT_CHAT.width) / 2,
        y: h / 3,
        replyLabel: i18n.t('chat.replyLabel'),
        messages: [
          { id: 1, text: i18n.t('chat.sampleQuote'), from: 'quote' },
          { id: 2, text: i18n.t('chat.sampleReply'), from: 'them' },
        ],
      }
      commit(`chat:add:${sticker.id}`, { chatStickers: [...s.chatStickers, sticker], ...selected(chatKind(sticker.id)) })
      return chatKind(sticker.id)
    },
    duplicateChatSticker: (id) => {
      const s = get()
      const copy = duplicated(s, s.chatStickers, id, chatKind)
      if (copy) commit(`chat:add:${copy.id}`, { chatStickers: copy.items, ...copy.beside })
    },
    removeChatSticker: (id) => commit('chat:remove', (s) => ({ chatStickers: s.chatStickers.filter((c) => c.id !== id), ...dropElement(s, chatKind(id)) })),
    updateChatSticker: (id, patch) => commit(`chat:${id}:${Object.keys(patch).join()}`, (s) => ({ chatStickers: s.chatStickers.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
  }
}
