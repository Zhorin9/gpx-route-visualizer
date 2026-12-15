import type { SVGProps } from 'react'

// A marker pen at a slant over a short line, drawn with the same stroke as the other panel icons.
export function IconMarker(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M14.5 4.5l5 5L10 19l-4.5 1 1-4.5z" />
      <path d="M12.5 6.5l5 5" />
      <path d="M3 21h4" />
    </svg>
  )
}
