import React, { useState } from 'react';
import { Save, Download } from 'lucide-react';
import { apiFetch, downloadCsv } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../components/Toast';

export const SettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const s = user?.settings;
  const [name, setName] = useState(user?.name || '');
  const [wakeTarget, setWakeTarget] = useState(s?.wake_up_target || '05:30');
  const [gamingWeekdayMax, setGamingWeekdayMax] = useState(s?.gaming_weekday_max_min ?? 45);
  const [gamingWeekendMax, setGamingWeekendMax] = useState(s?.gaming_weekend_max_min ?? 90);
  const [donghuaStart, setDonghuaStart] = useState(s?.donghua_start_date || '2027-01-01');
  const [donghuaEnd, setDonghuaEnd] = useState(s?.donghua_end_date || '2027-03-31');
  const [movieDay, setMovieDay] = useState<'Saturday' | 'Sunday'>(s?.movie_night_day || 'Saturday');
  const [timezone, setTimezone] = useState(s?.timezone || 'Asia/Kolkata');
  const [notifications, setNotifications] = useState(s?.notifications_enabled ?? true);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/auth/settings', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          wake_up_target: wakeTarget,
          gaming_weekday_max_min: Number(gamingWeekdayMax),
          gaming_weekend_max_min: Number(gamingWeekendMax),
          donghua_start_date: donghuaStart,
          donghua_end_date: donghuaEnd,
          movie_night_day: movieDay,
          theme,
          timezone,
          notifications_enabled: notifications,
        }),
      });
      await refreshUser();
      showToast('Settings saved!');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Customize your routines, limits, theme, and export personal data
        </p>
      </div>

      <form onSubmit={handleSave} className="card p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Display Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label">Daily Wake-Up Target</label>
            <input type="time" className="input" value={wakeTarget} onChange={(e) => setWakeTarget(e.target.value)} />
          </div>
          <div>
            <label className="label">Weekday Gaming Max (min)</label>
            <input type="number" className="input" value={gamingWeekdayMax} onChange={(e) => setGamingWeekdayMax(Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Weekend Gaming Max (min)</label>
            <input type="number" className="input" value={gamingWeekendMax} onChange={(e) => setGamingWeekendMax(Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Donghua Restriction Start</label>
            <input type="date" className="input" value={donghuaStart} onChange={(e) => setDonghuaStart(e.target.value)} />
          </div>
          <div>
            <label className="label">Donghua Restriction End</label>
            <input type="date" className="input" value={donghuaEnd} onChange={(e) => setDonghuaEnd(e.target.value)} />
          </div>
          <div>
            <label className="label">Preferred Movie Night Day</label>
            <select className="input" value={movieDay} onChange={(e) => setMovieDay(e.target.value as any)}>
              <option value="Saturday">Saturday</option>
              <option value="Sunday">Sunday</option>
            </select>
          </div>
          <div>
            <label className="label">Theme</label>
            <select className="input" value={theme} onChange={(e) => setTheme(e.target.value as any)}>
              <option value="dark">Dark Mode (Default)</option>
              <option value="light">Light Mode</option>
            </select>
          </div>
          <div>
            <label className="label">Timezone</label>
            <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={notifications} onChange={(e) => setNotifications(e.target.checked)} />
          Enable reminder notifications
        </label>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      <div className="card p-6 space-y-3">
        <h2 className="font-semibold text-base">Export Personal Productivity Records (CSV)</h2>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => downloadCsv('/api/export/daily-summaries', 'lifeos_2027_daily_summaries.csv')} className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" /> Daily Summaries
          </button>
          <button onClick={() => downloadCsv('/api/export/study-sessions', 'lifeos_2027_study_sessions.csv')} className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" /> Study Sessions
          </button>
          <button onClick={() => downloadCsv('/api/export/xp-transactions', 'lifeos_2027_xp_transactions.csv')} className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" /> XP Transactions
          </button>
          <button onClick={() => downloadCsv('/api/export/gaming-sessions', 'lifeos_2027_gaming_sessions.csv')} className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" /> Gaming History
          </button>
          <button onClick={() => downloadCsv('/api/movies/export/csv', 'lifeos_2027_movies.csv')} className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" /> Movie Collection
          </button>
        </div>
      </div>
    </div>
  );
};
