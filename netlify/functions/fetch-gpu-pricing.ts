import { schedule } from '@netlify/functions'
import { sql, todayUTC } from '../lib/db.js'
import { withFetchLog } from '../lib/log.js'

// Vast.ai's console search endpoint — same one the web UI and `vastai search offers`
// CLI use. No API key required for read-only offer search.
const VAST_SEARCH_URL = 'https://console.vast.ai/api/v0/bundles/'

const GPU_MODELS = ['H100 SXM', 'B200'] as const

type VastOffer = {
  dph_total: number
  gpu_name: string
  rentable: boolean
}

async function fetchOffersForModel(gpuName: string): Promise<VastOffer[]> {
  const query = {
    gpu_name: { eq: gpuName },
    rentable: { eq: true },
    order: [['dph_total', 'asc']],
  }
  const res = await fetch(`${VAST_SEARCH_URL}?q=${encodeURIComponent(JSON.stringify(query))}`)
  if (!res.ok) throw new Error(`vast.ai search failed for ${gpuName}: ${res.status} ${res.statusText}`)
  const json = await res.json() as { offers?: VastOffer[] }
  return json.offers ?? []
}

async function run(): Promise<void> {
  const observationDate = todayUTC()
  const db = sql()

  for (const gpuModel of GPU_MODELS) {
    const offers = await fetchOffersForModel(gpuModel)
    if (offers.length === 0) {
      console.warn(`[fetch-gpu-pricing] no offers returned for ${gpuModel}`)
      continue
    }
    // Median of the 20 cheapest rentable listings — robust to single outlier machines.
    const cheapest = offers.slice(0, 20).map(o => o.dph_total).sort((a, b) => a - b)
    const mid = Math.floor(cheapest.length / 2)
    const median = cheapest.length % 2 === 0
      ? (cheapest[mid - 1] + cheapest[mid]) / 2
      : cheapest[mid]

    await db`
      insert into gpu_pricing (observation_date, gpu_model, provider, price_per_hour, sample_size, source_url)
      values (${observationDate}, ${gpuModel}, 'vast.ai', ${median}, ${cheapest.length}, 'https://vast.ai/console/create/')
      on conflict (observation_date, gpu_model, provider)
      do update set price_per_hour = excluded.price_per_hour, sample_size = excluded.sample_size, fetched_at = now()
    `
  }
}

const handler = schedule('0 6 * * *', async () => {
  await withFetchLog('gpu_pricing', run)
  return { statusCode: 200, body: 'ok' }
})

export { handler }
