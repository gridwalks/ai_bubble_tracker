import { CompositeScoreRow } from '../lib/types'

export default function CompositeScoreCard({ scores }: { scores: CompositeScoreRow[] }) {
  const latest = scores[scores.length - 1]

  if (!latest) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-400">
        No composite score yet — check back once the fetchers have run.
      </div>
    )
  }

  const score = latest.composite_score
  const label = score > 1 ? 'Elevated stress' : score < -1 ? 'Low stress' : 'Neutral'
  const color = score > 1 ? 'text-red-600' : score < -1 ? 'text-emerald-600' : 'text-gray-700'

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-400 font-semibold">Composite bubble-stress score</p>
          <p className={`text-4xl font-bold mt-1 ${color}`}>{score.toFixed(2)}</p>
          <p className="text-sm text-gray-500 mt-1">{label} · as of {latest.observation_date}</p>
        </div>
        <div className="text-right text-xs text-gray-400 max-w-xs">
          <p>Equal-weighted z-score roll-up across GPU pricing, hyperscaler capex/OCF, credit spreads, and market breadth.</p>
          <p className="mt-1 italic">Illustrative, not predictive. Always verify against source data.</p>
        </div>
      </div>
      {latest.notes && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-4">{latest.notes}</p>}
    </div>
  )
}
