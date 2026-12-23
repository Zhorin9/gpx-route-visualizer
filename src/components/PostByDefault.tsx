import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useHasBackground, useHasRoute } from '../store/selectors'
import { usePreferences } from '../store/preferences'
import { useAppStore } from '../store/useAppStore'
import { BUILT_IN_TEMPLATES, templateName } from '../utils/templates'

const POST_TEMPLATE = BUILT_IN_TEMPLATES[0]

let decided = false

export default function PostByDefault() {
  const hasRoute = useHasRoute()
  const hasBackground = useHasBackground()
  const previewing = useAppStore((s) => s.templatePreview != null)
  const { t } = useTranslation()

  useEffect(() => {
    if (!hasRoute) {
      decided = false
      return
    }
    if (decided || previewing) return
    decided = true
    if (hasBackground) return
    const { updateMap, showMapBackground, applyTemplate, showToast, updateCollage } = useAppStore.getState()
    showMapBackground()
    applyTemplate(POST_TEMPLATE, usePreferences.getState().templateParts)
    updateMap({ labels: false })
    showToast(t('postByDefault.made', { name: templateName(POST_TEMPLATE) }), {
      label: t('postByDefault.keepTransparent'),
      run: () => updateCollage({ bgKind: 'transparent' }),
    })
  }, [hasRoute, hasBackground, previewing, t])

  return null
}
