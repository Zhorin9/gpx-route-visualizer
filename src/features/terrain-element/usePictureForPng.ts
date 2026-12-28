import { useEffect } from 'react'
import i18n from '../../i18n'
import { terrainKind } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { provideSharpener } from '../../utils/exportElement'
import { selectBoards } from './boards'
import { failureOf, pictures } from './pictures'
import { selectModelRoute } from './route'
import { itemSubject } from './scenes'
import { dropFilePicture, setFilePicture, wantOf } from './useModelPicture'

// The model saved alone, as a PNG of its own.
export default function usePictureForPng(id: number) {
  useEffect(
    () =>
      provideSharpener({ kind: 'element', element: terrainKind(id) }, async (scale) => {
        const s = useAppStore.getState()
        const item = s.terrainModels.find((m) => m.id === id)
        const route = selectModelRoute(s)
        if (!item) return () => {}
        if (!route) throw new Error(i18n.t('terrainModel.noRoute'))
        const subject = itemSubject(item)
        try {
          setFilePicture(terrainKind(id), await pictures.draw(wantOf(subject, route, scale, selectBoards(s, subject))))
        } catch (err) {
          throw new Error(i18n.t(`terrainModel.problems.${failureOf(err)}`), { cause: err })
        }
        return () => dropFilePicture(terrainKind(id))
      }),
    [id],
  )
}
