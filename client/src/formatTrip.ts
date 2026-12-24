export function milesAlong(meters: number) {
  const mi = meters / 1609.344
  if (mi >= 100) {
    return `${Math.round(mi)} mi`
  }
  if (mi >= 10) {
    return `${mi.toFixed(0)} mi`
  }
  return `${mi.toFixed(1)} mi`
}

export function formatEta(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
