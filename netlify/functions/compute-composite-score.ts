import { schedule } from '@netlify/functions'
import { sql, todayUTC } from '../lib/db.js'
import { withFetchLog } from '../lib/log.js'
import { trailingZScore } from '../lib/stats.js'

// Composite "bubble stress" score: an equal-weighted average of z-scored trends
// across the four fully-automated numeric series. Direction is normalized so
// that a HIGHER score always means MORE stress (more bubble-consistent signal):
//   - gpu_pricing:   falling rental price = oversupply = stress -> contribution is -z
//   - capex_ocf:     rising capex/OCF ratio = margin pressure = stress -> +z
//   - credit_spread: widening high-yield spread = risk repricing = stress -> +z
//   - market_breadth: AI basket outperforming the index more than usual = frothier = stress -> +z
// insider_selling_z is computed and stored for observability only — it is a
// filing-COUNT proxy (see fetch-insider-transactions.ts TODO), not real share
// value, so it is intentionally excluded from the weighted composite until
// parseForm4Xml is implemented.
async function run(): Promise<void> {
  const db = sql()
  const observationDate = todayUTC()

  const gpuRows = await db`
    select observation_date, avg(price_per_hour) as avg_price
    from gpu_pricing
    group by observation_date
    order by observation_date asc
    limit 60
  ` as { observation_date: string; avg_price: number }[]
  const gpuSeries = gpuRows.map(r => Number(r.avg_price))
  const gpuZ = trailingZScore(gpuSeries)

  const capexRows = await db`
    select fiscal_period, avg(capex_to_ocf_ratio) as avg_ratio, min(period_end_date) as period_end_date
    from hyperscaler_financials
    where capex_to_ocf_ratio is not null
    group by fiscal_period
    order by period_end_date asc
    limit 20
  ` as { fiscal_period: string; avg_ratio: number }[]
  const capexSeries = capexRows.map(r => Number(r.avg_ratio))
  const capexZ = trailingZScore(capexSeries, 4)

  const spreadRows = await db`
    select observation_date, value
    from credit_spreads
    order by observation_date asc
    limit 60
  ` as { observation_date: string; value: number }[]
  const spreadSeries = spreadRows.map(r => Number(r.value))
  const spreadZ = trailingZScore(spreadSeries)

  const breadthRows = await db`
    select observation_date, concentration_ratio
    from market_breadth
    order by observation_date asc
    limit 60
  ` as { observation_date: string; concentration_ratio: number }[]
  const breadthSeries = breadthRows.map(r => Number(r.concentration_ratio))
  const breadthZ = trailingZScore(breadthSeries)

  const insiderRows = await db`
    select filing_date, count(*) as filing_count
    from insider_transactions
    group by filing_date
    order by filing_date asc
    limit 60
  ` as { filing_date: string; filing_count: number }[]
  const insiderSeries = insiderRows.map(r => Number(r.filing_count))
  const insiderZ = trailingZScore(insiderSeries)

  const components: Array<{ name: string; z: number | null; weight: number; direction: 1 | -1 }> = [
    { name: 'gpu_pricing', z: gpuZ, weight: 0.25, direction: -1 },
    { name: 'capex_ocf', z: capexZ, weight: 0.25, direction: 1 },
    { name: 'credit_spread', z: spreadZ, weight: 0.25, direction: 1 },
    { name: 'market_breadth', z: breadthZ, weight: 0.25, direction: 1 },
  ]

  const available = components.filter(c => c.z !== null)
  const compositeScore = available.length > 0
    ? available.reduce((sum, c) => sum + c.direction * (c.z as number) * c.weight, 0) /
      available.reduce((sum, c) => sum + c.weight, 0)
    : 0

  const notes = available.length < components.length
    ? `Composite computed from ${available.length}/${components.length} series (insufficient history for the rest). insider_selling_z is stored for observability but not weighted into the composite — see fetch-insider-transactions.ts.`
    : 'insider_selling_z is stored for observability but not weighted into the composite — see fetch-insider-transactions.ts.'

  await db`
    insert into composite_scores
      (observation_date, gpu_pricing_z, capex_ocf_z, credit_spread_z, market_breadth_z, insider_selling_z, composite_score, components, notes)
    values
      (${observationDate}, ${gpuZ}, ${capexZ}, ${spreadZ}, ${breadthZ}, ${insiderZ}, ${compositeScore}, ${JSON.stringify(components)}, ${notes})
    on conflict (observation_date)
    do update set
      gpu_pricing_z = excluded.gpu_pricing_z,
      capex_ocf_z = excluded.capex_ocf_z,
      credit_spread_z = excluded.credit_spread_z,
      market_breadth_z = excluded.market_breadth_z,
      insider_selling_z = excluded.insider_selling_z,
      composite_score = excluded.composite_score,
      components = excluded.components,
      notes = excluded.notes,
      computed_at = now()
  `
}

const handler = schedule('0 11 * * *', async () => {
  await withFetchLog('composite_score', run)
  return { statusCode: 200, body: 'ok' }
})

export { handler }
