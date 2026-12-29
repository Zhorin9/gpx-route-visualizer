import { useEffect, useId, type CSSProperties } from 'react'
import { useAppStore } from '../../store/useAppStore'
import { FORMATS } from '../../core/formats/registry'
import { ensureFontLoaded, fontWeight } from '../../utils/fonts'
import { templateName } from '../../utils/templates'
import type { StyleTemplate } from '../../types'
import type { CardRoute } from './cardLook'

const LINE = 3.4
const UNDER = 7
// A fainter outline is a glow, which a card this small can't show.
const SOLID = 0.5
// Letters of the widest heading font that fit across a card at full size.
const WORD = 8

function thumbBackground({ gradient, textColor }: StyleTemplate) {
  const base = `linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})`
  const ink = (share: number) => `color-mix(in srgb, ${textColor} ${share}%, transparent)`
  if (gradient.pattern === 'grid') return `linear-gradient(${ink(10)} 1px, transparent 1px) 0 0/14px 14px, linear-gradient(90deg, ${ink(10)} 1px, transparent 1px) 0 0/14px 14px, ${base}`
  if (gradient.pattern === 'contours') return `repeating-radial-gradient(circle at 30% 70%, transparent 0 11px, ${ink(14)} 11px 12px), ${base}`
  return base
}

// The project's own title and route as the template would set them: its background, heading font, colours and line.
// `ratio`: a fixed shape for a grid, where tall story cards would make the list run long.
export default function TemplateThumb({ template, look, ratio }: { template: StyleTemplate; look: { route: CardRoute; title: string }; ratio?: string }) {
  const { w, h } = useAppStore((s) => FORMATS[s.aspectKey])
  const reveal = useId()
  const { route, textColor } = template
  const { path, box } = look.route
  const { casing, glowColor } = route
  const font = template.fonts.title
  const title = look.title || templateName(template)
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length))
  const outline = casing?.color ?? (route.glowEnabled && (route.glowOpacity ?? 0) > SOLID ? glowColor : null)

  useEffect(() => {
    void ensureFontLoaded(font)
  }, [font])

  return (
    <span className="template-thumb" style={{ background: thumbBackground(template), aspectRatio: ratio ?? `${w} / ${h}` }}>
      <span className="template-thumb-title" style={{ color: template.titleColor ?? textColor, fontFamily: `'${font}', serif`, fontWeight: fontWeight(font), textTransform: template.titleUppercase ? 'uppercase' : undefined, '--fit': Math.max(0.5, Math.min(1, WORD / longest)) } as CSSProperties}>
        {title}
      </span>
      <svg viewBox={box} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <mask id={reveal} maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120">
          <path className="template-ride" d={path} pathLength={1} stroke="#fff" strokeWidth={14} strokeDasharray={1} />
        </mask>
        <g mask={`url(#${reveal})`}>
          {casing?.dx ? <path d={path} stroke={casing.color} strokeWidth={UNDER} transform="translate(1.5 1.5)" vectorEffect="non-scaling-stroke" /> : null}
          {outline && <path d={path} stroke={outline} strokeWidth={UNDER} vectorEffect="non-scaling-stroke" />}
          <path d={path} stroke={route.color ?? textColor} strokeWidth={LINE} strokeDasharray={route.dotted ? '0.1 6' : route.dashed ? '5 4' : undefined} vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
    </span>
  )
}
