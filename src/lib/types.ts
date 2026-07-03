export type GpuPricingRow = {
  observation_date: string
  gpu_model: string
  provider: string
  price_per_hour: number
  sample_size: number | null
}

export type HyperscalerFinancialRow = {
  ticker: string
  fiscal_period: string
  period_end_date: string | null
  capex: number | null
  operating_cash_flow: number | null
  free_cash_flow: number | null
  capex_to_ocf_ratio: number | null
}

export type CreditSpreadRow = {
  observation_date: string
  value: number
}

export type MarketBreadthRow = {
  observation_date: string
  ai_basket_return: number
  sp500_return: number
  concentration_ratio: number
}

export type QualitativeSignalRow = {
  fetched_at: string
  category: string
  claim: string
  confidence: 'low' | 'medium' | 'high'
  source_urls: string[]
}

export type CompositeScoreRow = {
  observation_date: string
  gpu_pricing_z: number | null
  capex_ocf_z: number | null
  credit_spread_z: number | null
  market_breadth_z: number | null
  insider_selling_z: number | null
  composite_score: number
  notes: string | null
}

export type FetchLogRow = {
  source: string
  fetched_at: string
  status: 'success' | 'error'
  detail: string | null
}

export type DashboardData = {
  gpuPricing: GpuPricingRow[]
  hyperscalerFinancials: HyperscalerFinancialRow[]
  creditSpreads: CreditSpreadRow[]
  marketBreadth: MarketBreadthRow[]
  qualitativeSignals: QualitativeSignalRow[]
  compositeScores: CompositeScoreRow[]
  fetchLog: FetchLogRow[]
}
