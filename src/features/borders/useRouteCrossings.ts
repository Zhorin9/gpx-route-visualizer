import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ensureCountries, placesToAsk, useCountries } from './countries'
import { borderScene } from './scene'
import { boxOf } from '../map-sticker/countries'
import { useRouteLonLat } from './useBorderScene'

export interface NamedCrossing {
  index: number
  from: string
  to: string
}

// The route's border crossings with the countries' names, looked up while `on`; for the elevation profile.
export function useRouteCrossings(on: boolean): { crossings: NamedCrossing[]; status: string } {
  const route = useRouteLonLat()
  const { countries, status } = useCountries()
  const { language } = useTranslation().i18n
  useEffect(() => {
    if (!on || !route.length) return
    ensureCountries(placesToAsk(route, boxOf([route])))
  }, [on, route, language])
  const crossings = useMemo(() => {
    if (!on || !route.length) return []
    const names = new Map(countries.map((c) => [c.code, c.name]))
    return borderScene(route, countries, null).crossings.map((c) => ({ index: c.index, from: names.get(c.from) ?? c.from, to: names.get(c.to) ?? c.to }))
  }, [on, route, countries])
  return { crossings, status }
}
