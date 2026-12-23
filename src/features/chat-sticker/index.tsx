import { useShallow } from 'zustand/react/shallow'
import { registerCanvasElement } from '../../core/canvas/registry'
import { useAppStore } from '../../store/useAppStore'
import ChatFields from './ChatFields'
import { ChatInstance } from './ChatNode'
import { IconChat } from './icon'
import { CHAT_KIND, chatIdOf, chatKind } from '../../core/model/chat'

function useChatKinds() {
  return useAppStore(useShallow((s) => s.chatStickers.map((c) => chatKind(c.id))))
}

export function registerChatSticker() {
  registerCanvasElement({
    kind: CHAT_KIND,
    family: 'data',
    label: 'chat.label',
    addLabel: 'chat.addLabel',
    meta: 'chat.meta',
    icon: <IconChat />,
    order: 24,
    useIsAvailable: () => useAppStore((s) => s.chatStickers.length > 0),
    useShowAgain: () => useAppStore((s) => s.addChatSticker),
    useInstances: useChatKinds,
    remove: (kind) => {
      const id = chatIdOf(kind)
      if (id != null) useAppStore.getState().removeChatSticker(id)
    },
    exists: (doc, kind) => doc.chatStickers.some((c) => c.id === chatIdOf(kind)),
    Node: ChatInstance,
    Editor: ChatFields,
  })
}
