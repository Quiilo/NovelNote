const COVER_COLORS_KEY = 'novelnote.coverColors'

export const DEFAULT_COVER_COLOR = '#987342'

export function loadCoverColors() {
  try {
    return JSON.parse(window.localStorage.getItem(COVER_COLORS_KEY) || '{}')
  } catch {
    return {}
  }
}

export function saveCoverColor(bookId, color) {
  const colors = loadCoverColors()
  colors[bookId] = color
  window.localStorage.setItem(COVER_COLORS_KEY, JSON.stringify(colors))
  return colors
}

export function formatDate(value) {
  if (!value) return 'Recently'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))
}

export function initials(name = 'Writer') {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

export function formatLargeCount(value) {
  try {
    return new Intl.NumberFormat('en').format(BigInt(value || 0))
  } catch {
    return new Intl.NumberFormat('en').format(Number(value) || 0)
  }
}
