import type { SVGProps } from 'react'

// Two bubbles, one above the other.
export function IconChat(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="3" y="4" width="13" height="6" rx="3" />
      <rect x="8" y="14" width="13" height="6" rx="3" />
    </svg>
  )
}
