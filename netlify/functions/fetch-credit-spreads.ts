import { schedule } from '@netlify/functions'
import { sql } from '../lib/db.js'
import { withFetchLog } from '../lib/log.js'

const FRED_API_KEY = process.env.FRED_API_KEY ?? ''

// No clean data-center-specific credit series exists publicly, so this tracks
// market-wide high-yield spreads as a proxy — flagged as such in the dashboard.
// ICE BofA US High Yield Index Option-Adjusted Spread.
const SERIES_ID = 'BAMLH0A0HYM2'

type FredObservation = {
  date: string
  value: string // FRED returns numbers as strings; '.' means missing
}

async function fetchObservations(): Promise<FredObservation[]> {
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${SERIES_ID}&api_key=${FRED_API_KEY}&file_type=json&sort_order=desc&limit=30`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`FRED fetch failed: ${res.status} ${res.statusText}`)
  const json = await res.json() as { observations?: FredObservation[] }
  return json.observations ?? []
}

async function run(): Promise<void> {
  if (!FRED_API_KEY) throw new Error('FRED_API_KEY env var is required')
  const db = sql()
  const observations = await fetchObservations()

  for (const obs of observations) {
    if (obs.value === '.') continue // FRED's marker for no observation that day
    await db`
      insert into credit_spreads (series_id, observation_date, value)
      values (${SERIES_ID}, ${obs.date}, ${Number(obs.value)})
      on conflict (series_id, observation_date)
      do update set value = excluded.value, fetched_at = now()
    `
  }
}

const handler = schedule('0 9 * * *', async () => {
  await withFetchLog('credit_spreads', run)
  return { statusCode: 200, body: 'ok' }
})

export { handler }
