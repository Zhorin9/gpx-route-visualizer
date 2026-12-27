import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import CheckboxField from '../../../components/fields/CheckboxField'
import Button from '../../../components/ui/Button'
import { IconPlus, IconTrash } from '../../../components/icons'
import { formatDistance } from '../../../core/units'
import { MAX_MOOD_POINTS, MAX_NOTE, MIN_MOOD_POINTS, type Mood, type MoodPoint, type MoodWord } from '../../../core/model/mood'
import useSlideScene from '../../../hooks/useSlideScene'
import type { TKey } from '../../../i18n'
import { useAppStore } from '../../../store/useAppStore'
import type { ProfileSlide } from '../../../types'
import { autoCaption } from '../../scenery/slide'
import { addPoint, autoTitle, isHidden, pointsOf, removePoint, toggleFace, widestGap } from '../model'
import './mood.css'

const WORDS: MoodWord[] = ['title', 'caption']

function ideaFor(p: MoodPoint, i: number): TKey {
  if (p.at < 0.05) return 'mood.ideaStart'
  if (p.mood < 0.4) return 'mood.ideaBad'
  if (p.mood >= 0.9) return 'mood.ideaTop'
  return i % 2 ? 'mood.ideaGood' : 'mood.ideaFine'
}

function FaceIcon({ mood }: { mood: number }) {
  const bend = (mood * 2 - 1) * 4
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d={`M9 9.5v.01M15 9.5v.01M8 ${15 - bend / 3}Q12 ${15 + bend} 16 ${15 - bend / 3}`} />
    </svg>
  )
}

export default function MoodPanel({ slide, index }: { slide: ProfileSlide; index: number }) {
  const { t } = useTranslation()
  const updateMood = useAppStore((s) => s.updateMood)
  const showMoodPoint = useAppStore((s) => s.showMoodPoint)
  const asked = useAppStore((s) => s.moodPoint)
  const scene = useSlideScene()
  const list = useRef<HTMLUListElement>(null)
  const { route, units } = scene

  useEffect(() => {
    if (asked === null) return
    const input = list.current?.querySelector<HTMLInputElement>(`[data-point="${asked}"]`)
    input?.focus()
    input?.scrollIntoView({ block: 'nearest' })
    showMoodPoint(index, null)
  }, [asked, index, showMoodPoint])

  if (!route) return <p className="hint">{t('series.addGpx')}</p>
  const { mood } = slide
  const points = pointsOf(mood, route)
  const change = (step: string, next: (points: MoodPoint[]) => MoodPoint[]) => updateMood(index, step, (m) => ({ ...m, points: next(pointsOf(m, route)) }))
  const edit = (step: string, id: number, patch: Partial<MoodPoint>) => change(`${step}:${id}`, (all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const setWords = (step: string, patch: Partial<Mood>) => updateMood(index, step, (m) => ({ ...m, ...patch }))
  const auto: Record<MoodWord, string> = { title: autoTitle(), caption: autoCaption(scene) }

  function add() {
    const { at, mood: level } = widestGap(points)
    const next = addPoint(points, at, level)
    if (next === points) return
    const id = Math.max(...next.map((p) => p.id))
    change(`add:${id}`, () => next)
    showMoodPoint(index, id)
  }

  return (
    <>
      <ul className="mood-points" aria-label={t('mood.points')} ref={list}>
        {points.map((p, i) => {
          const at = formatDistance(p.at * route.totalKm, units, route.totalKm < 20 ? 1 : 0)
          return (
            <li key={p.id} className="mood-point">
              <button type="button" className="mood-face" aria-pressed={p.face} aria-label={t('mood.face', { at })} title={t('mood.face', { at })} onClick={() => change(`face:${p.id}`, (all) => toggleFace(all, p.id))}>
                <FaceIcon mood={p.mood} />
              </button>
              <span className="mood-at">{at}</span>
              <div className="field">
                <input type="text" data-point={p.id} value={p.note ?? ''} maxLength={MAX_NOTE} placeholder={t(ideaFor(p, i))} aria-label={t('mood.note', { at })} onChange={(e) => edit('note', p.id, { note: e.target.value })} />
              </div>
              <button type="button" className="mood-remove" aria-label={t('mood.remove', { at })} title={t('mood.remove', { at })} disabled={points.length <= MIN_MOOD_POINTS} onClick={() => change(`remove:${p.id}`, (all) => removePoint(all, p.id))}>
                <IconTrash />
              </button>
            </li>
          )
        })}
      </ul>
      <Button block icon={<IconPlus />} disabled={points.length >= MAX_MOOD_POINTS} onClick={add}>
        {t('mood.add')}
      </Button>
      <p className="hint">{points.length >= MAX_MOOD_POINTS ? t('mood.full', { max: MAX_MOOD_POINTS }) : t('mood.hint')}</p>
      {WORDS.map((word) => {
        const shown = !isHidden(mood, word)
        const label = t(`mood.${word}`)
        return (
          <div key={word} className="field">
            <CheckboxField label={label} checked={shown} onChange={(on) => setWords(`hide:${word}`, { hide: WORDS.filter((w) => (w === word ? !on : isHidden(mood, w))) })} />
            {shown && <input type="text" aria-label={label} value={mood?.[word] ?? ''} placeholder={auto[word]} onChange={(e) => setWords(word, { [word]: e.target.value })} />}
          </div>
        )
      })}
    </>
  )
}
