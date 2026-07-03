import { sql } from './db.js'

export async function logFetch(source: string, status: 'success' | 'error', detail?: string): Promise<void> {
  try {
    await sql()`
      insert into fetch_log (source, status, detail)
      values (${source}, ${status}, ${detail ?? null})
    `
  } catch (err) {
    // Logging failures shouldn't crash the caller — surface to function logs instead.
    console.error(`[log] failed to record fetch_log for ${source}:`, err)
  }
}

export async function withFetchLog<T>(source: string, fn: () => Promise<T>): Promise<T> {
  try {
    const result = await fn()
    await logFetch(source, 'success')
    return result
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    await logFetch(source, 'error', detail)
    throw err
  }
}
