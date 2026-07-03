-- AI Bubble Tracker schema (Neon Postgres)
-- Run this once against a fresh Neon database:
--   psql "$DATABASE_URL" -f db/schema.sql

create table if not exists gpu_pricing (
  id             bigserial primary key,
  fetched_at     timestamptz not null default now(),
  observation_date date not null,
  gpu_model      text not null,          -- 'H100', 'B200', etc.
  provider       text not null default 'vast.ai',
  price_per_hour numeric not null,
  currency       text not null default 'USD',
  sample_size    int,                    -- number of listings averaged
  source_url     text,
  unique (observation_date, gpu_model, provider)
);

create table if not exists hyperscaler_financials (
  id                  bigserial primary key,
  fetched_at          timestamptz not null default now(),
  ticker              text not null,     -- MSFT, GOOGL, AMZN, META, ORCL
  fiscal_period        text not null,     -- e.g. 'FY2026Q2'
  period_end_date      date,
  filed_at             date,
  capex                numeric,
  operating_cash_flow  numeric,
  free_cash_flow       numeric,
  capex_to_ocf_ratio   numeric,
  source_url            text,
  unique (ticker, fiscal_period)
);

-- Form 4 filing metadata. transaction_code/shares/price/value stay NULL until
-- parseForm4Xml() is implemented — see README "Known gaps".
create table if not exists insider_transactions (
  id                 bigserial primary key,
  fetched_at         timestamptz not null default now(),
  ticker             text not null,
  filer_name         text,
  filing_date        date not null,
  form_type          text not null default '4',
  accession_number   text not null unique,
  transaction_code   text,               -- S, P, A, ... (requires XML parse)
  shares             numeric,            -- requires XML parse
  price_per_share    numeric,            -- requires XML parse
  transaction_value  numeric,            -- requires XML parse
  is_parsed          boolean not null default false,
  source_url         text
);

create table if not exists credit_spreads (
  id               bigserial primary key,
  fetched_at       timestamptz not null default now(),
  series_id        text not null,        -- FRED series id, e.g. BAMLH0A0HYM2
  observation_date date not null,
  value            numeric,
  unique (series_id, observation_date)
);

create table if not exists market_breadth (
  id                  bigserial primary key,
  fetched_at          timestamptz not null default now(),
  observation_date    date not null unique,
  ai_basket_return     numeric,          -- avg daily return of AI basket
  sp500_return         numeric,
  concentration_ratio  numeric,          -- AI basket contribution to index return
  tickers              text[]            -- basket composition used for this observation
);

create table if not exists qualitative_signals (
  id             bigserial primary key,
  fetched_at     timestamptz not null default now(),
  category       text not null,          -- 'gpu_lead_times' | 'enterprise_nrr'
  claim          text not null,
  confidence     text not null check (confidence in ('low', 'medium', 'high')),
  source_urls    text[] not null default '{}',
  raw_response   jsonb
);

create table if not exists composite_scores (
  id                  bigserial primary key,
  computed_at         timestamptz not null default now(),
  observation_date    date not null unique,
  gpu_pricing_z       numeric,
  capex_ocf_z         numeric,
  credit_spread_z     numeric,
  market_breadth_z    numeric,
  insider_selling_z   numeric,
  composite_score     numeric not null,
  components          jsonb not null,
  notes               text
);

create table if not exists fetch_log (
  id          bigserial primary key,
  source      text not null,             -- 'gpu_pricing', 'hyperscaler_financials', etc.
  fetched_at  timestamptz not null default now(),
  status      text not null check (status in ('success', 'error')),
  detail      text
);

create index if not exists idx_gpu_pricing_date on gpu_pricing (observation_date);
create index if not exists idx_credit_spreads_date on credit_spreads (observation_date);
create index if not exists idx_market_breadth_date on market_breadth (observation_date);
create index if not exists idx_composite_scores_date on composite_scores (observation_date);
create index if not exists idx_insider_txn_filing_date on insider_transactions (filing_date);
create index if not exists idx_fetch_log_source on fetch_log (source, fetched_at desc);
