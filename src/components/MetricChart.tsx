import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

export default function MetricChart({
  title,
  data,
  dataKey,
  xKey = 'observation_date',
  color = '#4f46e5',
  valueFormatter,
}: {
  title: string
  data: Record<string, unknown>[]
  dataKey: string
  xKey?: string
  color?: string
  valueFormatter?: (v: number) => string
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-2">{title}</h3>
      {data.length === 0 ? (
        <p className="text-xs text-gray-400 py-8 text-center">No data yet</p>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey={xKey} tick={{ fontSize: 10 }} minTickGap={30} />
            <YAxis tick={{ fontSize: 10 }} width={50} />
            <Tooltip
              formatter={(v: number) => (valueFormatter ? valueFormatter(v) : v)}
              contentStyle={{ fontSize: 12 }}
            />
            <Line type="monotone" dataKey={dataKey} stroke={color} dot={false} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
