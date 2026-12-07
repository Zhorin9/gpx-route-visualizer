// Stretches another feature picks out on the route (sections), drawn on the chart in their colour.
// Provided at start-up, so the chart never imports the feature.
export interface ProfileBand {
  key: string
  // Whole-track indices.
  startIdx: number
  endIdx: number
  color: string
  // Coloured by gradient instead: `colorAt` gives the colour for a gradient in percent.
  colorAt?: (gradePct: number) => string
  name: string
}

const NO_BANDS: ProfileBand[] = []
let bandsHook: () => ProfileBand[] = () => NO_BANDS

export function provideProfileBands(hook: () => ProfileBand[]) {
  bandsHook = hook
}

export const useProfileBands = () => bandsHook()
