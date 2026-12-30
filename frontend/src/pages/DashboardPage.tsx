import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  Flame,
  Timer,
  Sparkles,
  CheckSquare,
  CheckCircle2,
  Circle,
  ExternalLink,
  Clapperboard,
  Gamepad2,
  ShieldBan,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiFetch } from '../api/client';
import { DashboardData, DailyTask } from '../types';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { getKolkataToday } from '../utils/date';

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [weeklySeries, setWeeklySeries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const { showToast } = useToast();
  const { refreshUser } = useAuth();

  const loadDashboard = useCallback(async () => {
    try {
      const today = getKolkataToday();
      const [dash, analytics] = await Promise.all([
        apiFetch<DashboardData>(`/api/dashboard?date=${today}`),
        apiFetch(`/api/analytics?period=week`),
      ]);
      setData(dash);

      const series = (analytics?.productivity?.daily_series || []).map((d: any) => ({
        label: new Date(`${d.date}T00:00:00+05:30`).toLocaleDateString('en-IN', {
          weekday: 'short',
          timeZone: 'Asia/Kolkata',
        }),
        date: d.date,
        completion_pct: d.completion_pct,
        xp_earned: d.xp_earned,
      }));
      if (series.length === 0) {
        setWeeklySeries(
          ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label) => ({
            label,
            completion_pct: 0,
            xp_earned: 0,
          }))
        );
      } else {
        setWeeklySeries(series);
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const toggleTask = async (task: DailyTask) => {
    setTogglingId(task.id);
    try {
      await apiFetch(`/api/tasks/${task.id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !task.completed }),
      });
      await loadDashboard();
      await refreshUser();
      showToast(!task.completed ? `+${task.xp_reward} XP earned!` : 'Marked pending');
    } catch (err: any) {
      showToast(err.message || 'Failed to update task', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#2f7cf6] border-t-transparent" />
      </div>
    );
  }

  if (!data) return null;

  const openStudyTasks = data.tasks.filter((t) => t.group === 'study' && !t.completed);
  const habits = data.tasks.filter((t) => t.group === 'morning' || t.group === 'additional');

  return (
    <div className="space-y-6">
      {/* Top Row: 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="card p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Productivity Score
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-[#2f7cf6]">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-2">
            {data.completion_pct}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Weekly: {data.weekly_productivity_score}% · Monthly: {data.monthly_productivity_score}%
          </p>
        </div>

        <div className="card p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Study Streak
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/10 text-rose-400">
              <Flame className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {data.current_streak}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              days streak
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Longest streak: {data.longest_streak} days
          </p>
        </div>

        <div className="card p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Focus Time
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
              <Timer className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {data.study_hours_today}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              hours today
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {data.study_sessions_completed} study sessions completed
          </p>
        </div>

        <div className="card p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Daily XP & Level
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {data.today_xp}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              / {data.max_daily_xp} XP · Lvl {data.level_info.level}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {data.level_info.total_xp} total XP · {data.level_info.xp_to_next_level} to next
          </p>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        {/* Left: Weekly Performance Analytics */}
        <div className="xl:col-span-2 card p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Weekly Performance Analytics
            </h2>
            <Link
              to="/analytics"
              className="text-xs font-medium text-[#2f7cf6] hover:underline"
            >
              Full Analytics
            </Link>
          </div>
          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="weeklyBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2f7cf6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2f7cf6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.35} />
                <XAxis
                  dataKey="label"
                  stroke="#64748b"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  stroke="#64748b"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e293b',
                    borderRadius: 12,
                    color: '#f8fafc',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="completion_pct"
                  name="Completion %"
                  stroke="#2f7cf6"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#weeklyBlue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Open Tasks + Today's Habits */}
        <div className="space-y-5">
          {/* Today's Open Tasks */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-[#2f7cf6]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Today's Open Tasks
                </h3>
              </div>
              <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-blue-500/15 px-2 text-xs font-semibold text-[#2f7cf6]">
                {openStudyTasks.length}
              </span>
            </div>

            {openStudyTasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                All study sessions done for today!
              </p>
            ) : (
              <div className="space-y-2.5">
                {openStudyTasks.slice(0, 5).map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50/50 dark:bg-[#0f172a]/70 px-3 py-2.5"
                  >
                    <button
                      type="button"
                      disabled={togglingId === task.id}
                      onClick={() => toggleTask(task)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span className="h-4 w-4 rounded border border-slate-400 dark:border-slate-600 shrink-0" />
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {task.title.replace(/^Study Session \d+:\s*/, '')}
                      </span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        to="/study"
                        className="text-slate-400 hover:text-[#2f7cf6]"
                        title="Open Study Tracker"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          task.mandatory
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'bg-slate-500/15 text-slate-400'
                        }`}
                      >
                        {task.mandatory ? 'HIGH' : 'OPT'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Today's Habits */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Today's Habits
                </h3>
              </div>
              <Link to="/routine" className="text-xs text-slate-400 hover:text-[#2f7cf6]">
                View all
              </Link>
            </div>

            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {habits.map((habit) => (
                <button
                  key={habit.id}
                  type="button"
                  disabled={togglingId === habit.id}
                  onClick={() => toggleTask(habit)}
                  className="w-full flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50/50 dark:bg-[#0f172a]/70 px-3 py-2.5 text-left hover:border-[#2f7cf6]/40 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {habit.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-slate-400 dark:text-slate-600 shrink-0" />
                    )}
                    <span
                      className={`text-xs font-medium truncate ${
                        habit.completed
                          ? 'line-through text-slate-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {habit.title}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-violet-400 shrink-0">
                    +{habit.xp_reward} XP
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Bottom Status Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to="/movie-picker"
          className="card px-4 py-3 flex items-center gap-3 hover:border-[#2f7cf6]/40 transition"
        >
          <Clapperboard className="h-4 w-4 text-violet-400 shrink-0" />
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Movie Night:{' '}
            <strong className="text-slate-900 dark:text-white">
              {data.movie_night.weekend_selection
                ? data.movie_night.weekend_selection.movie_snapshot.title
                : data.movie_night.next_date}
            </strong>
          </span>
        </Link>

        <Link
          to="/entertainment"
          className="card px-4 py-3 flex items-center gap-3 hover:border-[#2f7cf6]/40 transition"
        >
          <Gamepad2 className="h-4 w-4 text-[#2f7cf6] shrink-0" />
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Gaming Left:{' '}
            <strong className="text-slate-900 dark:text-white">
              {data.gaming.remaining_minutes} min
            </strong>{' '}
            ({data.gaming.max_minutes}m max)
          </span>
        </Link>

        <Link
          to="/entertainment"
          className="card px-4 py-3 flex items-center gap-3 hover:border-[#2f7cf6]/40 transition"
        >
          <ShieldBan className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Donghua Restriction:{' '}
            <strong className="text-slate-900 dark:text-white">
              {data.donghua_restriction.days_remaining} days left
            </strong>
          </span>
        </Link>
      </div>
    </div>
  );
};
