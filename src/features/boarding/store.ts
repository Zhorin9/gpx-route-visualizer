import { FORMATS } from '../../core/formats/registry'
import i18n from '../../i18n'
import { nextId } from '../../store/defaults'
import { dropElement, duplicated, selected, slideInView } from '../../store/elements'
import type { SliceContext } from '../../store/types'
import { ASPECT, DEFAULT_WIDTH, EMPTY_FIELDS, firstLeg, variantOf, type BoardingPass } from './model'
import { boardingKind } from '../../core/model/boarding'

export interface BoardingSlice {
  addBoardingPass: () => string
  duplicateBoardingPass: (id: number) => void
  removeBoardingPass: (id: number) => void
  updateBoardingPass: (id: number, patch: Partial<BoardingPass>) => void
}

export function createBoardingSlice({ get, commit }: SliceContext): BoardingSlice {
  return {
    addBoardingPass: () => {
      const s = get()
      const { w, h } = FORMATS[s.aspectKey]
      const leg = firstLeg(s.routeSource?.parts ?? [])
      const variant = variantOf(leg?.plan?.mode ?? null)
      const width = DEFAULT_WIDTH[variant]
      const jokes = variant === 'rail'
        ? { seat: '45', gate: '7', klass: i18n.t('boarding.sample.klass') }
        : { seat: i18n.t('boarding.sample.seat'), gate: i18n.t('boarding.sample.gate'), klass: i18n.t('boarding.sample.klass'), boarding: i18n.t('boarding.sample.boarding') }
      const pass: BoardingPass = {
        id: nextId(s.boardingPasses),
        slide: slideInView(s).id,
        x: (w - width) / 2,
        y: (h - width * ASPECT[variant]) / 2,
        width,
        rotation: variant === 'rail' ? 1.5 : -2.5,
        partId: leg?.id ?? null,
        variant,
        fields: { ...EMPTY_FIELDS, ...jokes },
        stamp: variant === 'plane',
        color: null,
      }
      commit(`boarding:add:${pass.id}`, { boardingPasses: [...s.boardingPasses, pass], ...selected(boardingKind(pass.id)) })
      return boardingKind(pass.id)
    },
    duplicateBoardingPass: (id) => {
      const s = get()
      const copy = duplicated(s, s.boardingPasses, id, boardingKind)
      if (copy) commit(`boarding:add:${copy.id}`, { boardingPasses: copy.items, ...copy.beside })
    },
    removeBoardingPass: (id) => commit('boarding:remove', (s) => ({ boardingPasses: s.boardingPasses.filter((p) => p.id !== id), ...dropElement(s, boardingKind(id)) })),
    updateBoardingPass: (id, patch) =>
      commit(`boarding:${id}:${Object.keys(patch).join()}`, (s) => ({ boardingPasses: s.boardingPasses.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
  }
}
