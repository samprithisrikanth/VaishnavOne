export type SectionOption<T extends string> = { id: T; label: string };

const tones = [
  'border-violet-200 bg-violet-50 text-violet-900',
  'border-sky-200 bg-sky-50 text-sky-900',
  'border-emerald-200 bg-emerald-50 text-emerald-900',
  'border-amber-200 bg-amber-50 text-amber-900',
  'border-rose-200 bg-rose-50 text-rose-900',
  'border-teal-200 bg-teal-50 text-teal-900',
];

export function SectionSelector<T extends string>({ options, value, onChange }: {
  options: SectionOption<T>[]; value: T; onChange: (value: T) => void;
}) {
  return <div className="space-y-4">
    <nav aria-label="Dashboard sections" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {options.map(({ id, label }, index) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
        className={`min-h-14 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${tones[index % tones.length]} ${value === id ? 'ring-2 ring-violet-500 ring-offset-2' : 'hover:shadow-sm'}`}>
        {label}
      </button>)}
    </nav>
    <div className="border-t border-slate-200" />
  </div>;
}
