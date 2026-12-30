import React, { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { TrendingUp, Flame, Zap, BookOpen } from 'lucide-react';
import { apiFetch } from '../api/client';
import { StatCard } from '../components/StatCard';
import { useToast } from '../components/Toast';

const PIE_COLORS = ['#8b5cf6', '#10b981', '#3b82f6', '#f59e0b'];

export const AnalyticsPage: React.FC = () => {
  const [period, setPeriod] = useState<'week' | 'month' | 'year' | 'custom'>('month');
  const [startDate, setStartDate] = useState('2027-01-01');
  const [endDate, setEndDate] = useState('2027-01-31');
  const [data, setData] = useState<any>(null);
  const { showToast } = useToast();

  const load = useCallback(async () => {
    const params = new URLSearchParams({ period });
    if (period === 'custom') {
      params.set('start_date', startDate);
      params.set('end_date', endDate);
    }
    try {
      const res = await apiFetch(`/api/analytics?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [period, startDate, endDate, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <div className="card h-96 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Productivity & Learning Analytics</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Range: {data.range.start_date} to {data.range.end_date}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['week', 'month', 'year', 'custom'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize border transition ${
                period === p
                  ? 'border-violet-500 bg-violet-600 text-white'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {period === 'custom' && (
        <div className="card p-3 flex flex-wrap items-center gap-3">
          <input type="date" className="input w-auto" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <span className="text-xs text-slate-500">to</span>
          <input type="date" className="input w-auto" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          <button onClick={load} className="btn-primary py-1.5 text-xs">Apply</button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Avg Daily Productivity" value={`${data.productivity.average_daily_productivity}%`} icon={TrendingUp} accent="green" />
        <StatCard label="Total XP Earned" value={data.productivity.total_xp} icon={Zap} accent="purple" />
        <StatCard label="Longest Streak" value={`${data.productivity.longest_streak} d`} icon={Flame} accent="amber" />
        <StatCard label="DSA Solved" value={`${data.learning.dsa_problems_solved}`} subtext={`GenAI: ${data.learning.genai_hours}h · GATE: ${data.learning.gate_hours}h`} icon={BookOpen} accent="blue" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-semibold text-sm mb-3">Daily XP Trend</h2>
          <div className="h-64">
            {data.productivity.daily_series.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.productivity.daily_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                  <Line type="monotone" dataKey="xp_earned" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500 text-center pt-20">No data recorded in this range yet.</p>
            )}
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-sm mb-3">Study Distribution by Category (Hours)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.learning.study_distribution} dataKey="hours" nameKey="category" cx="50%" cy="50%" outerRadius={85} label>
                  {data.learning.study_distribution.map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-sm mb-3">Habit Consistency (%)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.habits}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="habit" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                <Bar dataKey="consistency" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-sm mb-3">Entertainment Summary</h2>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="rounded-lg bg-slate-100 dark:bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Gaming Total</p>
              <p className="text-lg font-bold text-blue-500">{data.entertainment.total_gaming_minutes} min</p>
            </div>
            <div className="rounded-lg bg-slate-100 dark:bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Movie Nights Done</p>
              <p className="text-lg font-bold text-violet-500">{data.entertainment.movie_nights_completed}</p>
            </div>
            <div className="rounded-lg bg-slate-100 dark:bg-slate-800/60 p-3 col-span-2">
              <p className="text-xs text-slate-500">Donghua Restriction Adherence</p>
              <p className="text-lg font-bold text-emerald-500">
                {data.entertainment.donghua_days_respected} days ({data.entertainment.donghua_adherence_pct}%)
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
