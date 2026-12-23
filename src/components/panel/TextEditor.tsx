import { useEffect, type CSSProperties } from 'react'
import { PAGE_LOOKS } from './pageLooks'
import { useTranslation } from 'react-i18next'
import SliderField from '../fields/SliderField'
import FontField from '../fields/FontField'
import RotationField from '../fields/RotationField'
import ColorField from '../fields/ColorField'
import CheckboxField from '../fields/CheckboxField'
import ShadowField from '../fields/ShadowField'
import WarpField from '../fields/WarpField'
import PhotoFillField from '../fields/PhotoFillField'
import BadgeField from '../fields/BadgeField'
import IconEditor from './IconEditor'
import TextField from '../fields/TextField'
import Button from '../ui/Button'
import Segmented from '../ui/Segmented'
import { IconAlignCenter, IconAlignLeft, IconAlignRight } from '../icons'
import Section from '../ui/Section'
import { useAppStore } from '../../store/useAppStore'
import { fontForLevel, textLevel, type TextLevel } from '../../utils/fontPairs'
import { ensureFontLoaded, fontWeight, hasBold } from '../../utils/fonts'
import IconSvg from '../place/IconSvg'
import { Contours } from './Focus'
import type { TextAlign, TextNode } from '../../types'

const PAGES = [
  { id: 'text', label: 'textEditor.pageText' },
  { id: 'look', label: 'textEditor.pageLook' },
  { id: 'layout', label: 'textEditor.pageLayout' },
] as const

export default function TextEditor({ id }: { id: number }) {
  const { t } = useTranslation()
  const selected = useAppStore((s) => s.texts.find((x) => x.id === id))
  const updateText = useAppStore((s) => s.updateText)

  const page = useAppStore((s) => (PAGES.some((p) => p.id === s.subTabs.texts) ? s.subTabs.texts : 'text'))
  const setSubTab = useAppStore((s) => s.setSubTab)

  if (!selected) return null
  if (selected.icon) return <IconEditor node={selected} />
  const update = (patch: Partial<TextNode>) => updateText(selected.id, patch)

  return (
    <>
      {/* The page last open stays open for the next text: styling several in a row is one page, many texts. */}
      <div className="subtabs focus-pages" role="tablist" aria-label={t('textEditor.pages')}>
        <div className="subtabs-row" role="presentation">
          {PAGES.map((p) => (
            <button key={p.id} type="button" role="tab" id={`text-page-${p.id}`} aria-selected={p.id === page} aria-controls="text-page" className={p.id === page ? 'subtab active' : 'subtab'} data-family={PAGE_LOOKS[p.label].family} onClick={() => setSubTab('texts', p.id)}>
              <span className="subtab-icon">{PAGE_LOOKS[p.label].icon}</span>
              {t(p.label)}
            </button>
          ))}
        </div>
      </div>
      <div className="focus-page" role="tabpanel" id="text-page" aria-labelledby={`text-page-${page}`}>
        {page === 'text' && <TextPage node={selected} update={update} />}
        {page === 'look' && <LookPage node={selected} update={update} />}
        {page === 'layout' && <LayoutPage node={selected} update={update} />}
      </div>
    </>
  )
}

type PageProps = { node: TextNode; update: (patch: Partial<TextNode>) => void }

function TextPage({ node: selected, update }: PageProps) {
  const { t } = useTranslation()
  const addArrowFromText = useAppStore((s) => s.addArrowFromText)
  const titleStyle = useAppStore((s) => s.titleStyle)
  const statsFont = useAppStore((s) => s.statsStyle.fontFamily)
  const canBold = hasBold(selected.fontFamily)
  return (
    <>
      <Section>
        <TextField label={t('textEditor.text')} multiline value={selected.text} onChange={(text) => update({ text })} />
        {selected.role !== 'title' && (
          <Segmented
            label={t('textEditor.level')}
            value={textLevel(selected)}
            options={[
              { value: 'heading', label: t('textEditor.levelHeading') },
              { value: 'text', label: t('textEditor.levelText') },
            ]}
            onChange={(level: TextLevel) =>
              // The level brings the project's font for it; the person can still pick another one below.
              update(
                level === 'text'
                  ? { level: 'text', fontFamily: fontForLevel({ titleStyle, statsStyle: { fontFamily: statsFont } }, 'text'), italic: false }
                  : { level: undefined, fontFamily: titleStyle.fontFamily, italic: titleStyle.italic },
              )
            }
          />
        )}
        <FontField value={selected.fontFamily} sample={selected.text} onChange={(fontFamily) => update({ fontFamily })} />
        {/* One strip for how the letters look and how the lines sit: the controls people reach for together. */}
        <div className="text-format">
          <div className="segmented" role="group" aria-label={t('textEditor.style')}>
            <button
              type="button"
              className={selected.bold && canBold ? 'segment active' : 'segment'}
              aria-pressed={selected.bold && canBold}
              aria-label={t('textEditor.bold')}
              title={canBold ? t('textEditor.bold') : t('textEditor.boldUnavailable')}
              disabled={!canBold}
              onClick={() => update({ bold: !selected.bold })}
            >
              <strong>B</strong>
            </button>
            <button type="button" className={selected.italic ? 'segment active' : 'segment'} aria-pressed={selected.italic} aria-label={t('textEditor.italic')} title={t('textEditor.italic')} onClick={() => update({ italic: !selected.italic })}>
              <em>I</em>
            </button>
          </div>
          <Segmented
            label={t('textEditor.align')}
            iconOnly
            value={selected.align ?? 'left'}
            options={[
              { value: 'left', label: t('textEditor.alignLeft'), icon: <IconAlignLeft /> },
              { value: 'center', label: t('textEditor.alignCenter'), icon: <IconAlignCenter /> },
              { value: 'right', label: t('textEditor.alignRight'), icon: <IconAlignRight /> },
            ]}
            onChange={(align: TextAlign) => update({ align })}
          />
        </div>
        <SliderField
          label={t('textEditor.size')}
          unit="px"
          min={12}
          max={400}
          value={selected.fontSize}
          defaultValue={48}
          onChange={(fontSize) => update({ fontSize })}
        />
        <PhotoFillField node={selected} update={update} />
      </Section>
      <div className="focus-aside">
          <Button size="sm" variant="ghost" onClick={() => addArrowFromText(selected.id)}>
            {t('textEditor.arrowFromText')}
          </Button>
      </div>
    </>
  )
}

function LayoutPage({ node: selected, update }: PageProps) {
  const { t } = useTranslation()
  return (
    <>
      <Section>
        <RotationField value={selected.rotation} onChange={(rotation) => update({ rotation })} />
        <SliderField
          label={t('textEditor.opacity')}
          unit="%"
          min={10}
          max={100}
          value={Math.round(selected.opacity * 100)}
          defaultValue={100}
          onChange={(v) => update({ opacity: v / 100 })}
        />
      </Section>

      <Section title={t('textEditor.typingTitle')}>
        <CheckboxField label={t('textEditor.typing')} checked={!!selected.typing} onChange={(on) => update({ typing: on ? { cps: 12 } : undefined })} />
        {selected.typing && (
          <>
            <SliderField
              label={t('textEditor.speed')}
              unit={t('textEditor.speedUnit')}
              min={2}
              max={40}
              value={selected.typing.cps}
              defaultValue={12}
              onChange={(cps) => update({ typing: { cps } })}
            />
            <p className="hint">{t('textEditor.typingHint')}</p>
          </>
        )}
      </Section>
    </>
  )
}

function LookPage({ node: selected, update }: PageProps) {
  const { t } = useTranslation()
  return (
    <>
      <Section>
        <SliderField
          label={t('textEditor.letterSpacing')}
          unit="px"
          min={-2}
          max={30}
          value={selected.letterSpacing}
          defaultValue={0}
          onChange={(letterSpacing) => update({ letterSpacing })}
        />
      </Section>

      <Section title={t('textEditor.effects')}>
        <ShadowField soft={selected.shadowEnabled} hard={selected.hardShadow} onChange={({ soft, hard }) => update({ shadowEnabled: soft, hardShadow: hard })} />
        <CheckboxField
          label={t('textEditor.outline')}
          checked={selected.outlineEnabled}
          onChange={(outlineEnabled) => update({ outlineEnabled })}
        />
        {selected.outlineEnabled && (
          <>
            <ColorField
              label={t('textEditor.outlineColor')}
              value={selected.outlineColor}
              onChange={(outlineColor) => update({ outlineColor })}
            />
            <SliderField
              label={t('textEditor.outlineWidth')}
              unit="px"
              min={0.5}
              max={10}
              step={0.5}
              value={selected.outlineWidth}
              defaultValue={2}
              onChange={(outlineWidth) => update({ outlineWidth })}
            />
          </>
        )}
      </Section>

      <Section title={t('textEditor.badge')}>
        <BadgeField value={selected.badge} onChange={(badge) => update({ badge })} />
      </Section>

      <Section title={t('textEditor.shape')}>
        <WarpField value={selected.warp} onChange={(warp) => update({ warp })} />
      </Section>
    </>
  )
}

// The text as it will look, in its own font and colour on a swatch of map paper: a specimen that answers every
// change on the pages below. Sized to the swatch, not to the card; the real size is in the line above it.
export function TextSpecimen({ node }: { node: TextNode }) {
  const { t } = useTranslation()
  const fillThumb = useAppStore((s) => (node.photoFill ? s.photos.find((p) => p.id === node.photoFill?.photoId)?.thumb : undefined))
  useEffect(() => {
    if (!node.icon) void ensureFontLoaded(node.fontFamily)
  }, [node.icon, node.fontFamily])

  const light = isLight(node.color)
  if (node.icon) {
    return (
      <div className={light ? 'specimen is-dark' : 'specimen'} aria-hidden="true">
        <Contours />
        <span className="specimen-icon" style={{ color: node.color }}>
          <IconSvg icon={node.icon} />
        </span>
      </div>
    )
  }

  const scale = Math.min(44, Math.max(18, node.fontSize * 0.55)) / node.fontSize
  const line = node.text.split('\n').find((l) => l.trim()) ?? ''
  const shadows = [
    node.hardShadow && `${node.hardShadow.dx * scale}px ${node.hardShadow.dy * scale}px 0 ${node.hardShadow.color}`,
    !node.hardShadow && node.shadowEnabled && '0 2px 6px rgb(20 32 26 / 0.45)',
  ].filter(Boolean)
  const style: CSSProperties = {
    fontFamily: `"${node.fontFamily}", var(--font-ui)`,
    fontWeight: fontWeight(node.fontFamily, node.bold),
    fontStyle: node.italic ? 'italic' : undefined,
    fontSize: node.fontSize * scale,
    letterSpacing: node.letterSpacing * scale,
    textTransform: node.uppercase ? 'uppercase' : undefined,
    color: node.color,
    opacity: node.opacity,
    textShadow: shadows.length ? shadows.join(', ') : undefined,
    WebkitTextStroke: node.outlineEnabled ? `${Math.max(0.5, node.outlineWidth * scale)}px ${node.outlineColor}` : undefined,
    textAlign: node.align ?? 'left',
  }
  // A text-shadow would paint over the see-through glyphs.
  if (fillThumb && node.photoFill) {
    Object.assign(style, {
      color: 'transparent',
      textShadow: undefined,
      backgroundImage: `url("${fillThumb}")`,
      backgroundSize: 'cover',
      backgroundPosition: `${node.photoFill.x * 100}% ${node.photoFill.y * 100}%`,
      backgroundClip: 'text',
      WebkitBackgroundClip: 'text',
    } satisfies CSSProperties)
  }
  return (
    <div className={light ? 'specimen is-dark' : 'specimen'} aria-hidden="true">
      <Contours />
      <span className={line ? 'specimen-text' : 'specimen-text is-empty'} style={style}>
        {line || t('elementsTab.emptyText')}
      </span>
    </div>
  )
}

// A light text (white, cream) on map paper would vanish: those get the dark shell swatch.
function isLight(color: string): boolean {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1]
  if (!hex) return false
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.72
}
