import { registerAnimation } from './animation'
import { registerAnnotationArrow } from './annotation-arrow'
import { registerChatSticker } from './chat-sticker'
import { registerCamera } from './camera'
import { registerDataColor } from './data-color'
import { registerElevationProfile } from './elevation-profile'
import { registerKicker } from './kicker'
import { registerMap } from './map'
import { registerMapSticker } from './map-sticker'
import { registerSections } from './sections'
import { registerStamp } from './stamp'
import { registerStats } from './stats'
import { registerTravel } from './travel'
import { registerVideoExport } from './video-export'
import { registerWeather } from './weather'

export function registerFeatures() {
  registerStats()
  registerElevationProfile()
  registerDataColor()
  registerAnimation()
  registerCamera()
  registerVideoExport()
  registerTravel()
  registerMap()
  registerStamp()
  registerKicker()
  registerMapSticker()
  registerAnnotationArrow()
  registerChatSticker()
  registerWeather()
  registerSections()
}
