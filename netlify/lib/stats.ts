export function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

export function stddev(values: number[]): number {
  const m = mean(values)
  const variance = mean(values.map(v => (v - m) ** 2))
  return Math.sqrt(variance)
}

// z-score of the most recent value against the trailing window (including itself).
// Returns null if there isn't enough history to form a meaningful distribution.
export function trailingZScore(series: number[], minSamples = 5): number | null {
  if (series.length < minSamples) return null
  const sd = stddev(series)
  if (sd === 0) return 0
  const latest = series[series.length - 1]
  return (latest - mean(series)) / sd
}
