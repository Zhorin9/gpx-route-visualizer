import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import SliderField from '../fields/SliderField'
import CheckboxField from '../fields/CheckboxField'
import ColorField from '../fields/ColorField'
import Section from '../ui/Section'
import { DEFAULT_ROUTE_STYLE, STYLE_PRESETS } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import { useThread } from '../../store/selectors'
import type { RouteCasing, RouteEcho, RouteStyle, StylePreset } from '../../types'
import type { TKey } from '../../i18n'

// The line's width plus 80%, at the default 5 px line, with the sticker's ink and offset.
const DEFAULT_CASING: RouteCasing = { width: 4, color: '#241a26', dx: 3, dy: 3 }

// The style board's sketchbook: half as wide, half as strong, a little down and right.
const DEFAULT_ECHO: RouteEcho = { width: 0.45, opacity: 0.5, dx: 3, dy: 6 }

const PRESET_LABELS: Record<StylePreset, TKey> = { flat: 'styleTab.presetFlat', neon: 'styleTab.presetNeon' }

function matchesPreset(style: RouteStyle, preset: StylePreset): boolean {
  return Object.entries(STYLE_PRESETS[preset]).every(([key, value]) => style[key as keyof RouteStyle] === value)
}

const CURVE = 'M4 20 C18 4 32 24 52 8'

interface Look {
  id: string
  label: TKey
  // Drawn on the shell's dark green, as a neon line is seen at night.
  dark?: boolean
  on: (style: RouteStyle) => boolean
  // What a click changes: a preset sets its values, the rest switch one thing on or off.
  toggle: (style: RouteStyle) => Partial<RouteStyle>
  Drawing: ComponentType<{ color: string }>
}

const LOOKS: Look[] = [
  {
    id: 'flat',
    label: PRESET_LABELS.flat,
    on: (s) => matchesPreset(s, 'flat'),
    toggle: () => STYLE_PRESETS.flat,
    Drawing: ({ color }) => <path d={CURVE} stroke={color} strokeWidth={3} />,
  },
  {
    id: 'neon',
    label: PRESET_LABELS.neon,
    dark: true,
    on: (s) => matchesPreset(s, 'neon'),
    toggle: () => STYLE_PRESETS.neon,
    Drawing: ({ color }) => (
      <>
        <path d={CURVE} stroke={color} strokeWidth={8} strokeOpacity={0.35} />
        <path d={CURVE} stroke={color} strokeWidth={1.6} />
      </>
    ),
  },
  {
    id: 'pen',
    label: 'styleTab.lookPen',
    on: (s) => !!s.pen,
    toggle: (s) => ({ pen: s.pen ? undefined : 1 }),
    Drawing: ({ color }) => <path d="M4 20 C9 15 12 9 17 10 C22 11 24 18 30 17 C37 16 42 9 52 8" stroke={color} strokeWidth={2.6} />,
  },
  {
    id: 'echo',
    label: 'styleTab.lookEcho',
    on: (s) => !!s.echo,
    toggle: (s) => ({ echo: s.echo ? undefined : DEFAULT_ECHO }),
    Drawing: ({ color }) => (
      <>
        <path d={CURVE} stroke={color} strokeWidth={1.3} strokeOpacity={0.5} transform="translate(2 4)" />
        <path d={CURVE} stroke={color} strokeWidth={2.6} />
      </>
    ),
  },
  {
    id: 'casing',
    label: 'styleTab.lookCasing',
    on: (s) => !!s.casing,
    toggle: (s) => ({ casing: s.casing ? undefined : DEFAULT_CASING }),
    Drawing: ({ color }) => (
      <>
        <path className="look-ink" d={CURVE} strokeWidth={6} transform="translate(2 2)" />
        <path className="look-ink" d={CURVE} strokeWidth={6} />
        <path d={CURVE} stroke={color} strokeWidth={3} />
      </>
    ),
  },
  {
    id: 'thread',
    label: 'styleTab.lookThread',
    on: (s) => !!s.thread,
    toggle: (s) => ({ thread: !s.thread }),
    Drawing: ({ color }) => (
      <>
        <path d={CURVE} stroke={color} strokeWidth={5} />
        <path className="look-twist" d={CURVE} strokeWidth={5} strokeDasharray="1.2 3" strokeLinecap="butt" />
        <circle cx={4} cy={20} r={4} fill={color} />
        <circle cx={52} cy={8} r={4} fill={color} />
      </>
    ),
  },
  {
    id: 'dashed',
    label: 'styleTab.lookDashed',
    on: (s) => s.dashed,
    toggle: (s) => ({ dashed: !s.dashed, dotted: false }),
    Drawing: ({ color }) => <path d={CURVE} stroke={color} strokeWidth={3} strokeDasharray="6 5" strokeLinecap="butt" />,
  },
  {
    id: 'dotted',
    label: 'styleTab.lookDotted',
    on: (s) => s.dotted,
    toggle: (s) => ({ dotted: !s.dotted, dashed: false }),
    Drawing: ({ color }) => <path d={CURVE} stroke={color} strokeWidth={3.4} strokeDasharray="0.1 6" />,
  },
  {
    id: 'schematic',
    label: 'styleTab.schematic',
    on: (s) => s.shape === 'schematic',
    toggle: (s) => ({ shape: s.shape === 'schematic' ? 'natural' : 'schematic' }),
    Drawing: ({ color }) => <path d="M4 20 L18 11 L32 17 L52 8" stroke={color} strokeWidth={3} strokeLinejoin="round" />,
  },
]

// The line's looks as small drawings in the route's own colour: a preset (Płaska, Neon) or one thing switched
// on or off (a hand-drawn tremble, a sticker's outline, dashes). Fine settings of each stay under Efekty.
export function LineStyleSections() {
  const { t } = useTranslation()
  const ownStyle = useAppStore((s) => s.routeStyle)
  const thread = useThread()
  const style = { ...ownStyle, thread }
  const update = useAppStore((s) => s.updateRouteStyle)
  const applyStylePreset = useAppStore((s) => s.applyStylePreset)
  const isSchematic = style.shape === 'schematic'

  return (
    <Section title={t('styleTab.lineLook')}>
      <div className="line-looks" role="group" aria-label={t('styleTab.lineLook')}>
        {LOOKS.map((look) => {
          const on = look.on(style)
          return (
            <button
              key={look.id}
              type="button"
              className={['line-look', on && 'active', look.dark && 'is-dark'].filter(Boolean).join(' ')}
              aria-pressed={on}
              onClick={() => (look.id === 'flat' || look.id === 'neon' ? applyStylePreset(look.id) : update(look.toggle(style)))}
            >
              <svg className="line-look-drawing" viewBox="0 0 56 26" aria-hidden="true">
                <look.Drawing color={style.color} />
              </svg>
              <span className="line-look-label">{t(look.label)}</span>
            </button>
          )
        })}
      </div>
      <SliderField label={t('styleTab.width')} unit="px" min={1} max={20} step={0.5} value={style.coreWidth} defaultValue={DEFAULT_ROUTE_STYLE.coreWidth} onChange={(coreWidth) => update({ coreWidth })} />
      {isSchematic && (
        <>
          <SliderField label={t('styleTab.simplify')} unit="%" value={style.schematicSimplify} defaultValue={DEFAULT_ROUTE_STYLE.schematicSimplify} onChange={(v) => update({ schematicSimplify: v })} />
          <p className="hint">{t('styleTab.schematicHint')}</p>
        </>
      )}
    </Section>
  )
}

export function EffectsSections() {
  const { t } = useTranslation()
  const style = useAppStore((s) => s.routeStyle)
  const update = useAppStore((s) => s.updateRouteStyle)
  const casing = style.casing
  const setCasing = (patch: Partial<RouteCasing>) => update({ casing: { ...DEFAULT_CASING, ...casing, ...patch } })

  return (
    <>
      <Section title={t('styleTab.handDrawn')}>
        <CheckboxField label={t('styleTab.penShake')} checked={!!style.pen} onChange={(on) => update({ pen: on ? 1 : undefined })} />
        {style.pen ? <SliderField label={t('styleTab.shake')} min={0.5} max={2} step={0.1} value={style.pen} defaultValue={1} onChange={(pen) => update({ pen })} /> : null}
        <CheckboxField label={t('styleTab.echo')} checked={!!style.echo} onChange={(on) => update({ echo: on ? DEFAULT_ECHO : undefined })} />
      </Section>

      <Section title={t('styleTab.casingSection')}>
        <CheckboxField label={t('styleTab.casing')} checked={!!casing} onChange={(on) => update({ casing: on ? DEFAULT_CASING : undefined })} />
        {casing && (
          <>
            <SliderField label={t('styleTab.casingWidth')} unit="px" min={1} max={20} step={0.5} value={casing.width} defaultValue={DEFAULT_CASING.width} onChange={(width) => setCasing({ width })} />
            <ColorField label={t('styleTab.casingColor')} value={casing.color} onChange={(color) => setCasing({ color })} />
            <SliderField label={t('styleTab.shadowX')} unit="px" min={-15} max={15} value={casing.dx} defaultValue={DEFAULT_CASING.dx} onChange={(dx) => setCasing({ dx })} />
            <SliderField label={t('styleTab.shadowY')} unit="px" min={-15} max={15} value={casing.dy} defaultValue={DEFAULT_CASING.dy} onChange={(dy) => setCasing({ dy })} />
          </>
        )}
      </Section>

      <Section title={t('styleTab.glowSection')}>
        <CheckboxField label={t('styleTab.glow')} checked={style.glowEnabled} onChange={(glowEnabled) => update({ glowEnabled })} />
        {style.glowEnabled && (
          <>
            <SliderField
              label={t('styleTab.glowWidth')}
              unit="px"
              min={4}
              max={40}
              value={style.glowWidth}
              defaultValue={DEFAULT_ROUTE_STYLE.glowWidth}
              onChange={(glowWidth) => update({ glowWidth })}
            />
            <SliderField
              label={t('styleTab.blur')}
              unit="px"
              min={0}
              max={60}
              value={style.glowBlur}
              defaultValue={DEFAULT_ROUTE_STYLE.glowBlur}
              onChange={(glowBlur) => update({ glowBlur })}
            />
            <SliderField
              label={t('styleTab.opacity')}
              unit="%"
              min={5}
              value={Math.round(style.glowOpacity * 100)}
              defaultValue={Math.round(DEFAULT_ROUTE_STYLE.glowOpacity * 100)}
              onChange={(v) => update({ glowOpacity: v / 100 })}
            />
            <CheckboxField label={t('styleTab.glowSameColor')} checked={style.glowColor == null} onChange={(same) => update({ glowColor: same ? null : style.color })} />
            {style.glowColor != null && <ColorField label={t('styleTab.glowColor')} value={style.glowColor} onChange={(glowColor) => update({ glowColor })} />}
          </>
        )}
      </Section>
    </>
  )
}
