import { Shape } from 'react-konva'
import { useShallow } from 'zustand/react/shallow'
import { useTranslation } from 'react-i18next'
import DraggableElement from '../../core/canvas/DraggableElement'
import { formatDistance } from '../../core/units'
import { useAppStore } from '../../store/useAppStore'
import { projectLook } from '../../utils/series'
import { colors } from '../../utils/wrappers/paint'
import { drawBoardingPass, type CardLabels } from './draw'
import { usePassLeg } from './hooks'
import { ASPECT, resolveFields, type BoardingPass } from './model'
import { boardingIdOf, boardingKind } from '../../core/model/boarding'

const LABEL_KEYS = ['header', 'rail', 'passenger', 'seat', 'gate', 'carriage', 'klass', 'distance', 'date', 'boarding', 'route', 'checked', 'validator'] as const

function Pass({ pass }: { pass: BoardingPass }) {
  const { t } = useTranslation()
  useAppStore((s) => s.fontsVersion)
  const units = useAppStore((s) => s.statsContent.units)
  const look = projectLook(useAppStore(useShallow((s) => ({ collage: s.collage, titleStyle: s.titleStyle, routeStyle: s.routeStyle, statsStyle: s.statsStyle }))))
  const leg = usePassLeg(pass)
  const fields = resolveFields(pass.fields, leg, (km) => formatDistance(km, units, 0))
  const c = colors(look)
  const labels = Object.fromEntries(LABEL_KEYS.map((key) => [key, t(`boarding.card.${key}`)])) as unknown as CardLabels
  const start = leg?.points.find((p) => p.time != null)?.time
  const paint = {
    paper: c.paper,
    ink: c.ink,
    accent: pass.color ?? c.accent,
    dark: c.dark,
    font: look.font,
    labels,
    mode: leg?.mode ?? null,
    route: leg?.points ?? [],
    time: start == null ? '' : new Date(start).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }),
  }
  const height = pass.width * ASPECT[pass.variant]
  return (
    <DraggableElement kind={boardingKind(pass.id)} width={pass.width} height={height} slide={pass.slide} defaultX={pass.x} defaultY={pass.y} rotation={pass.rotation}>
      <Shape width={pass.width} height={height} sceneFunc={(context) => drawBoardingPass(context._context, pass, fields, paint)} listening={false} perfectDrawEnabled={false} />
    </DraggableElement>
  )
}

export function BoardingInstance({ instance }: { instance: string }) {
  const id = boardingIdOf(instance)
  const pass = useAppStore((s) => s.boardingPasses.find((p) => p.id === id))
  return pass ? <Pass pass={pass} /> : null
}
