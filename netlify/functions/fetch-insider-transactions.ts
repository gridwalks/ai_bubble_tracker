import { schedule } from '@netlify/functions'
import { sql } from '../lib/db.js'
import { withFetchLog } from '../lib/log.js'

const SEC_USER_AGENT = process.env.SEC_USER_AGENT ?? ''

const HYPERSCALER_CIKS: Record<string, string> = {
  MSFT: '0000789019',
  GOOGL: '0001652044',
  AMZN: '0001018724',
  META: '0001326801',
  ORCL: '0001341439',
}

type FilingStub = {
  accessionNumber: string
  filingDate: string
  filerName: string
  detailUrl: string
}

// EDGAR's browse-edgar Atom feed lists recent Form 4 filings for an issuer,
// including filings made by the insider (reporting owner) about that issuer.
async function fetchRecentForm4s(cik: string): Promise<FilingStub[]> {
  const url = `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=4&dateb=&owner=include&count=40&output=atom`
  const res = await fetch(url, { headers: { 'User-Agent': SEC_USER_AGENT } })
  if (!res.ok) throw new Error(`SEC EDGAR Form 4 feed failed for CIK ${cik}: ${res.status}`)
  const xml = await res.text()

  const stubs: FilingStub[] = []
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g
  let match: RegExpExecArray | null
  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1]
    const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ''
    const filingDate = entry.match(/<filing-date>([\s\S]*?)<\/filing-date>/)?.[1]
    const accessionNumber = entry.match(/<accession-number>([\s\S]*?)<\/accession-number>/)?.[1]
    const detailUrl = entry.match(/<filing-href>([\s\S]*?)<\/filing-href>/)?.[1] ?? ''
    if (!accessionNumber || !filingDate) continue
    // Title is typically "4 - <Reporting Owner Name> (<Ticker>) (Reporting)"
    const filerName = title.replace(/^4\s*-\s*/, '').replace(/\s*\([^)]*\)\s*$/, '').trim()
    stubs.push({ accessionNumber, filingDate, filerName, detailUrl })
  }
  return stubs
}

// TODO(known gap): this only records filing metadata. To make insider_selling_z
// in the composite score real (rather than a filing-count proxy), this needs to
// download each filing's primary_doc.xml and parse the non-derivative transaction
// table for transactionCode/transactionShares/transactionPricePerShare. Tracked
// in README "Known gaps" — do not wire insider_selling_z into the composite
// weighting until this returns real share/value figures.
function parseForm4Xml(_xmlUrl: string): null {
  return null
}

async function run(): Promise<void> {
  if (!SEC_USER_AGENT) throw new Error('SEC_USER_AGENT env var is required by SEC EDGAR')
  const db = sql()

  for (const [ticker, cik] of Object.entries(HYPERSCALER_CIKS)) {
    const filings = await fetchRecentForm4s(cik)
    for (const filing of filings) {
      parseForm4Xml(filing.detailUrl) // always null today — see TODO above

      await db`
        insert into insider_transactions
          (ticker, filer_name, filing_date, form_type, accession_number, is_parsed, source_url)
        values
          (${ticker}, ${filing.filerName}, ${filing.filingDate}, '4', ${filing.accessionNumber}, false, ${filing.detailUrl})
        on conflict (accession_number) do nothing
      `
    }
  }
}

const handler = schedule('0 8 * * *', async () => {
  await withFetchLog('insider_transactions', run)
  return { statusCode: 200, body: 'ok' }
})

export { handler }
