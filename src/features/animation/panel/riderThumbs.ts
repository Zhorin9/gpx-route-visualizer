import type { MODEL_RIDERS } from '../vehicles'

const INK = '#3d4f5c'
const RED = '#b4533c'
const YELLOW = '#d0803f'
const SKIN = '#c9977b'
const LIGHT = '#e9dfc8'

const line = (d: string, width: number, colour: string) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const ring = (x: number, y: number, r: number, width: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${INK}" stroke-width="${width}"/>`
const small = (art: string) => `<g transform="translate(0 1.4) scale(.55)">${art}</g>`

// The figures of a 3D model from the side, in the colours of its houses.
export const RIDER_THUMBS: Record<(typeof MODEL_RIDERS)[number], string> = {
  walker: small(
    line('M-.4 1.4L4.6 7.6L6 16.4M-.8 1.4L-3.2 8.8L-8.6 15.6', 3.9, INK) +
      line('M1-9.4L-.6 .4', 6.6, YELLOW) +
      `<path d="M-10.6-10.8Q-10.6-13-8.4-13H-4.2V-1H-8.4Q-10.6-1-10.6-3.2Z" fill="${RED}"/>` +
      line('M2-9.6L5.8-4.2L10-5', 2.9, YELLOW) +
      line('M10.2-8L13 16.8', 1.6, '#7a5a40') +
      `<circle cx="2.4" cy="-17" r="4" fill="${SKIN}"/>` +
      line('M-3.6-19.6H8.4M.4-21.4H4.4', 2.6, LIGHT),
  ),
  bike: small(
    ring(-12.5, 8.5, 7.6, 2.4) + ring(12.5, 8.5, 7.6, 2.4) +
      line('M-12.5 8.5L-6-1.5H8L-1.5 8.5H-12.5M12.5 8.5L8.4-4H11.6', 1.9, YELLOW) +
      line('M-6-5.5L2.6 .2L-1 8.8', 3.7, INK) +
      line('M-5.2-6.6L3.6-12.6', 6, RED) +
      line('M4-12.4L7-6.8L11.4-4.8', 2.9, RED) +
      `<circle cx="8.4" cy="-17.6" r="4" fill="${SKIN}"/><path d="M3.6-18.4A4.8 4.8 0 0 1 13.2-18.4Z" fill="${LIGHT}"/>`,
  ),
  car: small(
    `<path d="M-14-4L-8-13.2H6L14-4Z" fill="${LIGHT}"/><path d="M-10.6-4.6L-6.4-11H-1.4V-4.6ZM.6-4.6V-11H5L10.4-4.6Z" fill="#4a4a45"/>` +
      `<path d="M-21.5 9V.4Q-21.5-3.2-17.8-4.2H14L19-3.4Q22.5-2.6 22.5 .8V9Z" fill="#4f7480"/><path d="M-7-17H2V-13.4H-7Z" fill="#7a5a40"/>` +
      [-12.2, 12.7].map((x) => `<circle cx="${x}" cy="9.6" r="5" fill="${INK}"/><circle cx="${x}" cy="9.6" r="2.2" fill="${LIGHT}"/>`).join(''),
  ),
}
