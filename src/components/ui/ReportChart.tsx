type ChartRow = { label: string; value: number };

const colors = ['bg-violet-500', 'bg-teal-500', 'bg-sky-500', 'bg-amber-500', 'bg-rose-500', 'bg-indigo-500', 'bg-emerald-500'];

/** A labelled horizontal chart for a single measure. Values remain readable without colour. */
export function ReportChart({ title, description, rows, unit = '', maximum }: {
  title: string; description?: string; rows: ChartRow[]; unit?: string; maximum?: number;
}) {
  const valid = rows.filter(row => Number.isFinite(row.value) && row.value >= 0);
  const max = Math.max(maximum || 0, ...valid.map(row => row.value), 1);
  return <figure className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <figcaption className="mb-4"><h3 className="font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}</figcaption>
    {valid.length ? <div className="space-y-3">{valid.map((row, index) => <div key={`${row.label}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
      <span className="text-sm font-medium text-slate-700">{row.label}</span><span className="text-sm font-semibold tabular-nums text-slate-900">{row.value.toLocaleString()}{unit}</span>
      <div aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${colors[index % colors.length]}`} style={{ width: `${row.value / max * 100}%` }}/></div>
    </div>)}</div> : <p className="text-sm text-slate-500">No data available for this chart.</p>}
  </figure>;
}
