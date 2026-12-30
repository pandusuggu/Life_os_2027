import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Flame,
  Zap,
  Lock,
  CheckCircle2,
  Sparkles,
  Sunrise,
  BookOpen,
  Code2,
  GraduationCap,
  Dumbbell,
  Brain,
  Layers,
  ShieldBan,
  ArrowRight,
  CalendarCheck,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { Achievement, LevelInfo, StreakRecord, XpTransaction } from '../types';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

const STREAK_META: Record<
  string,
  {
    icon: React.FC<{ className?: string }>;
    ring: string;
    bg: string;
    text: string;
    borderHover: string;
    route: string;
    cta: string;
    tip: string;
  }
> = {
  wake_up: {
    icon: Sunrise,
    ring: '#f59e0b',
    bg: 'bg-amber-500/10',
    text: 'text-amber-400',
    borderHover: 'hover:border-amber-500/40',
    route: '/routine',
    cta: 'Go to Daily Routine',
    tip: 'Consistent wake-up time anchors your entire day.',
  },
  daily_study: {
    icon: BookOpen,
    ring: '#2f7cf6',
    bg: 'bg-blue-500/10',
    text: 'text-[#2f7cf6]',
    borderHover: 'hover:border-blue-500/40',
    route: '/study',
    cta: 'Open Study Tracker',
    tip: 'Complete at least 4 mandatory study sessions daily.',
  },
  dsa: {
    icon: Code2,
    ring: '#8b5cf6',
    bg: 'bg-violet-500/10',
    text: 'text-violet-400',
    borderHover: 'hover:border-violet-500/40',
    route: '/study',
    cta: 'Practice DSA',
    tip: 'Solve problems steadily across core topics.',
  },
  genai: {
    icon: Sparkles,
    ring: '#06b6d4',
    bg: 'bg-cyan-500/10',
    text: 'text-cyan-400',
    borderHover: 'hover:border-cyan-500/40',
    route: '/study',
    cta: 'Continue GenAI Testing',
    tip: 'Primary career priority — 2 focused sessions daily.',
  },
  gate: {
    icon: GraduationCap,
    ring: '#6366f1',
    bg: 'bg-indigo-500/10',
    text: 'text-indigo-400',
    borderHover: 'hover:border-indigo-500/40',
    route: '/study',
    cta: 'Open GATE Tracker',
    tip: 'Secondary priority — keep steady PYQ momentum.',
  },
  exercise: {
    icon: Dumbbell,
    ring: '#10b981',
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-400',
    borderHover: 'hover:border-emerald-500/40',
    route: '/routine',
    cta: 'Log Morning Workout',
    tip: '20 pushups + 1 min plank daily builds grit.',
  },
  meditation: {
    icon: Brain,
    ring: '#ec4899',
    bg: 'bg-pink-500/10',
    text: 'text-pink-400',
    borderHover: 'hover:border-pink-500/40',
    route: '/routine',
    cta: 'Track Meditation',
    tip: '15 minutes of mindful breathing sharpens focus.',
  },
  flashcards: {
    icon: Layers,
    ring: '#f97316',
    bg: 'bg-orange-500/10',
    text: 'text-orange-400',
    borderHover: 'hover:border-orange-500/40',
    route: '/flashcards',
    cta: 'Generate Flashcards',
    tip: 'Active recall locks in what you learned today.',
  },
  donghua_restriction: {
    icon: ShieldBan,
    ring: '#f43f5e',
    bg: 'bg-rose-500/10',
    text: 'text-rose-400',
    borderHover: 'hover:border-rose-500/40',
    route: '/entertainment',
    cta: 'Check Restriction',
    tip: 'Protect your 3-month focus sprint.',
  },
};

const ConsistencyRing: React.FC<{ pct: number; color: string; size?: number }> = ({
  pct,
  color,
  size = 56,
}) => {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-200 dark:text-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-slate-800 dark:text-slate-100">
        {Math.round(clamped)}%
      </span>
    </div>
  );
};

export const GamificationPage: React.FC = () => {
  const [data, setData] = useState<{
    level_info: LevelInfo;
    max_daily_xp: number;
    achievements: Achievement[];
    streaks: StreakRecord[];
    transactions: XpTransaction[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [streakFilter, setStreakFilter] = useState<'all' | 'active' | 'zero'>('all');
  const [selectedStreak, setSelectedStreak] = useState<StreakRecord | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch('/api/gamification/overview');
        setData(res);
      } catch (err: any) {
        showToast(err.message || 'Failed to load gamification data', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [showToast]);

  if (loading || !data) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#2f7cf6] border-t-transparent" />
      </div>
    );
  }

  const unlockedCount = data.achievements.filter((a) => a.unlocked).length;
  const activeStreaksCount = data.streaks.filter((s) => s.current_streak > 0).length;
  const filteredStreaks = data.streaks.filter((s) => {
    if (streakFilter === 'active') return s.current_streak > 0;
    if (streakFilter === 'zero') return s.current_streak === 0;
    return true;
  });

  const selMeta = selectedStreak
    ? STREAK_META[selectedStreak.key] || STREAK_META.daily_study
    : null;

  return (
    <div className="space-y-7">
      {/* Level banner */}
      <div className="card p-6 bg-gradient-to-r from-[#2f7cf6]/10 via-[#111827] to-emerald-500/10 border-blue-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-[#2f7cf6] flex items-center justify-center text-white text-2xl font-bold shadow-lg shadow-blue-600/30">
              {data.level_info.level}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2f7cf6]">
                Current Level
              </p>
              <h2 className="text-2xl font-bold">Level {data.level_info.level}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {data.level_info.total_xp} total XP · {data.level_info.xp_to_next_level} XP to Level{' '}
                {data.level_info.level + 1} · Max {data.max_daily_xp} XP/day
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-sm font-semibold flex items-center gap-1.5 sm:justify-end">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              {unlockedCount} / {data.achievements.length} Achievements
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {activeStreaksCount} / {data.streaks.length} Active Streaks
            </p>
          </div>
        </div>
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2f7cf6] to-emerald-400 transition-all duration-500"
            style={{ width: `${data.level_info.progress_pct}%` }}
          />
        </div>
      </div>

      {/* Independent Streaks (Interactive Redesign) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" /> Independent Streak Tracking
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any card to inspect details & jump straight to its tracker
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-1 gap-1 self-start">
            {(
              [
                ['all', `All (${data.streaks.length})`],
                ['active', `Active (${activeStreaksCount})`],
                ['zero', `Start Today (${data.streaks.length - activeStreaksCount})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStreakFilter(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  streakFilter === k
                    ? 'bg-[#2f7cf6] text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredStreaks.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">
            No streaks in this filter yet — keep showing up daily!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStreaks.map((s) => {
              const meta = STREAK_META[s.key] || STREAK_META.daily_study;
              const Icon = meta.icon;
              const isActive = s.current_streak > 0;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSelectedStreak(s)}
                  className={`group card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${meta.borderHover}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${meta.bg} ${meta.text}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {s.label}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {isActive ? 'Streak active' : 'Ready to start'}
                        </p>
                      </div>
                    </div>
                    <ConsistencyRing pct={s.monthly_consistency} color={meta.ring} size={52} />
                  </div>

                  <div className="mt-5 flex items-end justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {s.current_streak}
                      </span>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        day{s.current_streak === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        Best <strong className="text-slate-800 dark:text-slate-200">{s.longest_streak}d</strong>
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span>
                        Missed <strong className="text-slate-800 dark:text-slate-200">{s.missed_days}</strong>
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Achievements */}
      <section className="space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" /> Achievements
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.achievements.map((a) => {
            const pct = Math.min(100, Math.round((a.progress / a.target) * 100));
            return (
              <div
                key={a.code}
                className={`card p-4 transition ${
                  a.unlocked ? 'border-emerald-500/40 bg-emerald-500/5' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-sm flex items-center gap-1.5">
                      {a.unlocked ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Lock className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      {a.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {a.description}
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-500">
                      {a.progress} / {a.target}
                    </span>
                    <span className={a.unlocked ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                      {a.unlocked ? `Unlocked ${a.unlocked_at || ''}` : `${pct}%`}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${a.unlocked ? 'bg-emerald-500' : 'bg-[#2f7cf6]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent XP Ledger */}
      <section className="card p-5">
        <h2 className="font-bold text-base mb-3 flex items-center gap-2">
          <Zap className="h-4 w-4 text-[#2f7cf6]" /> Recent XP Transactions
        </h2>
        {data.transactions.length === 0 ? (
          <p className="text-sm text-slate-500">
            No XP earned yet. Complete your first daily task to start earning XP!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Description</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 text-right">XP</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="border-b border-slate-100 dark:border-slate-800/50 last:border-0"
                  >
                    <td className="py-2 pr-3 text-xs text-slate-500 whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-2 pr-3">{tx.description}</td>
                    <td className="py-2 pr-3 text-xs capitalize text-slate-500">{tx.category}</td>
                    <td className="py-2 text-right font-semibold text-emerald-400">
                      +{tx.amount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Streak Detail Modal */}
      <Modal
        open={!!selectedStreak && !!selMeta}
        onClose={() => setSelectedStreak(null)}
        title={selectedStreak?.label || ''}
        maxWidth="max-w-md"
      >
        {selectedStreak && selMeta && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-xl bg-slate-100/80 dark:bg-[#0f172a] p-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Current Streak</p>
                <p className="text-4xl font-bold mt-1">
                  {selectedStreak.current_streak}{' '}
                  <span className="text-sm font-medium text-slate-500">days</span>
                </p>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <CalendarCheck className="h-3.5 w-3.5" />
                  Last active: {selectedStreak.last_active_date || 'Not yet'}
                </p>
              </div>
              <ConsistencyRing
                pct={selectedStreak.monthly_consistency}
                color={selMeta.ring}
                size={76}
              />
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] text-slate-500">Longest</p>
                <p className="text-lg font-bold mt-0.5">{selectedStreak.longest_streak}d</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] text-slate-500">Active Days</p>
                <p className="text-lg font-bold mt-0.5">{selectedStreak.total_active_days}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] text-slate-500">Missed</p>
                <p className="text-lg font-bold mt-0.5">{selectedStreak.missed_days}</p>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">{selMeta.tip}</p>

            <Link
              to={selMeta.route}
              onClick={() => setSelectedStreak(null)}
              className="btn-primary w-full"
            >
              {selMeta.cta} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </Modal>
    </div>
  );
};
