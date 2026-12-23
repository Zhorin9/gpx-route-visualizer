import { DEFAULT_MAP_STICKER, stickerKind, type MapStickerSettings } from '../../core/model/mapSticker'
import { nextId } from '../../store/defaults'
import { dropElement, placedBeside, selected } from '../../store/elements'
import type { DocumentState, SliceContext } from '../../store/types'

export interface MapStickerSlice {
  addMapSticker: () => string
  duplicateMapSticker: (id: number) => void
  removeMapSticker: (id: number) => void
  updateMapSticker: (id: number, patch: Partial<MapStickerSettings>) => void
  arrangeMapStickers: (layout: Pick<DocumentState, 'mapStickers' | 'placements' | 'layerOrder'>) => void
}

export function createMapStickerSlice({ get, commit }: SliceContext): MapStickerSlice {
  return {
    addMapSticker: () => {
      const s = get()
      const sticker = { ...DEFAULT_MAP_STICKER, id: nextId(s.mapStickers) }
      commit(`mapSticker:add:${sticker.id}`, { mapStickers: [...s.mapStickers, sticker], selection: { kind: 'element', element: stickerKind(sticker.id) } })
      return stickerKind(sticker.id)
    },
    duplicateMapSticker: (id) => {
      const s = get()
      const source = s.mapStickers.find((m) => m.id === id)
      if (!source) return
      const copy = { ...source, id: nextId(s.mapStickers) }
      commit(`mapSticker:add:${copy.id}`, {
        mapStickers: [...s.mapStickers, copy],
        placements: placedBeside(s, stickerKind(id), stickerKind(copy.id)),
        ...selected(stickerKind(copy.id)),
      })
    },
    removeMapSticker: (id) =>
      commit('mapSticker:remove', (s) => ({
        mapStickers: s.mapStickers.filter((m) => m.id !== id),
        ...dropElement(s, stickerKind(id)),
      })),
    updateMapSticker: (id, patch) => commit(`mapSticker:${id}`, (s) => ({ mapStickers: s.mapStickers.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    arrangeMapStickers: (layout) => commit('mapSticker:arrange', layout),
  }
}
