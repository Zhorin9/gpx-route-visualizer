import { registerAnimation } from './animation'
import { registerAnnotationArrow } from './annotation-arrow'
import { registerChatSticker } from './chat-sticker'
import { registerBoardingPass } from './boarding'
import { registerCamera } from './camera'
import { registerDataColor } from './data-color'
import { registerElevationProfile } from './elevation-profile'
import { registerMap } from './map'
import { registerMapSticker } from './map-sticker'
import { registerMarker } from './marker'
import { registerScenery } from './scenery'
import { registerTorn } from './torn'
import { registerSections } from './sections'
import { registerStamp } from './stamp'
import { registerStats } from './stats'
import { registerTerrainModel } from './terrain-element'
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
  registerScenery()
  registerTorn()
  registerStamp()
  registerMapSticker()
  registerAnnotationArrow()
  registerMarker()
  registerChatSticker()
  registerBoardingPass()
  registerWeather()
  registerSections()
  registerTerrainModel()
}
