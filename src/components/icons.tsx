import type { SVGProps } from 'react'

const common = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  // One stroke for every icon, as in the Classical system's Lucide set.
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

export function IconImage(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  )
}

export function IconCalendar(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  )
}

export function IconPalette(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" />
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
    </svg>
  )
}

export function IconType(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <polyline points="4 7 4 4 20 4 20 7" />
      <line x1="9" y1="20" x2="15" y2="20" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </svg>
  )
}

export function IconBarChart(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <line x1="12" y1="20" x2="12" y2="10" />
      <line x1="18" y1="20" x2="18" y2="4" />
      <line x1="6" y1="20" x2="6" y2="16" />
    </svg>
  )
}

export function IconMapPin(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  )
}

export function IconUndo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <polyline points="9 14 4 9 9 4" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  )
}

export function IconDownload(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  )
}

export function IconCopy(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </svg>
  )
}

// A second copy of the element: the copy icon with a plus, set apart from copying to the clipboard.
export function IconDuplicate(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
      <path d="M15 12.5v5M12.5 15h5" />
    </svg>
  )
}

export function IconToFront(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="3" y="9" width="12" height="12" rx="1.5" strokeDasharray="2 2" />
      <rect x="9" y="3" width="12" height="12" rx="1.5" fill="currentColor" fillOpacity="0.25" />
    </svg>
  )
}

export function IconToBack(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="3" y="9" width="12" height="12" rx="1.5" fill="currentColor" fillOpacity="0.25" />
      <rect x="9" y="3" width="12" height="12" rx="1.5" strokeDasharray="2 2" />
    </svg>
  )
}

export function IconRedo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <polyline points="15 14 20 9 15 4" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </svg>
  )
}

export function IconMove(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <polyline points="5 9 2 12 5 15" />
      <polyline points="9 5 12 2 15 5" />
      <polyline points="15 19 12 22 9 19" />
      <polyline points="19 9 22 12 19 15" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <line x1="12" y1="2" x2="12" y2="22" />
    </svg>
  )
}

export function IconReset(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <polyline points="3 3 3 8 8 8" />
    </svg>
  )
}

export function IconSafeZone(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="6" y="2" width="12" height="20" rx="2" />
      <line x1="6" y1="6" x2="18" y2="6" />
      <line x1="6" y1="18" x2="18" y2="18" />
    </svg>
  )
}

export function IconCheck(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

export function IconShare(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  )
}

export function IconUpload(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  )
}

export function IconRoute(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="6" cy="19" r="3" />
      <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
      <circle cx="18" cy="5" r="3" />
    </svg>
  )
}

export function IconTrash(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  )
}

export function IconPlus(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

export function IconClose(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="14" height="14" aria-hidden="true" {...props}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

export function IconEyedropper(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M19.4 4.6a2 2 0 0 1 0 2.8l-2 2-2.8-2.8 2-2a2 2 0 0 1 2.8 0Z" />
      <path d="M14.6 6.6 4 17.2V20h2.8L17.4 9.4" />
    </svg>
  )
}

export function IconMinus(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

export function IconReplace(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <path d="m16 3 4 4-4 4" />
      <path d="M20 7H4" />
      <path d="m8 21-4-4 4-4" />
      <path d="M4 17h16" />
    </svg>
  )
}

export function IconFit(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
      <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
      <path d="M3 16v3a2 2 0 0 0 2 2h3" />
      <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  )
}

export function IconEye(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

export function IconEyeOff(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  )
}

export function IconMountain(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="m8 3 4 8 5-5 5 15H2z" />
    </svg>
  )
}

export function IconChevron(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

export function IconAlert(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  )
}

export function IconInfo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  )
}

export function IconCheckCircle(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

export function IconMore(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </svg>
  )
}

export function IconGrip(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="9" cy="6" r="1" />
      <circle cx="15" cy="6" r="1" />
      <circle cx="9" cy="12" r="1" />
      <circle cx="15" cy="12" r="1" />
      <circle cx="9" cy="18" r="1" />
      <circle cx="15" cy="18" r="1" />
    </svg>
  )
}

export function IconReverse(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="15" height="15" aria-hidden="true" {...props}>
      <path d="m3 8 4-4 4 4" />
      <path d="M7 4v16" />
      <path d="m21 16-4 4-4-4" />
      <path d="M17 20V4" />
    </svg>
  )
}

export function IconCrosshair(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </svg>
  )
}

export function IconSlides(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="2" y="6" width="6" height="12" rx="1" />
      <rect x="9" y="6" width="6" height="12" rx="1" />
      <rect x="16" y="6" width="6" height="12" rx="1" />
    </svg>
  )
}

export function IconLayers(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="m12 3 9 5-9 5-9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </svg>
  )
}

export function IconPlay(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <polygon points="6 3 20 12 6 21 6 3" />
    </svg>
  )
}

export function IconSearch(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  )
}

export function IconSettings(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="18" height="18" aria-hidden="true" {...props}>
      <path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

export function IconSave(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="18" height="18" aria-hidden="true" {...props}>
      <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />
      <path d="M7 3v4a1 1 0 0 0 1 1h7" />
    </svg>
  )
}

// Text alignment: four lines, the shorter ones lined up to the left, the centre or the right.
function AlignLines({ from, to, ...props }: Omit<SVGProps<SVGSVGElement>, 'from' | 'to'> & { from: number; to: number }) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1={from} y1="10" x2={to} y2="10" />
      <line x1="4" y1="14" x2="20" y2="14" />
      <line x1={from} y1="18" x2={to} y2="18" />
    </svg>
  )
}

export function IconAlignLeft(props: SVGProps<SVGSVGElement>) {
  return <AlignLines {...props} from={4} to={14} />
}

export function IconAlignCenter(props: SVGProps<SVGSVGElement>) {
  return <AlignLines {...props} from={7} to={17} />
}

export function IconAlignRight(props: SVGProps<SVGSVGElement>) {
  return <AlignLines {...props} from={10} to={20} />
}

export function IconStar(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z" />
    </svg>
  )
}

export function IconArrowLeft(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  )
}

export function IconMap(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </svg>
  )
}

export function IconFrame(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <rect x="7" y="6" width="10" height="9" />
      <path d="M7 18h6" />
    </svg>
  )
}

export function IconLayout(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M11 3v18M11 13h10" />
    </svg>
  )
}

export function IconSparkle(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M10 5l1.7 4.8a2 2 0 0 0 1.2 1.2l4.8 1.7-4.8 1.7a2 2 0 0 0-1.2 1.2L10 20.4l-1.7-4.8a2 2 0 0 0-1.2-1.2l-4.8-1.7 4.8-1.7a2 2 0 0 0 1.2-1.2z" />
      <path d="M19 3v5M16.5 5.5h5" />
    </svg>
  )
}

export function IconClock(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  )
}

export function IconPause(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="5" y="4" width="4.5" height="16" rx="1" />
      <rect x="14.5" y="4" width="4.5" height="16" rx="1" />
    </svg>
  )
}

export function IconNavigation(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <path d="M12 3l7 17.5-7-4-7 4z" />
    </svg>
  )
}

export function IconVideo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...common} width="16" height="16" aria-hidden="true" {...props}>
      <rect x="2.5" y="6" width="13" height="12" rx="2" />
      <path d="M15.5 10.5l6-3.5v10l-6-3.5" />
    </svg>
  )
}
