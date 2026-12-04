import type { SVGProps } from 'react'

// A curved shaft with an open head, drawn with the same stroke as the other panel icons.
export function IconArrow(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M4 19 Q 6 6 20 6" />
      <path d="M14 5 L20 6 L18 12" />
    </svg>
  )
}
