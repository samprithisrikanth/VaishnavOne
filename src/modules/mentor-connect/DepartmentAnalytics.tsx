import { Loader } from '@/components/ui/Loader';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { ReportChart } from '@/components/ui/ReportChart';

type Department = { department_id: string; department_name: string; mentees: number; mentors: number; meetings: number; attendance_percent: number | null; pending_followups: number };

export function DepartmentAnalytics() {
  const [rows, setRows] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const result = await api.mentors.progress('summary=1'); setRows(result.data.department_analytics || []); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load analytics.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-4">
    <header className="flex items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-violet-950">Department-wise analytics</h2>
        <p className="text-sm text-slate-600">College mentoring activity by department.</p></div>
      <button className="rounded-lg border border-violet-200 px-3 py-2 text-sm text-violet-800" onClick={() => void load()}>Refresh</button>
    </header>
    {loading && <p role="status"><Loader /></p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {!loading && !error && rows.length > 0 && <div className="grid gap-3 lg:grid-cols-2">
      <ReportChart title="Meetings by department" rows={rows.map(d => ({ label: d.department_name, value: d.meetings }))}/>
      <ReportChart title="Attendance by department" description="Present among recorded present and absent entries." unit="%" maximum={100} rows={rows.filter(d => d.attendance_percent != null).map(d => ({ label: d.department_name, value: d.attendance_percent! }))}/>
    </div>}
    {!loading && !error && (rows.length ? <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead className="bg-violet-50 text-violet-950"><tr>{['Department','Mentees','Mentors','Meetings','Attendance','Follow-ups'].map(h => <th className="p-3" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(d => <tr className="border-t border-slate-100" key={d.department_id}>
          <td className="p-3 font-medium">{d.department_name}</td><td className="p-3">{d.mentees}</td><td className="p-3">{d.mentors}</td>
          <td className="p-3">{d.meetings}</td><td className="p-3">{d.attendance_percent == null ? '—' : d.attendance_percent + '%'}</td><td className="p-3">{d.pending_followups}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="text-sm text-slate-500">No department mentoring activity recorded.</p>)}
  </section>;
}
