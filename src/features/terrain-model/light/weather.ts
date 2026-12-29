import type { LightRig } from '../looks/look'
import type { LightMode, Weather } from '../types'

type Rgb = LightRig['sun']

const times = (a: Rgb, b: Rgb): Rgb => [a[0] * b[0], a[1] * b[1], a[2] * b[2]]

const LOWER = 0.56
const WARM: Rgb = [1.5, 1.2, 0.76]
const HAZY: Rgb = [0.95, 0.92, 0.95]

// The light that reaches flat, open ground.
function onFlat({ sun, sunLight, skyLight }: LightRig): Rgb {
  const up = sun[1] / Math.hypot(...sun)
  return [0, 1, 2].map((i) => sunLight[i] * up + 1.06 * skyLight[i]) as unknown as Rgb
}

// A sunny day has a lower, warmer sun with longer shadows. At night there is none.
export function weatherRig(rig: LightRig, weather: Weather, light: LightMode): LightRig {
  if (weather !== 'sun' || light === 'night') return rig
  const sunny = { ...rig, sun: [rig.sun[0], rig.sun[1] * LOWER, rig.sun[2]] as const, sunLight: times(rig.sunLight, WARM), skyLight: times(rig.skyLight, HAZY) }
  // The floor keeps its colour: the slide around the texts is painted with it.
  const [before, after] = [onFlat(rig), onFlat(sunny)]
  return { ...sunny, floor: rig.floor.map((c, i) => (c * before[i]) / after[i]) as unknown as Rgb }
}
