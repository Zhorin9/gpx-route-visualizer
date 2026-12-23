export const BOARDING_KIND = 'boardingPass'
export const boardingKind = (id: number) => `${BOARDING_KIND}:${id}`
export const boardingIdOf = (kind: string): number | null => (kind.startsWith(`${BOARDING_KIND}:`) ? Number(kind.slice(BOARDING_KIND.length + 1)) : null)
