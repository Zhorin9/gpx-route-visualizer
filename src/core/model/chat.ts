import type { SlideId } from '../../types'

// A screenshot-like stack of chat bubbles, used as a caption or a joke next to a photo.
// Generic on purpose: no logos, names or icons of any messenger; themes are only colours.
export type ChatSender = 'me' | 'them' | 'quote'
export type ChatTheme = 'light' | 'dark' | 'green' | 'blue'

export interface ChatMessage {
  id: number
  text: string
  from: ChatSender
}

export interface ChatSticker {
  id: number
  slide: SlideId
  x: number
  y: number
  // Widest a bubble may grow, in frame pixels.
  width: number
  fontSize: number
  fontFamily: string
  rotation: number
  opacity: number
  theme: ChatTheme
  // Small grey line above the stack; null when off.
  replyLabel: string | null
  messages: ChatMessage[]
}

export const CHAT_KIND = 'chatSticker'
export const chatKind = (id: number) => `${CHAT_KIND}:${id}`
export const chatIdOf = (kind: string): number | null => (kind.startsWith(`${CHAT_KIND}:`) ? Number(kind.slice(CHAT_KIND.length + 1)) : null)

export const CHAT_THEMES: Record<ChatTheme, { them: { bg: string; text: string }; me: { bg: string; text: string }; label: string }> = {
  light: { them: { bg: '#f4f4f5', text: '#111111' }, me: { bg: '#a98bf5', text: '#ffffff' }, label: '#8a8a93' },
  dark: { them: { bg: '#3a3a42', text: '#f4f4f5' }, me: { bg: '#a98bf5', text: '#ffffff' }, label: '#9a9aa6' },
  green: { them: { bg: '#f4f4f5', text: '#111111' }, me: { bg: '#3fb950', text: '#ffffff' }, label: '#7a8a80' },
  blue: { them: { bg: '#e5e7eb', text: '#111111' }, me: { bg: '#2f81f7', text: '#ffffff' }, label: '#7d8794' },
}

export const DEFAULT_CHAT: Omit<ChatSticker, 'id' | 'slide' | 'messages' | 'replyLabel'> = {
  x: 60,
  y: 60,
  width: 600,
  fontSize: 34,
  fontFamily: 'Inter',
  rotation: 0,
  opacity: 1,
  theme: 'light',
}
