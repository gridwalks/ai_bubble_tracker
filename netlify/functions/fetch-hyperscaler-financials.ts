import { schedule } from '@netlify/functions'
import { sql } from '../lib/db.js'
import { withFetchLog } from '../lib/log.js'

// SEC EDGAR requires a descriptive User-Agent with contact info on every request.
const SEC_USER_AGENT = process.env.SEC_USER_AGENT ?? ''

const HYPERSCALER_CIKS: Record<string, string> = {
  MSFT: '0000789019',
  GOOGL: '0001652044',
  AMZN: '0001018724',
  META: '0001326801',
  ORCL: '0001341439',
}

const CAPEX_CONCEPT = 'PaymentsToAcquirePropertyPlantAndEquipment'
const OCF_CONCEPT = 'NetCashProvidedByUsedInOperatingActivities'

type ConceptFact = {
  end: string
  val: number
  form: string
  fy: number
  fp: string
  filed: string
  accn: string
}

async function fetchConcept(cik: string, concept: string): Promise<ConceptFact[]> {
  const url = `https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/us-gaap/${concept}.json`
  const res = await fetch(url, { headers: { 'User-Agent': SEC_USER_AGENT } })
  if (res.status === 404) return [] // company doesn't tag this concept this way
  if (!res.ok) throw new Error(`SEC EDGAR fetch failed for ${concept} (CIK ${cik}): ${res.status}`)
  const json = await res.json() as { units?: { USD?: ConceptFact[] } }
  const facts = json.units?.USD ?? []
  // Keep quarterly/annual filings only, most recent period first.
  return facts
    .filter(f => f.form === '10-Q' || f.form === '10-K')
    .sort((a, b) => b.end.localeCompare(a.end))
}

async function run(): Promise<void> {
  if (!SEC_USER_AGENT) throw new Error('SEC_USER_AGENT env var is required by SEC EDGAR')
  const db = sql()

  for (const [ticker, cik] of Object.entries(HYPERSCALER_CIKS)) {
    const [capexFacts, ocfFacts] = await Promise.all([
      fetchConcept(cik, CAPEX_CONCEPT),
      fetchConcept(cik, OCF_CONCEPT),
    ])
    if (capexFacts.length === 0 || ocfFacts.length === 0) {
      console.warn(`[fetch-hyperscaler-financials] missing concept data for ${ticker}`)
      continue
    }

    const latestCapex = capexFacts[0]
    // Match OCF to the same reporting period as the latest capex figure.
    const matchingOcf = ocfFacts.find(f => f.end === latestCapex.end) ?? ocfFacts[0]

    const capex = latestCapex.val
    const ocf = matchingOcf.val
    const fcf = ocf - capex
    const ratio = ocf !== 0 ? capex / ocf : null
    const fiscalPeriod = `FY${latestCapex.fy}${latestCapex.fp}`

    await db`
      insert into hyperscaler_financials
        (ticker, fiscal_period, period_end_date, filed_at, capex, operating_cash_flow, free_cash_flow, capex_to_ocf_ratio, source_url)
      values
        (${ticker}, ${fiscalPeriod}, ${latestCapex.end}, ${latestCapex.filed}, ${capex}, ${ocf}, ${fcf}, ${ratio},
         ${`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-Q`})
      on conflict (ticker, fiscal_period)
      do update set
        capex = excluded.capex,
        operating_cash_flow = excluded.operating_cash_flow,
        free_cash_flow = excluded.free_cash_flow,
        capex_to_ocf_ratio = excluded.capex_to_ocf_ratio,
        fetched_at = now()
    `
  }
}

const handler = schedule('0 7 * * *', async () => {
  await withFetchLog('hyperscaler_financials', run)
  return { statusCode: 200, body: 'ok' }
})

export { handler }
