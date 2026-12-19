import SpreadPhotosButton from '../place/SpreadPhotosButton'
import { useTranslation } from 'react-i18next'
import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import TextField from '../fields/TextField'
import Button from '../ui/Button'
import Section from '../ui/Section'
import { IconImage, IconMapPin, IconPlus, IconStar, IconType } from '../icons'
import TextEditor, { TextSpecimen } from './TextEditor'
import PlaceEditor from './PlaceEditor'
import { FocusBar, FocusHead } from './Focus'
import ElementRow from './ElementRow'
import IconSvg from '../place/IconSvg'
import { iconById } from '../place/icons'
import { canvasElement, canvasElements, type CanvasElementDefinition, type KeyFamily } from '../../core/canvas/registry'
import { useHasRoute } from '../../store/selectors'
import useLayerOrder from '../../hooks/useLayerOrder'
import useInlineEditing from '../../hooks/useInlineEditing'
import { ROUTE_LAYER, elementLayer, placedAt, slotLayer, textLayer, type LayerKey } from '../../core/canvas/layers'
import { useAppStore } from '../../store/useAppStore'
import StyleFonts from './StyleFonts'
import { FIELD_LABELS, wrapperFieldsOf } from '../../utils/wrappers'
import { fontWeight } from '../../utils/fonts'
import { textLevel } from '../../utils/fontPairs'
import type { Selection, TextNode } from '../../types'
import type { TKey } from '../../i18n'

// The layer's place in the stack as the legend numbers it: 01 at the bottom.
const layerNo = (keys: LayerKey[], key: LayerKey) => String(keys.indexOf(key) + 1).padStart(2, '0')

// A text's key in the legend: the letter T set in the text's own font.
function TextKey({ node }: { node: TextNode }) {
  if (node.icon) return <IconSvg icon={node.icon} />
  return (
    <span className="legend-letter" style={{ fontFamily: `"${node.fontFamily}", var(--font-ui)`, fontWeight: fontWeight(node.fontFamily, node.bold), fontStyle: node.italic ? 'italic' : undefined }}>
      T
    </span>
  )
}

function textKind(node: TextNode): TKey {
  if (node.icon) return 'elementsTab.kindIcon'
  if (node.role === 'title') return 'elementsTab.kindTitle'
  return textLevel(node) === 'text' ? 'elementsTab.kindText' : 'elementsTab.kindHeading'
}

function ElementLayerRow({ kind, def, no, onDropLayer }: { kind: string; def: CanvasElementDefinition; no: string; onDropLayer: (dragged: string) => void }) {
  const { t } = useTranslation()
  const instances = def.useInstances?.() ?? []
  const active = useAppStore((s) => s.selection?.kind === 'element' && s.selection.element === kind)
  const select = useAppStore((s) => s.select)
  const name = instances.length > 1 ? `${t(def.label)} ${instances.indexOf(kind) + 1}` : t(def.label)
  const meta = def.useMeta?.(kind)
  return (
    <ElementRow
      icon={def.icon}
      family={def.family}
      // A note of the instance's own ("3 kreski") stays in sight; the kind is what the key already says.
      label={meta ? `${name} · ${meta}` : name}
      meta={t(def.meta)}
      extra={def.RowAction && <def.RowAction instance={kind} />}
      active={active}
      onClick={() => select(active ? null : { kind: 'element', element: kind })}
      layer={elementLayer(kind)}
      onDropLayer={onDropLayer}
      legend={no}
    />
  )
}

function TextLayerRow({ id, no, onDropLayer }: { id: number; no: string; onDropLayer: (dragged: string) => void }) {
  const { t } = useTranslation()
  const text = useAppStore((s) => s.texts.find((n) => n.id === id))
  const active = useAppStore((s) => s.selection?.kind === 'text' && s.selection.id === id)
  const select = useAppStore((s) => s.select)
  if (!text) return null
  return (
    <ElementRow
      icon={<TextKey node={text} />}
      family="text"
      label={text.icon ? t(iconById(text.icon)?.label ?? 'elementsTab.icon') : text.text || t('elementsTab.emptyText')}
      meta={t(textKind(text))}
      active={active}
      onClick={() => select(active ? null : { kind: 'text', id })}
      layer={textLayer(id)}
      onDropLayer={onDropLayer}
      legend={no}
    />
  )
}

function SlotLayerRow({ slide, index, no, onDropLayer }: { slide: number; index: number; no: string; onDropLayer: (dragged: string) => void }) {
  const { t } = useTranslation()
  const active = useAppStore((s) => s.selection?.kind === 'slot' && s.selection.slide === slide && s.selection.index === index)
  const select = useAppStore((s) => s.select)
  return (
    <ElementRow
      icon={<IconImage />}
      family="photo"
      label={t('layers.framedPhoto')}
      meta={t('layers.framedPhotoMeta')}
      active={active}
      onClick={() => select({ kind: 'slot', slide, index })}
      layer={slotLayer(slide, index)}
      onDropLayer={onDropLayer}
      legend={no}
    />
  )
}

// The route as a map legend draws it: a red line. Its settings live in Trasa.
function RouteLayerRow({ no, onDropLayer }: { no: string; onDropLayer: (dragged: string) => void }) {
  const { t } = useTranslation()
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  return (
    <ElementRow
      icon={<span className="legend-route" />}
      label={t('controlPanel.routeGroup')}
      meta={t('elementsTab.routeMeta')}
      active={false}
      onClick={() => setActiveTab('route')}
      layer={ROUTE_LAYER}
      onDropLayer={onDropLayer}
      legend={no}
    />
  )
}

// The key of the row whose settings are open under it, when they open in the list.
function focusLayer(focus: Focus | null): LayerKey | null {
  if (focus?.kind === 'text') return textLayer(focus.id)
  if (focus?.kind === 'element') return elementLayer(focus.element)
  return null
}

function LayerRows({ keys, open }: { keys: LayerKey[]; open: Focus | null }) {
  const openKey = focusLayer(open)
  return [...keys].reverse().map((key) => (
    <Fragment key={key}>
      <LayerRow keys={keys} layer={key} />
      {open && key === openKey && <InlineEditor focus={open} />}
    </Fragment>
  ))
}

function LayerRow({ keys, layer: key }: { keys: LayerKey[]; layer: LayerKey }) {
  const setLayerOrder = useAppStore((s) => s.setLayerOrder)
  {
    const no = layerNo(keys, key)
    const onDropLayer = (dragged: string) => {
      const next = placedAt(keys, dragged, key)
      if (next !== keys) setLayerOrder(next)
    }
    if (key === ROUTE_LAYER) return <RouteLayerRow key={key} no={no} onDropLayer={onDropLayer} />
    const [kind, ...rest] = key.split(':')
    if (kind === 'text') return <TextLayerRow key={key} id={Number(rest[0])} no={no} onDropLayer={onDropLayer} />
    if (kind === 'slot') return <SlotLayerRow key={key} slide={Number(rest[0])} index={Number(rest[1])} no={no} onDropLayer={onDropLayer} />
    if (kind !== 'element') return null
    const def = canvasElement(rest.join(':'))
    return def ? <ElementLayerRow key={key} kind={rest.join(':')} def={def} no={no} onDropLayer={onDropLayer} /> : null
  }
}

// One key of the add strip: a symbol over its short name.
function AddKey({ icon, family, label, title, pressed, disabled, onClick }: { icon: ReactNode; family: KeyFamily; label: string; title?: string; pressed?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={pressed ? 'add-key is-pressed' : 'add-key'} data-family={family} aria-pressed={pressed} disabled={disabled} title={title ?? label} onClick={onClick}>
      <span className="add-key-icon">{icon}</span>
      <span className="add-key-label">{label}</span>
    </button>
  )
}

function ShowAgainKey({ def, show }: { def: CanvasElementDefinition; show: () => string | void | null }) {
  const { t } = useTranslation()
  const select = useAppStore((s) => s.select)
  return (
    <AddKey
      icon={def.icon}
      family={def.family}
      label={t(def.addLabel ?? def.label)}
      title={t(def.label)}
      onClick={() => {
        const shown = show()
        if (shown !== null) select({ kind: 'element', element: shown ?? def.kind })
      }}
    />
  )
}

// Keys come and go with the project (a route brings the place, the map sticker, the scale bar), so the strip
// sets its columns from how many there are: one row up to eight, then two even rows rather than a lone few.
function AddStrip() {
  const { t } = useTranslation()
  const hasRoute = useHasRoute()
  const adding = useAppStore((s) => s.addingWaypoint)
  const addText = useAppStore((s) => s.addText)
  const setAddingWaypoint = useAppStore((s) => s.setAddingWaypoint)
  // Registered once at start-up, so the same hooks run in the same order on every render (see useLayerOrder).
  const offered = canvasElements()
    // oxlint-disable-next-line react-hooks/rules-of-hooks
    .map((def) => ({ def, show: def.useShowAgain?.() ?? null }))
    .filter((key): key is { def: CanvasElementDefinition; show: () => string | void | null } => key.show !== null)
  const count = 3 + offered.length
  const columns = count <= 8 ? count : Math.ceil(count / 2)
  return (
    <div className="add-strip" role="group" aria-label={t('elementsTab.add')} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      <AddKey icon={<IconType />} family="text" label={t('elementsTab.text')} onClick={() => addText()} />
      <AddKey icon={<IconStar />} family="text" label={t('elementsTab.icon')} onClick={() => addText('icon')} />
      <AddKey
        icon={<IconMapPin />}
        family="route"
        label={adding ? t('common.cancel') : t('elementsTab.addPlace')}
        title={hasRoute ? t('elementsTab.place') : t('elementsTab.placeNeedsRoute')}
        pressed={adding}
        disabled={!hasRoute}
        onClick={() => setAddingWaypoint(!adding)}
      />
      {offered.map(({ def, show }) => (
        <ShowAgainKey key={def.kind} def={def} show={show} />
      ))}
    </div>
  )
}

function WrapperFields() {
  const { t } = useTranslation()
  const wrapper = useAppStore((s) => s.wrapper)
  const updateWrapper = useAppStore((s) => s.updateWrapper)
  const fields = wrapperFieldsOf(wrapper.id)
  if (!fields.length) return null
  return (
    <Section title={t('elementsTab.wrapper')}>
      {fields.map((field) => (
        <TextField key={field} label={t(FIELD_LABELS[field])} value={wrapper.fields[field]} multiline={field === 'note'} onChange={(value) => updateWrapper({ fields: { [field]: value } })} />
      ))}
    </Section>
  )
}

// An element with a tool in hand (the marker) takes the whole tab while it is used.
function useTakeover(): CanvasElementDefinition | undefined {
  // Registered once at start-up, so the same hooks run in the same order on every render (see useLayerOrder).
  // oxlint-disable-next-line react-hooks/rules-of-hooks
  return canvasElements().filter((def) => def.useTakesPanel?.()).at(0)
}

type Focus = Extract<Selection, { kind: 'text' | 'waypoint' | 'element' }>

// What is picked and has its settings here: the tab then shows that one thing, not the legend. An element counts
// only while it is on the card: removing one (the bin, Del) leaves it picked, and the legend should come back.
function useFocus(): Focus | null {
  const keys = useLayerOrder()
  const sel = useAppStore((s) => s.selection)
  const textThere = useAppStore((s) => sel?.kind === 'text' && s.texts.some((n) => n.id === sel.id))
  const placeThere = useAppStore((s) => sel?.kind === 'waypoint' && s.waypoints.some((w) => w.id === sel.id))
  if (sel?.kind === 'text') return textThere ? sel : null
  if (sel?.kind === 'waypoint') return placeThere ? sel : null
  if (sel?.kind === 'element') return keys.includes(elementLayer(sel.element)) ? sel : null
  return null
}

export default function ElementsTab() {
  const takeover = useTakeover()
  const focus = useFocus()
  const inline = useInlineEditing()
  if (takeover) return <takeover.Editor />
  if (inline) return <Legend open={focus} />
  return focus ? <ElementFocus focus={focus} /> : <Legend open={null} />
}

// The picked thing's settings folded out under its row: the list stays, so the next one is a click away, not a
// click back and another in. A thing picked on the card brings its row into sight when it is off the panel.
function InlineEditor({ focus }: { focus: Focus }) {
  const ref = useRef<HTMLDivElement>(null)
  const key = focus.kind === 'element' ? focus.element : `${focus.kind}${focus.id}`
  useEffect(() => {
    ref.current?.previousElementSibling?.scrollIntoView({ block: 'nearest' })
  }, [key])
  return (
    <div ref={ref} className="legend-inline" key={key} role="region">
      {focus.kind === 'text' && <TextFocus id={focus.id} inline />}
      {focus.kind === 'waypoint' && <PlaceFocus id={focus.id} inline />}
      {focus.kind === 'element' && <RegisteredFocus kind={focus.element} inline />}
    </div>
  )
}

function Legend({ open }: { open: Focus | null }) {
  const { t } = useTranslation()
  const hasRoute = useHasRoute()
  const keys = useLayerOrder()
  const waypoints = useAppStore((s) => s.waypoints)
  const adding = useAppStore((s) => s.addingWaypoint)
  const select = useAppStore((s) => s.select)
  const addRouteCaptions = useAppStore((s) => s.addRouteCaptions)
  const rows = keys.length + waypoints.length

  return (
    <>
      <StyleFonts />
      <AddStrip />
      {adding && <p className="hint">{t('elementsTab.addingHint')}</p>}
      {hasRoute && (
        <div className="button-row legend-extras">
          <Button size="sm" variant="ghost" icon={<IconPlus />} onClick={addRouteCaptions}>
            {t('elementsTab.routeCaptions')}
          </Button>
          <SpreadPhotosButton />
        </div>
      )}

      <section className="legend" aria-labelledby="legend-title">
        <header className="legend-head">
          <h2 id="legend-title">{t('elementsTab.legend')}</h2>
          {keys.length > 1 && <span className="legend-order">{t('elementsTab.legendTop')}</span>}
        </header>
        {rows > 0 ? (
          <div className="legend-list" role="listbox" aria-labelledby="legend-title">
            <LayerRows keys={keys} open={open} />
            {waypoints.map((w) => {
              const isOpen = open?.kind === 'waypoint' && open.id === w.id
              return (
                <Fragment key={`w${w.id}`}>
                  <ElementRow
                    icon={<IconMapPin />}
                    family="route"
                    label={w.text || t('elementsTab.emptyPlace')}
                    meta={t('elementsTab.placeMeta')}
                    active={isOpen}
                    // An open row folds away on a second click.
                    onClick={() => select(isOpen ? null : { kind: 'waypoint', id: w.id })}
                    legend={t('elementsTab.onMap')}
                  />
                  {isOpen && <InlineEditor focus={open} />}
                </Fragment>
              )
            })}
          </div>
        ) : (
          <p className="hint">{t('elementsTab.emptyHint')}</p>
        )}
        {keys.length > 1 && <p className="hint legend-hint">{t('layers.listHint')}</p>}
      </section>

      <WrapperFields />
    </>
  )
}

function ElementFocus({ focus }: { focus: Focus }) {
  // Keyed by what is picked, so each one opens at the top of its settings.
  const key = focus.kind === 'element' ? focus.element : `${focus.kind}${focus.id}`
  return (
    <div className="element-focus" key={key}>
      {focus.kind === 'text' && <TextFocus id={focus.id} />}
      {focus.kind === 'waypoint' && <PlaceFocus id={focus.id} />}
      {focus.kind === 'element' && <RegisteredFocus kind={focus.element} />}
    </div>
  )
}

function TextFocus({ id, inline = false }: { id: number; inline?: boolean }) {
  const { t } = useTranslation()
  const node = useAppStore((s) => s.texts.find((n) => n.id === id))
  const keys = useLayerOrder()
  const deleteText = useAppStore((s) => s.deleteText)
  const duplicateText = useAppStore((s) => s.duplicateText)
  if (!node) return null
  const kind = `${t(textKind(node))} ${layerNo(keys, textLayer(id))}`
  const meta = node.icon ? `${kind} · ${node.fontSize} px` : `${kind} · ${node.fontFamily} · ${node.fontSize} px`
  return (
    <>
      <FocusBar inline={inline} backLabel={t('elementsTab.legend')} backTitle={t('elementsTab.backToLegend')} onDuplicate={() => duplicateText(id)} onDelete={() => deleteText(id)} deleteLabel={node.icon ? t('iconEditor.delete') : t('textEditor.delete')} />
      <FocusHead meta={meta}>
        <TextSpecimen node={node} />
      </FocusHead>
      <TextEditor id={id} />
    </>
  )
}

function PlaceFocus({ id, inline = false }: { id: number; inline?: boolean }) {
  const { t } = useTranslation()
  const name = useAppStore((s) => s.waypoints.find((w) => w.id === id)?.text)
  const deleteWaypoint = useAppStore((s) => s.deleteWaypoint)
  return (
    <>
      <FocusBar inline={inline} backLabel={t('elementsTab.legend')} backTitle={t('elementsTab.backToLegend')} onDelete={() => deleteWaypoint(id)} deleteLabel={t('placeEditor.delete')} />
      {/* Under its row the name is already in sight. */}
      {!inline && (
        <FocusHead meta={t('elementsTab.kindPlace')}>
          <p className="focus-name">{name || t('elementsTab.emptyPlace')}</p>
        </FocusHead>
      )}
      <PlaceEditor id={id} />
    </>
  )
}

function RegisteredFocus({ kind, inline = false }: { kind: string; inline?: boolean }) {
  const { t } = useTranslation()
  const keys = useLayerOrder()
  const def = canvasElement(kind)
  if (!def) return null
  const key = elementLayer(kind)
  const no = keys.includes(key) ? ` ${layerNo(keys, key)}` : ''
  return (
    <>
      <FocusBar inline={inline} backLabel={t('elementsTab.legend')} backTitle={t('elementsTab.backToLegend')} onDelete={def.remove && (() => def.remove?.(kind))} deleteLabel={t('elementsTab.deleteElement')} />
      {!inline && (
        <FocusHead meta={`${t('elementsTab.kindElement')}${no}`}>
          <p className="focus-name">{t(def.label)}</p>
        </FocusHead>
      )}
      <def.Editor />
    </>
  )
}
