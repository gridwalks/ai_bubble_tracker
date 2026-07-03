import type { Handler } from '@netlify/functions'
import { sql } from '../lib/db.js'

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' }
  }

  const db = sql()

  const [
    gpuPricing,
    hyperscalerFinancials,
    creditSpreads,
    marketBreadth,
    qualitativeSignals,
    compositeScores,
    fetchLog,
  ] = await Promise.all([
    db`select observation_date, gpu_model, provider, price_per_hour, sample_size from gpu_pricing order by observation_date asc limit 180`,
    db`select ticker, fiscal_period, period_end_date, capex, operating_cash_flow, free_cash_flow, capex_to_ocf_ratio from hyperscaler_financials order by period_end_date asc limit 100`,
    db`select observation_date, value from credit_spreads order by observation_date asc limit 180`,
    db`select observation_date, ai_basket_return, sp500_return, concentration_ratio from market_breadth order by observation_date asc limit 180`,
    db`select fetched_at, category, claim, confidence, source_urls from qualitative_signals order by fetched_at desc limit 20`,
    db`select observation_date, gpu_pricing_z, capex_ocf_z, credit_spread_z, market_breadth_z, insider_selling_z, composite_score, notes from composite_scores order by observation_date asc limit 180`,
    db`select source, fetched_at, status, detail from fetch_log order by fetched_at desc limit 30`,
  ])

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
    body: JSON.stringify({
      gpuPricing,
      hyperscalerFinancials,
      creditSpreads,
      marketBreadth,
      qualitativeSignals,
      compositeScores,
      fetchLog,
    }),
  }
}
