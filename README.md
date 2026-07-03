# AI Bubble Tracker

A standalone dashboard tracking leading indicators for AI infrastructure overbuild risk, across three failure
mechanisms: demand/unit economics, infrastructure/capital, and hyperscaler financial health. Separate stack from
AcceleraQA — own repo, own Neon database, own Netlify site.

## Stack

- **Neon Postgres** — metric storage (`db/schema.sql`)
- **Netlify Scheduled Functions** — one fetcher per data source, running on cron
- **Netlify Functions** — `api.ts` serves the dashboard's data
- **Vite + React + Tailwind + Recharts** — static dashboard frontend

## Metrics tracked

| Metric | Source | Automation |
|---|---|---|
| GPU spot rental pricing (H100, B200) | vast.ai offer search | Fully automated, daily |
| Hyperscaler capex / operating cash flow (MSFT, GOOGL, AMZN, META, ORCL) | SEC EDGAR XBRL company-concept API | Fully automated, daily (data changes quarterly) |
| Insider transaction filings (same 5 tickers) | SEC EDGAR Form 4 Atom feed | Filing metadata only — **see Known gaps** |
| High-yield credit spread (market-wide proxy) | FRED (`BAMLH0A0HYM2`) | Fully automated, daily |
| AI basket vs. S&P 500 concentration | Alpha Vantage daily time series | Fully automated, daily |
| GPU lead times / enterprise NRR & pilot-to-production | Claude + web search | Semi-automated, weekly — structured JSON claims with source URLs and confidence |
| Composite bubble-stress score | Computed from the above | Daily, equal-weighted z-score roll-up |

## Known gaps

- **Insider transactions are filing metadata only.** `fetch-insider-transactions.ts` records accession numbers and
  filing dates from the EDGAR Form 4 Atom feed, but `parseForm4Xml()` is a stub — it doesn't download and parse each
  filing's `primary_doc.xml` for transaction code, share count, and price per share. Until that's implemented,
  `insider_selling_z` is computed from a filing-*count* proxy and is stored for observability but **deliberately
  excluded** from the composite score weighting in `compute-composite-score.ts`.
- **Credit spread is a market-wide proxy, not data-center-specific.** No clean public series exists for data-center
  debt spreads specifically, so this tracks ICE BofA US High Yield OAS as a general risk-repricing signal. Flagged
  in the dashboard UI.
- **GPU lead times and enterprise NRR are LLM-researched, not API-sourced.** These come from a weekly Claude + web
  search call and are stored as structured claims (`claim`, `confidence`, `source_urls`) rather than hard numbers —
  treat them as directional context, not data.

## Setup

1. **Create a Neon project** and run the schema:
   ```sh
   psql "$DATABASE_URL" -f db/schema.sql
   ```
2. **Create a Netlify site** pointing at this repo (build command `npm run build`, publish dir `dist`, functions dir
   `netlify/functions` — already set in `netlify.toml`).
3. **Set environment variables** in Netlify (copy from `.env.example`):
   - `DATABASE_URL` — Neon pooled connection string
   - `ANTHROPIC_API_KEY` — for the qualitative-signals fetcher
   - `FRED_API_KEY` — free key from https://fred.stlouisfed.org/docs/api/api_key.html
   - `ALPHA_VANTAGE_KEY` — free key from https://www.alphavantage.co/support/#api-key
   - `SEC_USER_AGENT` — descriptive string with contact info, required by SEC EDGAR (e.g. `"Your Name you@example.com"`)
4. **Deploy.** Scheduled functions (`fetch-*.ts`, `compute-composite-score.ts`) register their cron schedules
   automatically on deploy — no separate cron setup needed.

## Local development

```sh
npm install
npm run functions:dev   # netlify dev — serves functions + frontend together
```

Scheduled functions can be invoked manually in dev by hitting their endpoint directly, e.g.
`curl http://localhost:8888/.netlify/functions/fetch-gpu-pricing`.

## Caveats

The composite score is an illustrative z-score roll-up, not a predictive model — it's clearly labeled as such in the
dashboard. All underlying series are linked to their sources; verify before acting on anything here.
