let waiting: (() => void) | null = null

// A change of look that waits for the browser to take its picture of the old one (restyle.ts).
export function setPending(change: () => void) {
  waiting = change
}

// Whatever must see the new look at once, or put an end to it, calls this first.
export function settlePending() {
  const change = waiting
  waiting = null
  change?.()
}
