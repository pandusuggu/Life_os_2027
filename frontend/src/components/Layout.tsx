import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  CheckSquare,
  Flame,
  Timer,
  CalendarDays,
  Trophy,
  BarChart3,
  Layers,
  NotebookPen,
  ShieldBan,
  Clapperboard,
  Film,
  Briefcase,
  Settings,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Search,
  Bell,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch } from '../api/client';
import { getKolkataToday } from '../utils/date';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  { to: '/routine', label: 'Daily Routine', icon: CheckSquare },
  { to: '/study', label: 'Study Tracker', icon: Timer },
  { to: '/heatmap', label: 'Productivity Heatmap', icon: CalendarDays },
  { to: '/gamification', label: 'XP & Achievements', icon: Trophy },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/flashcards', label: 'Flashcards', icon: Layers },
  { to: '/journal', label: 'Daily Journal', icon: NotebookPen },
  { to: '/entertainment', label: 'Entertainment Control', icon: ShieldBan },
  { to: '/movie-picker', label: 'Weekend Movie Picker', icon: Clapperboard },
  { to: '/movies', label: 'My Movie Collection', icon: Film },
  { to: '/career', label: 'Career Development', icon: Briefcase },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    { id: string; title: string; subtitle: string; to: string; color: string }[]
  >([]);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const [dash, fc, career] = await Promise.all([
          apiFetch(`/api/dashboard?date=${getKolkataToday()}`),
          apiFetch('/api/flashcards'),
          apiFetch('/api/career'),
        ]);
        if (!active) return;
        const items: { id: string; title: string; subtitle: string; to: string; color: string }[] = [];

        if (dash?.pending_tasks_count > 0) {
          items.push({
            id: 'pending-tasks',
            title: `${dash.pending_tasks_count} task${dash.pending_tasks_count === 1 ? '' : 's'} left today`,
            subtitle: `${dash.completion_pct}% complete · ${dash.today_xp}/${dash.max_daily_xp} XP earned`,
            to: '/routine',
            color: 'bg-[#2f7cf6]',
          });
        }
        const pendingCards = fc?.weekly_stats?.pending_revisions || 0;
        if (pendingCards > 0) {
          items.push({
            id: 'pending-flashcards',
            title: `${pendingCards} flashcard batch${pendingCards === 1 ? '' : 'es'} to review`,
            subtitle: 'Keep active recall fresh',
            to: '/flashcards',
            color: 'bg-violet-500',
          });
        }
        const dueCareer = career?.reminders_due || [];
        dueCareer.forEach((r: any) => {
          items.push({
            id: `career-${r.id}`,
            title: `${r.platform}: ${r.title}`,
            subtitle: `Due ${r.next_reminder_date}`,
            to: '/career',
            color: 'bg-amber-500',
          });
        });
        setNotifications(items);
      } catch {
        // ignore transient fetch errors in header
      }
    })();
    return () => {
      active = false;
    };
  }, [user, location.pathname]);

  const currentPageTitle = useMemo(() => {
    const found = NAV_ITEMS.find((n) => n.to === location.pathname);
    return found ? found.label : 'Dashboard';
  }, [location.pathname]);

  const filteredNav = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return NAV_ITEMS;
    return NAV_ITEMS.filter((n) => n.label.toLowerCase().includes(q));
  }, [searchQuery]);

  const initials = useMemo(() => {
    const name = user?.name?.trim() || 'L';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
  }, [user?.name]);

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#0f172a]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 h-[72px] border-b border-slate-200 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2f7cf6] text-white font-bold text-lg shadow-md shadow-blue-600/25">
            L
          </div>
          <div className="leading-tight">
            <h1 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
              LifeOS 2027
            </h1>
            <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 mt-0.5">
              Productivity Planner
            </p>
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `group flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-all ${
                isActive
                  ? 'bg-[#2f7cf6] text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1a243a] dark:hover:text-slate-100'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </span>
                {isActive && <ChevronRight className="h-4 w-4 shrink-0 text-white/90" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom Profile + Sign Out */}
      <div className="border-t border-slate-200 dark:border-slate-800/80 p-4 space-y-3 shrink-0">
        {user && (
          <div className="flex items-center gap-3 px-1">
            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#2f7cf6] via-indigo-500 to-sky-400 flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {user.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          </div>
        )}

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2.5 text-sm font-medium text-rose-500 hover:bg-rose-500/20 dark:text-rose-400 transition"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0b1120]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 border-r border-slate-200 dark:border-slate-800/80 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-50 w-[264px] max-w-[82vw] border-r border-slate-200 dark:border-slate-800 h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (matches reference screenshot) */}
        <header className="sticky top-0 z-30 h-[72px] flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800/80 dark:bg-[#0f172a]/95 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {currentPageTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Search / Commands quick jump */}
            <div className="relative hidden md:block w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search / Commands..."
                className="w-full rounded-xl border border-slate-200 bg-slate-100/80 pl-10 pr-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-[#2f7cf6] focus:outline-none dark:border-slate-700/80 dark:bg-[#161f33] dark:text-slate-100 dark:placeholder-slate-400"
              />
              {searchOpen && (
                <div className="absolute right-0 mt-2 w-full rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#111827] shadow-xl py-1.5 z-50 max-h-72 overflow-y-auto">
                  {filteredNav.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-500">No matching pages</p>
                  ) : (
                    filteredNav.map(({ to, label, icon: Icon }) => (
                      <button
                        key={to}
                        type="button"
                        onMouseDown={() => {
                          navigate(to);
                          setSearchQuery('');
                          setSearchOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#1a243a]"
                      >
                        <Icon className="h-3.5 w-3.5 text-[#2f7cf6]" />
                        {label}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-600 hover:bg-slate-200 dark:border-slate-700/80 dark:bg-[#161f33] dark:text-slate-300 dark:hover:bg-[#1e2942] transition"
              title="Toggle light/dark mode"
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>

            {/* Notifications dropdown */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-600 hover:bg-slate-200 dark:border-slate-700/80 dark:bg-[#161f33] dark:text-slate-300 dark:hover:bg-[#1e2942] transition"
                title="Notifications"
              >
                <Bell className="h-[18px] w-[18px]" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white dark:border-slate-700/80 dark:bg-[#111827] shadow-2xl z-50 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Notifications
                      </h3>
                      <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-[#2f7cf6]">
                        {notifications.length} active
                      </span>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-slate-500">
                          You're all caught up! No pending reminders.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(n.to);
                            }}
                            className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-[#1a243a] transition"
                          >
                            <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${n.color}`} />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {n.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {n.subtitle}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile avatar */}
            <button
              onClick={() => navigate('/settings')}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2f7cf6] via-indigo-500 to-sky-400 text-white text-xs font-bold shadow-sm hover:opacity-90 transition shrink-0"
              title={`${user?.name || 'Profile'} — Level ${user?.level_info?.level || 1} (${user?.level_info?.total_xp || 0} XP)`}
            >
              {initials}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
};
