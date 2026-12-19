import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import FontField from '../fields/FontField'
import Section from '../ui/Section'
import { useAppStore } from '../../store/useAppStore'
import { FONT_PAIRS, projectTextFont } from '../../utils/fontPairs'
import { ensureFontLoaded, fontGroup, fontWeight } from '../../utils/fonts'
import './ProjectFonts.css'

const face = (family: string) => ({ fontFamily: `"${family}", var(--font-ui)`, fontWeight: fontWeight(family) })
// Script and handwriting sit small on their x-height, so their sample is set larger to read at the same size.
const handLettered = (family: string) => fontGroup(family) === 'script' || fontGroup(family) === 'handwritten'

// Two fonts for the whole project: headings (the title and texts set as one) and body texts.
export default function ProjectFonts() {
  const { t } = useTranslation()
  const heading = useAppStore((s) => s.titleStyle.fontFamily)
  const text = useAppStore((s) => projectTextFont(s))
  const setProjectFonts = useAppStore((s) => s.setProjectFonts)

  useEffect(() => {
    for (const pair of FONT_PAIRS) {
      void ensureFontLoaded(pair.heading)
      void ensureFontLoaded(pair.text)
    }
  }, [])

  return (
    <Section title={t('projectFonts.title')}>
      <div className="font-pairs" role="group" aria-label={t('projectFonts.pairs')}>
        {FONT_PAIRS.map((pair) => {
          const active = pair.heading === heading && pair.text === text
          return (
            <button
              key={`${pair.heading}+${pair.text}`}
              type="button"
              className={active ? 'font-pair is-active' : 'font-pair'}
              aria-pressed={active}
              title={pair.after ? t('projectFonts.after', { fonts: pair.after }) : `${pair.heading} + ${pair.text}`}
              onClick={() => setProjectFonts({ heading: pair.heading, text: pair.text })}
            >
              <span className="font-pair-heading" style={face(pair.heading)}>
                {t('projectFonts.sampleHeading')}
              </span>
              <span className={handLettered(pair.text) ? 'font-pair-text is-hand' : 'font-pair-text'} style={face(pair.text)}>
                {t('projectFonts.sampleText')}
              </span>
              <span className="font-pair-names">
                {pair.heading} + {pair.text}
              </span>
            </button>
          )
        })}
      </div>
      <FontField label={t('projectFonts.heading')} value={heading} onChange={(family) => setProjectFonts({ heading: family })} />
      <FontField label={t('projectFonts.text')} value={text} onChange={(family) => setProjectFonts({ text: family })} />
    </Section>
  )
}
