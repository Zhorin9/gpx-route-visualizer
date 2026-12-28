import type { SVGProps } from 'react'

// A block of land seen from its corner, with a hill on it.
export function IconTerrainModel(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" {...props}>
      <path d="M2.5 11.5 12 16l9.5-4.5v4L12 20.5l-9.5-5z" />
      <path d="M12 16v4.5" />
      <path d="M2.5 11.5 8 8.5l3.5-5 3 4 2 1 5 3" />
    </svg>
  )
}

export function SceneSwatch() {
  return (
    <svg className="bg-kind-swatch" viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="60" height="40" style={{ fill: '#2b2b2a' }} />
      <path style={{ fill: '#66743f' }} d="M12 18 30 9l18 9-18 10z" />
      <path style={{ fill: '#5c5349' }} d="M12 18v8l18 10v-8z" />
      <path style={{ fill: '#3d3833' }} d="M48 18v8L30 36v-8z" />
      <path style={{ fill: 'none', stroke: '#ff6a3d', strokeWidth: 1.6 }} d="m20 18 7-2 5 4 8-3" />
    </svg>
  )
}
