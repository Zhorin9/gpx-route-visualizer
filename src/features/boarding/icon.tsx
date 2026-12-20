import type { SVGProps } from 'react'

// A ticket with a stub cut off by a dashed line.
export function IconBoarding(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z" />
      <path d="M15 7v2M15 11v2M15 15v2" />
    </svg>
  )
}
