import { registerCanvasElement } from '../../core/canvas/registry'
import IconSvg from '../../components/place/IconSvg'
import { useAppStore } from '../../store/useAppStore'
import WeatherFields from './WeatherFields'
import WeatherNode from './WeatherNode'
import { WEATHER_KIND } from './model'
// Listed whenever it is turned on, with or without a timed route: without one (a planned route, a trip,
// photos only) the values are typed by hand. The look and typed values stay when it is hidden.
const useWeatherShown = () => useAppStore((s) => s.weather.shown)

function useShowWeatherAgain() {
  const shown = useAppStore((s) => s.weather.shown)
  const updateWeather = useAppStore((s) => s.updateWeather)
  return shown ? null : () => updateWeather({ shown: true })
}

export function registerWeather() {
  registerCanvasElement({
    kind: WEATHER_KIND,
    family: 'data',
    label: 'weather.label',
    meta: 'weather.meta',
    icon: <IconSvg icon="cloud" />,
    order: 85,
    useIsAvailable: useWeatherShown,
    useShowAgain: useShowWeatherAgain,
    Node: WeatherNode,
    Editor: WeatherFields,
  })
}
