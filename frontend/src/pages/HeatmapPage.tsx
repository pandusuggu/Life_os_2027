import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Flame, Trophy, TrendingUp, Star } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiFetch } from '../api/client';
import { HeatmapDay } from '../types';
import { HeatmapGrid } from '../components/HeatmapGrid';
import { StatCard } from '../components/StatCard';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

const CATEGORIES = [
  { key: 'all', label: 'All Activities' },
  { key: 'dsa', label: 'DSA' },
  { key: 'genai', label: 'GenAI Testing' },
  { key: 'gate', label: 'GATE' },
  { key: 'fitness', label: 'Fitness' },
  { key: 'meditation', label: 'Meditation' },
  { key: 'flashcards', label: 'Flashcards' },
  { key: 'personal', label: 'Personal Habits' },
];

export const HeatmapPage: React.FC = () => {
  const [year, setYear] = useState(2027);
  const [category, setCategory] = useState('all');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<any>(null);
  const { showToast } = useToast();

  const loadHeatmap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/heatmap?year=${year}&category=${category}`);
      setData(res);
    } catch (err: any) {
      showToast(err.message || 'Failed to load heatmap', 'error');
    } finally {
      setLoading(false);
    }
  }, [year, category, showToast]);

  useEffect(() => {
    loadHeatmap();
  }, [loadHeatmap]);

  const openDayDetail = async (day: HeatmapDay) => {
    try {
      const detail = await apiFetch(`/api/heatmap/day/${day.date}`);
      setSelectedDay({ day, detail });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Productivity Heatmap</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Full {year} GitHub-style calendar powered strictly by real database records
          </p>
        </div>
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="input w-auto"
        >
          <option value={2026}>2026</option>
          <option value={2027}>2027</option>
          <option value={2028}>2028</option>
        </select>
      </div>

      {/* Category filters */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            onClick={() => setCategory(c.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition border ${
              category === c.key
                ? 'border-violet-500 bg-violet-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* KPI stats */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard label="Total Active Days" value={data.stats.total_active_days} icon={CalendarDays} accent="green" />
          <StatCard label="Current Streak" value={`${data.stats.current_streak} d`} icon={Flame} accent="amber" />
          <StatCard label="Longest Streak" value={`${data.stats.longest_streak} d`} icon={Trophy} accent="purple" />
          <StatCard label="Average Completion" value={`${data.stats.average_completion_pct}%`} icon={TrendingUp} accent="blue" />
          <StatCard
            label="Best Day"
            value={data.stats.best_day ? `${data.stats.best_day.completion_pct}%` : '—'}
            subtext={data.stats.best_day?.date || 'No activity yet'}
            icon={Star}
            accent="green"
          />
        </div>
      )}

      {/* Heatmap card */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-base">{year} Contribution Calendar</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click any date to inspect detailed activity
          </span>
        </div>
        {loading ? (
          <div className="h-44 animate-pulse bg-slate-100 dark:bg-slate-800/50 rounded-lg" />
        ) : (
          <HeatmapGrid days={data?.days || []} onDayClick={openDayDetail} />
        )}
      </div>

      {/* Monthly activity comparison */}
      {data && (
        <div className="card p-5">
          <h2 className="font-semibold text-base mb-4">Monthly Activity Comparison ({year})</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly_comparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} domain={[0, 100]} unit="%" />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8, color: '#f8fafc' }}
                />
                <Bar dataKey="avg_completion_pct" name="Avg Completion %" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Day detail modal */}
      <Modal
        open={!!selectedDay}
        onClose={() => setSelectedDay(null)}
        title={`Activity Details — ${selectedDay?.day?.date || ''}`}
        maxWidth="max-w-xl"
      >
        {selectedDay && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg bg-slate-100 dark:bg-slate-800/60 p-3">
                <p className="text-xs text-slate-500">Completion</p>
                <p className="text-lg font-bold text-emerald-500">{selectedDay.day.completion_pct}%</p>
              </div>
              <div className="rounded-lg bg-slate-100 dark:bg-slate-800/60 p-3">
                <p className="text-xs text-slate-500">XP Earned</p>
                <p className="text-lg font-bold text-violet-500">{selectedDay.day.xp_earned}</p>
              </div>
              <div className="rounded-lg bg-slate-100 dark:bg-slate-800/60 p-3">
                <p className="text-xs text-slate-500">Study Hours</p>
                <p className="text-lg font-bold text-blue-500">{selectedDay.day.study_hours} h</p>
              </div>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Tasks</h4>
              {selectedDay.detail.tasks.length === 0 ? (
                <p className="text-xs text-slate-500">No tasks recorded on this date.</p>
              ) : (
                <ul className="space-y-1.5 max-h-56 overflow-y-auto">
                  {selectedDay.detail.tasks.map((t: any) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between rounded border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs"
                    >
                      <span className={t.completed ? 'text-emerald-500 font-medium' : 'text-slate-500'}>
                        {t.completed ? '✓ ' : '○ '}
                        {t.title}
                      </span>
                      <span className="text-violet-400">+{t.xp_reward} XP</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {selectedDay.detail.journal && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <h4 className="font-semibold text-xs mb-1">Journal Reflection</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {selectedDay.detail.journal.personal_reflection || selectedDay.detail.journal.concepts_learned || '—'}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
