import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FORMATS } from '../core/formats/registry'
import { chatKind } from '../features/chat-sticker/model'
import { drawingCentre } from '../features/marker/model'
import { recordedDays, selectRouteParts, selectTrack } from '../store/derived'
import { useDayBreaks, useTrackDays } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { layoutDef } from '../utils/layouts'
import { isDaysSlide, seriesRoute, slideKind } from '../utils/series'
import { STORY_TEMPLATES, planStory, type StoryPlan, type StoryTemplateId } from '../utils/storyTemplates'
import type { TKey } from '../i18n'
import type { Slide } from '../types'
import Button from './ui/Button'
import Dialog from './ui/Dialog'

const THUMB_H = 34

// The slide's shape only: photo cells as boxes, the profile as a line, the numbers as bars.
function BeatThumb({ slide, frame, w, h }: { slide: Slide; frame: boolean; w: number; h: number }) {
  const { t } = useTranslation()
  const kind = slideKind(slide)
  const hero = kind === 'summary' && slide.summaryStyle === 'hero'
  const days = isDaysSlide(slide)
  const label: TKey = frame ? 'story.beatFrame' : kind === 'profile' ? 'story.beatProfile' : hero ? 'story.beatHero' : days ? 'story.beatDays' : kind === 'summary' ? 'story.beatSummary' : 'story.beatPhotos'
  const cells = kind === 'photos' ? layoutDef(slide.layoutKey).cells : []
  return (
    <svg className={`story-beat ${frame ? 'frame' : kind}`} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ height: THUMB_H, width: (THUMB_H * w) / h }} role="img" aria-label={t(label)}>
      <title>{t(label)}</title>
      {cells.map((c, i) => (
        <rect
          key={i}
          x={c.x * 100 + 4}
          y={c.y * 100 + 4}
          width={Math.max(c.w * 100 - 8, 4)}
          height={Math.max(c.h * 100 - 8, 4)}
          className={c.kind === 'backdrop' ? 'backdrop' : undefined}
          transform={c.rotation ? `rotate(${c.rotation} ${(c.x + c.w / 2) * 100} ${(c.y + c.h / 2) * 100})` : undefined}
        />
      ))}
      {kind === 'profile' && <path d="M8 78 L28 58 L42 66 L62 30 L78 46 L92 38" vectorEffect="non-scaling-stroke" />}
      {kind === 'summary' && !hero && !days && [26, 48, 70].map((y) => <rect key={y} x={22} y={y - 5} width={56} height={9} />)}
      {days && [32, 48, 64, 80].map((y) => <rect key={y} x={10} y={y - 5} width={80} height={10} />)}
      {hero && <rect x={20} y={34} width={60} height={32} />}
      {frame && <rect className="title" x={14} y={14} width={72} height={10} />}
    </svg>
  )
}

function PlanStrip({ plan, w, h }: { plan: StoryPlan; w: number; h: number }) {
  return (
    <span className="story-strip" aria-hidden="true">
      <BeatThumb slide={plan.frame} frame w={w} h={h} />
      {plan.slides.map((slide, i) => (
        <BeatThumb key={i} slide={slide} frame={false} w={w} h={h} />
      ))}
    </span>
  )
}

export default function StoryTemplatesDialog({ onClose }: { onClose: () => void }) {
  const photos = useAppStore((s) => s.photos)
  const slides = useAppStore((s) => s.slides)
  const mode = useAppStore((s) => s.mode)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const fw = FORMATS[aspectKey].w
  // Texts, arrows, drawings and conversation stickers that sit on the slides about to be replaced.
  const losing = useAppStore((s) => {
    const xs = [...s.texts.map((t) => t.x), ...s.arrows.map((a) => a.x1), ...s.markers.map((d) => drawingCentre(d)?.x ?? 0), ...s.chatStickers.map((c) => s.placements[chatKind(c.id)]?.x ?? c.x)]
    return xs.filter((x) => x >= fw).length
  })
  const applyStoryTemplate = useAppStore((s) => s.applyStoryTemplate)
  const showToast = useAppStore((s) => s.showToast)
  const breaks = useDayBreaks()
  const dayCount = recordedDays(useAppStore(selectRouteParts), useTrackDays()).length
  const clocks = useAppStore((s) => s.cameraClocks)
  const route = seriesRoute(useAppStore((s) => selectTrack(s)?.points ?? null), breaks)
  const [picked, setPicked] = useState<StoryTemplateId>('activity')
  const { t } = useTranslation()

  // A format without a carousel switches to the feed's 4:5 on apply, so the preview already shows it.
  const { w, h } = FORMATS[FORMATS[aspectKey].carousel ? aspectKey : '4:5']
  const plans = new Map(STORY_TEMPLATES.map((tpl) => [tpl.id, planStory(tpl, { photos, frame: slides[0], mode, route, dayBreaks: breaks, dayCount, clocks, w, h })]))
  const replacing = slides.length > 1

  return (
    <Dialog onClose={onClose} title={t('story.title')} className="story-dialog">
      <p className="hint">{t('story.intro')}</p>
      <div className="story-list" role="radiogroup" aria-label={t('story.title')}>
        {STORY_TEMPLATES.map((tpl) => {
          const plan = plans.get(tpl.id)!
          return (
            <button key={tpl.id} type="button" role="radio" aria-checked={picked === tpl.id} className="story-card" onClick={() => setPicked(tpl.id)}>
              <span className="story-card-head">
                <span className="story-card-name">{t(tpl.label)}</span>
                <span className="text-muted">{t('story.slideCount', { count: plan.slides.length + 1 })}</span>
              </span>
              <span className="story-card-hint text-muted">{t(tpl.hint)}</span>
              <PlanStrip plan={plan} w={w} h={h} />
            </button>
          )
        })}
      </div>
      <ul className="story-notes">
        {!route && <li>{t('story.noRoute')}</li>}
        {photos.length === 0 && <li>{t('story.noPhotos')}</li>}
        {replacing && <li>{t('story.replaces', { n: slides.length })}</li>}
        {losing > 0 && <li className="loss">{t('story.losesTexts', { count: losing })}</li>}
        {(replacing || losing > 0) && <li>{t('story.undo')}</li>}
      </ul>
      <div className="dialog-actions">
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          variant={losing > 0 ? 'danger' : 'primary'}
          onClick={() => {
            const unused = applyStoryTemplate(picked)
            onClose()
            if (unused > 0) showToast(t('story.unused', { n: unused }), 'undo')
          }}
        >
          {t('story.apply')}
        </Button>
      </div>
    </Dialog>
  )
}
