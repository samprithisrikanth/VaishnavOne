import { Loader } from '@/components/ui/Loader';
import { useRef, useState } from 'react';
import { api } from '@/lib/api';

type Row = { id: string; student_name: string; mentor_name: string };
export function HodYearAllocations({ revision }: { revision: number }) {
  const [year, setYear] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const select = async (value: number) => {
    const current = ++request.current;
    setYear(value); setLoading(true); setError(''); setRows([]);
    try {
      const result = await api.mentors.allocations(value);
      if (current === request.current) setRows(result.data || []);
    } catch (e) { if (current === request.current) setError(e instanceof Error ? e.message : 'Unable to load allocations.'); }
    finally { if (current === request.current) setLoading(false); }
  };
  return <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-4" data-revision={revision}>
    <h2 className="font-semibold text-violet-950">Department allocations</h2>
    <div className="flex flex-wrap gap-2">{['I', 'II', 'III'].map((label, i) => <button key={label} type="button"
      className={'rounded-lg border px-4 py-2 text-sm font-semibold ' + (year === i + 1 ? 'border-violet-700 bg-violet-700 text-white' : 'border-violet-200 bg-white text-violet-800')}
      onClick={() => void select(i + 1)}>Year {label}</button>)}</div>
    {!year && <p className="text-sm text-slate-500">Select a year to load students and mentors.</p>}
    {loading && <p role="status"><Loader /></p>}
    {error && <p role="alert" className="text-sm text-red-700">{error} <button onClick={() => void select(year)}>Retry</button></p>}
    {!loading && !error && year > 0 && (rows.length ? <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full text-left text-sm"><thead className="bg-violet-50"><tr><th className="p-3">Student</th><th className="p-3">Mentor</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id} className="border-t border-slate-100"><td className="p-3">{row.student_name || 'Name unavailable'}</td><td className="p-3">{row.mentor_name || 'Name unavailable'}</td></tr>)}</tbody>
      </table></div> : <p className="text-sm text-slate-500">No allocations for this year.</p>)}
  </section>;
}
