import { useEffect, useState } from 'react'
import CompositeScoreCard from './components/CompositeScoreCard'
import MetricChart from './components/MetricChart'
import { DashboardData } from './lib/types'

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/.netlify/functions/api')
      .then(res => {
        if (!res.ok) throw new Error(`API returned ${res.status}`)
        return res.json()
      })
      .then(setData)
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load data'))
  }, [])

  if (error) {
    return <div className="max-w-lg mx-auto mt-20 text-center text-red-600 text-sm">{error}</div>
  }

  if (!data) {
    return <div className="max-w-lg mx-auto mt-20 text-center text-gray-400 text-sm">Loading…</div>
  }

  const gpuByModel = new Map<string, Record<string, unknown>[]>()
  for (const row of data.gpuPricing) {
    const series = gpuByModel.get(row.gpu_model) ?? []
    series.push({ observation_date: row.observation_date, price_per_hour: row.price_per_hour })
    gpuByModel.set(row.gpu_model, series)
  }

  const capexByTicker = new Map<string, Record<string, unknown>[]>()
  for (const row of data.hyperscalerFinancials) {
    const series = capexByTicker.get(row.ticker) ?? []
    series.push({ fiscal_period: row.fiscal_period, capex_to_ocf_ratio: row.capex_to_ocf_ratio })
    capexByTicker.set(row.ticker, series)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="border-b border-gray-200 bg-white px-6 py-5">
        <h1 className="text-xl font-semibold text-gray-900">AI Bubble Tracker</h1>
        <p className="text-xs text-gray-500 mt-1">
          Leading indicators across demand/unit-economics, infrastructure/capital, and hyperscaler financial health.
        </p>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-6">
        <CompositeScoreCard scores={data.compositeScores} />

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">GPU spot rental pricing</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {[...gpuByModel.entries()].map(([model, series]) => (
              <MetricChart
                key={model}
                title={`${model} — $/hr (vast.ai)`}
                data={series}
                dataKey="price_per_hour"
                valueFormatter={v => `$${v.toFixed(2)}`}
              />
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Hyperscaler capex / operating cash flow</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {[...capexByTicker.entries()].map(([ticker, series]) => (
              <MetricChart
                key={ticker}
                title={`${ticker} — capex / OCF ratio`}
                data={series}
                dataKey="capex_to_ocf_ratio"
                xKey="fiscal_period"
                color="#dc2626"
                valueFormatter={v => v.toFixed(2)}
              />
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Credit &amp; market breadth</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <MetricChart
              title="High-yield credit spread (proxy — ICE BofA HY OAS)"
              data={data.creditSpreads}
              dataKey="value"
              color="#0891b2"
              valueFormatter={v => `${v.toFixed(2)}%`}
            />
            <MetricChart
              title="AI basket vs. S&P 500 concentration"
              data={data.marketBreadth}
              dataKey="concentration_ratio"
              color="#7c3aed"
              valueFormatter={v => `${(v * 100).toFixed(2)}%`}
            />
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Qualitative signals</h2>
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {data.qualitativeSignals.length === 0 && (
              <p className="text-xs text-gray-400 p-4">No qualitative signals collected yet.</p>
            )}
            {data.qualitativeSignals.map((s, i) => (
              <div key={i} className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{s.category.replace(/_/g, ' ')}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    s.confidence === 'high' ? 'bg-emerald-100 text-emerald-700' :
                    s.confidence === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'
                  }`}>{s.confidence} confidence</span>
                  <span className="text-xs text-gray-400 ml-auto">{new Date(s.fetched_at).toLocaleDateString()}</span>
                </div>
                <p className="text-sm text-gray-800">{s.claim}</p>
                {s.source_urls.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {s.source_urls.map((url, j) => (
                      <a key={j} href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-600 hover:underline truncate max-w-xs">
                        {url}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Fetcher status</h2>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">Source</th>
                  <th className="text-left px-4 py-2 font-medium">Status</th>
                  <th className="text-left px-4 py-2 font-medium">Last run</th>
                  <th className="text-left px-4 py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.fetchLog.map((log, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 text-gray-700">{log.source}</td>
                    <td className="px-4 py-2">
                      <span className={log.status === 'success' ? 'text-emerald-600' : 'text-red-600'}>{log.status}</span>
                    </td>
                    <td className="px-4 py-2 text-gray-500">{new Date(log.fetched_at).toLocaleString()}</td>
                    <td className="px-4 py-2 text-gray-400 truncate max-w-xs">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-center text-xs text-gray-400 pb-6">
          Illustrative tracker, not financial advice. Verify all figures against primary sources.
        </p>
      </div>
    </div>
  )
}
