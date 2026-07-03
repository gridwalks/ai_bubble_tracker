import { schedule } from '@netlify/functions'
import { sql } from '../lib/db.js'
import { withFetchLog } from '../lib/log.js'

const ALPHA_VANTAGE_KEY = process.env.ALPHA_VANTAGE_KEY ?? ''

// A defined, fixed basket keeps the concentration_ratio series comparable over time.
const AI_BASKET = ['NVDA', 'MSFT', 'GOOGL', 'AMZN', 'META', 'ORCL', 'AVGO'] as const
const BENCHMARK = 'SPY'

type DailySeries = Record<string, { '4. close': string }>

async function fetchDailyReturn(ticker: string): Promise<number | null> {
  const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${ticker}&outputsize=compact&apikey=${ALPHA_VANTAGE_KEY}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Alpha Vantage fetch failed for ${ticker}: ${res.status}`)
  const json = await res.json() as { 'Time Series (Daily)'?: DailySeries; Note?: string; Information?: string }
  if (json.Note || json.Information) {
    console.warn(`[fetch-market-breadth] Alpha Vantage rate limit/notice for ${ticker}: ${json.Note ?? json.Information}`)
    return null
  }
  const series = json['Time Series (Daily)']
  if (!series) return null
  const dates = Object.keys(series).sort((a, b) => b.localeCompare(a))
  if (dates.length < 2) return null
  const latestClose = Number(series[dates[0]]['4. close'])
  const prevClose = Number(series[dates[1]]['4. close'])
  return (latestClose - prevClose) / prevClose
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function run(): Promise<void> {
  if (!ALPHA_VANTAGE_KEY) throw new Error('ALPHA_VANTAGE_KEY env var is required')
  const db = sql()

  // Free tier is rate-limited (5 req/min) — space calls out to stay under it.
  const aiReturns: number[] = []
  for (const ticker of AI_BASKET) {
    const r = await fetchDailyReturn(ticker)
    if (r !== null) aiReturns.push(r)
    await sleep(13_000)
  }
  const sp500Return = await fetchDailyReturn(BENCHMARK)

  if (aiReturns.length === 0 || sp500Return === null) {
    throw new Error('insufficient data returned from Alpha Vantage to compute market breadth')
  }

  const aiBasketReturn = aiReturns.reduce((sum, r) => sum + r, 0) / aiReturns.length
  const concentrationRatio = aiBasketReturn - sp500Return

  const observationDate = new Date().toISOString().slice(0, 10)
  await db`
    insert into market_breadth (observation_date, ai_basket_return, sp500_return, concentration_ratio, tickers)
    values (${observationDate}, ${aiBasketReturn}, ${sp500Return}, ${concentrationRatio}, ${AI_BASKET as unknown as string[]})
    on conflict (observation_date)
    do update set
      ai_basket_return = excluded.ai_basket_return,
      sp500_return = excluded.sp500_return,
      concentration_ratio = excluded.concentration_ratio,
      fetched_at = now()
  `
}

const handler = schedule('0 10 * * *', async () => {
  await withFetchLog('market_breadth', run)
  return { statusCode: 200, body: 'ok' }
})

export { handler }
