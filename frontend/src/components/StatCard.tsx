import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  accent?: 'purple' | 'green' | 'blue' | 'amber' | 'rose';
}

const ACCENT_MAP = {
  purple: 'bg-violet-500/10 text-violet-500 dark:text-violet-400',
  green: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'purple',
}) => (
  <div className="card p-4 flex items-start justify-between gap-3">
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
      {subtext && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">{subtext}</p>}
    </div>
    {Icon && (
      <div className={`rounded-lg p-2.5 shrink-0 ${ACCENT_MAP[accent]}`}>
        <Icon className="h-4 w-4" />
      </div>
    )}
  </div>
);
