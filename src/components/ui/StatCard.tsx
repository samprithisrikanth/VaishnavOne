import type { LucideIcon } from 'lucide-react';

export function StatCard({
  label,
  value,
  icon: Icon,
  trend,
  color = 'navy',
  subtitle,
  iconColor,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  trend?: { value: string; positive: boolean };
  color?: 'navy' | 'teal' | 'sky' | 'amber' | 'rose' | 'emerald';
  subtitle?: string;
  iconColor?: string;
}) {
  const colorMap: Record<string, string> = {
    navy:    'bg-brand-50 text-brand-600',
    teal:    'bg-teal-50 text-teal-600',
    sky:     'bg-sky-50 text-sky-600',
    amber:   'bg-amber-50 text-amber-600',
    rose:    'bg-rose-50 text-rose-600',
    emerald: 'bg-emerald-50 text-emerald-600',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-brand-200 transition-all duration-200">
      <div className="flex items-start justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${colorMap[color]}`}>
          <Icon className={`h-5 w-5 ${iconColor ?? ''}`} strokeWidth={2} />
        </div>
      </div>
      <p className="text-3xl font-bold text-slate-900 mt-2 leading-none">{value}</p>
      {subtitle && <p className="text-xs text-slate-400 mt-1">{subtitle}</p>}
      {trend && (
        <p className={`text-xs font-medium mt-2 ${trend.positive ? 'text-emerald-600' : 'text-rose-600'}`}>
          {trend.positive ? '▲' : '▼'} {trend.value}
        </p>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
      <div className="border-l-4 border-brand-500 pl-4">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between">
      <div>
        <p className="text-base font-semibold text-slate-900">{title}</p>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
