import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../store/useAppStore'
import { FORMATS } from '../../core/formats/registry'
import { ensureFontLoaded, fontWeight } from '../../utils/fonts'
import { templateName, templateTextFont } from '../../utils/templates'
import type { StyleTemplate } from '../../types'

const ROUTE_PATH = 'M12 86C20 60 34 70 40 50S62 42 68 26S86 18 90 12'

function thumbBackground({ gradient, textColor }: StyleTemplate) {
  const base = `linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})`
  const ink = (share: number) => `color-mix(in srgb, ${textColor} ${share}%, transparent)`
  if (gradient.pattern === 'grid') return `linear-gradient(${ink(10)} 1px, transparent 1px) 0 0/14px 14px, linear-gradient(90deg, ${ink(10)} 1px, transparent 1px) 0 0/14px 14px, ${base}`
  if (gradient.pattern === 'contours') return `repeating-radial-gradient(circle at 30% 70%, transparent 0 11px, ${ink(14)} 11px 12px), ${base}`
  return base
}

// The template's background, its heading and body-text fonts in its colours and its route, in the open format.
// `ratio`: a fixed shape for a dense grid, where tall story cards would make the list run long.
export default function TemplateThumb({ template, ratio }: { template: StyleTemplate; ratio?: string }) {
  const { t } = useTranslation()
  const { w, h } = useAppStore((s) => FORMATS[s.aspectKey])
  const { route, textColor } = template
  const casing = route.casing
  const title = template.fonts.title
  const text = templateTextFont(template)

  useEffect(() => {
    void ensureFontLoaded(title)
    void ensureFontLoaded(text)
  }, [title, text])

  return (
    <span className="template-thumb" style={{ background: thumbBackground(template), aspectRatio: ratio ?? `${w} / ${h}` }}>
      <span className="template-thumb-type">
        <span className="template-thumb-name" style={{ color: template.titleColor ?? textColor, fontFamily: `'${title}', serif`, fontWeight: fontWeight(title) }}>
          {templateName(template).split(' ')[0]}
        </span>
        <span className="template-thumb-text" style={{ color: textColor, fontFamily: `'${text}', serif`, fontWeight: fontWeight(text) }}>
          {t('styleFonts.sampleText')}
        </span>
      </span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {casing?.dx ? <path d={ROUTE_PATH} stroke={casing.color} strokeWidth={7} transform="translate(1.5 1.5)" vectorEffect="non-scaling-stroke" /> : null}
        {casing && <path d={ROUTE_PATH} stroke={casing.color} strokeWidth={7} vectorEffect="non-scaling-stroke" />}
        <path d={ROUTE_PATH} stroke={route.color ?? textColor} strokeWidth={4} strokeDasharray={route.dotted ? '0.1 6' : route.dashed ? '5 4' : undefined} vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  )
}
