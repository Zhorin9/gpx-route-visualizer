import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import FontField from '../fields/FontField'
import Button from '../ui/Button'
import { IconChevron, IconPalette, IconReset } from '../icons'
import JournalSuggestions from './JournalSuggestions'
import { useAppStore } from '../../store/useAppStore'
import { appliedTemplate, hasOwnFonts } from '../../store/slices/templatesSlice'
import { projectTextFont, textLevel, textSuggestions } from '../../utils/fontPairs'
import { ensureFontLoaded, fontWeight } from '../../utils/fonts'
import { templateName } from '../../utils/templates'
import './StyleFonts.css'

const SAMPLE_MAX = 28

function firstLine(text: string | undefined): string {
  const line = (text ?? '').split('\n').find((l) => l.trim())?.trim() ?? ''
  return line.length > SAMPLE_MAX ? `${line.slice(0, SAMPLE_MAX - 1).trimEnd()}…` : line
}

// Open or folded while the app is open; folded at first, so the legend comes first.
let openWhileHere = false

// The style in use and the look it gives each text role: the heading and body-text fonts, shown in the
// person's own words, with text fonts that go with the heading. A font changed here is the person's own
// over the style, said so plainly, with the way back.
export default function StyleFonts() {
  const { t } = useTranslation()
  const template = useAppStore(appliedTemplate)
  const ownFonts = useAppStore(hasOwnFonts)
  const heading = useAppStore((s) => s.titleStyle.fontFamily)
  const text = useAppStore((s) => projectTextFont(s))
  const uppercase = useAppStore((s) => s.titleStyle.uppercase)
  const titleText = useAppStore((s) => firstLine(s.texts.find((n) => n.role === 'title')?.text))
  const bodyText = useAppStore((s) => firstLine(s.texts.find((n) => !n.icon && textLevel(n) === 'text')?.text))
  const setProjectFonts = useAppStore((s) => s.setProjectFonts)
  const restoreStyleFonts = useAppStore((s) => s.restoreStyleFonts)
  const applyStyleEverywhere = useAppStore((s) => s.applyStyleEverywhere)
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const setSubTab = useAppStore((s) => s.setSubTab)
  const [open, setOpen] = useState(openWhileHere)
  const toggle = () => {
    openWhileHere = !open
    setOpen(!open)
  }
  const suggestions = textSuggestions(heading, text)
  const suggestionKey = suggestions.join('|')

  useEffect(() => {
    for (const family of suggestionKey.split('|')) if (family) void ensureFontLoaded(family)
  }, [suggestionKey])

  const headingSample = titleText || t('styleFonts.sampleHeading')
  const openTemplates = () => {
    setActiveTab('style')
    setSubTab('style', 'presets')
  }

  const face = (family: string) => ({ fontFamily: `"${family}", var(--font-ui)`, fontWeight: fontWeight(family) })

  return (
    <section className={open ? 'style-in-use style-fonts is-open' : 'style-in-use style-fonts'} aria-label={t('styleFonts.label')}>
      {/* Folded, the style in one line: its name and the two fonts, each set in itself. */}
      <button type="button" className="style-fonts-summary" aria-expanded={open} aria-controls="style-fonts-body" onClick={toggle}>
        <span className="style-fonts-tag">{t('styleFonts.tag')}</span>
        <strong className="style-fonts-current">{template ? templateName(template) : t('elementsTab.noStyle')}</strong>
        <span className="style-fonts-pair">
          <span style={face(heading)}>{heading}</span>
          <span aria-hidden="true"> · </span>
          <span style={face(text)}>{text}</span>
        </span>
        {ownFonts && <span className="style-fonts-own">{t('styleFonts.own')}</span>}
        <IconChevron className={open ? 'chevron' : 'chevron collapsed'} />
      </button>
      {open && (
        <div className="style-fonts-body" id="style-fonts-body">
          <div className="style-in-use-head">
            <span className="style-in-use-text">
              {template ? <span>{t('styleFonts.fromStyle')}</span> : <span className="hint">{t('elementsTab.noStyleHint')}</span>}
            </span>
            <Button size="sm" variant="ghost" icon={<IconPalette />} onClick={openTemplates}>
              {template ? t('elementsTab.changeStyle') : t('elementsTab.chooseStyle')}
            </Button>
          </div>
          {template?.id === 'dziennik' && <JournalSuggestions />}

          <FontField label={t('styleFonts.heading')} value={heading} preview={uppercase ? headingSample.toLocaleUpperCase() : headingSample} onChange={(family) => setProjectFonts({ heading: family })} />
          <FontField label={t('styleFonts.text')} value={text} preview={bodyText || t('styleFonts.sampleText')} onChange={(family) => setProjectFonts({ text: family })} />
          {suggestions.length > 0 && (
            <div className="style-fonts-suggest" role="group" aria-label={t('styleFonts.suggestions')}>
              <span className="style-fonts-suggest-label">{t('styleFonts.alsoFits')}</span>
              {suggestions.map((family) => (
                <button key={family} type="button" className="style-fonts-chip" style={{ fontFamily: `"${family}", var(--font-ui)`, fontWeight: fontWeight(family) }} title={t('styleFonts.useForText', { family })} onClick={() => setProjectFonts({ text: family })}>
                  {family}
                </button>
              ))}
            </div>
          )}

          {template && (
            <div className="style-in-use-actions">
              <Button size="sm" onClick={applyStyleEverywhere}>
                {t('elementsTab.applyStyleEverywhere')}
              </Button>
              {ownFonts && (
                <Button size="sm" variant="ghost" icon={<IconReset />} onClick={restoreStyleFonts}>
                  {t('styleFonts.restore')}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
