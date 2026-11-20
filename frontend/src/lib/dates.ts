export function dateInputToMs(v: string): number | null {
  if (!v) return null
  const [y, m, d] = v.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function msToDateInput(ms: number | null | undefined): string {
  return ms == null ? '' : new Date(ms).toISOString().slice(0, 10)
}

export function formatDate(ms: number | null | undefined): string {
  return ms == null ? '—' : new Date(ms).toISOString().slice(0, 10)
}

export function formatTimestamp(seconds: bigint | number): string {
  return new Date(Number(seconds) * 1000).toLocaleString()
}
