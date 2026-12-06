import type { WeatherProvider } from './model'
import { openMeteo } from './providers/openMeteo'

// The one place that picks the weather service: another one is a new adapter in providers/ set here.
export const weatherProvider: WeatherProvider = openMeteo
