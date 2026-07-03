import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

let sqlClient: NeonQueryFunction<false, false> | null = null

export function sql(): NeonQueryFunction<false, false> {
  if (!sqlClient) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL is not set')
    sqlClient = neon(url)
  }
  return sqlClient
}

export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10)
}
