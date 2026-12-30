import React, { useCallback, useEffect, useState } from 'react';
import { ShieldBan, Gamepad2, Play, Pause, Square, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiFetch } from '../api/client';
import { formatSeconds, getKolkataToday } from '../utils/date';
import { useToast } from '../components/Toast';

export const EntertainmentPage: React.FC = () => {
  const [donghua, setDonghua] = useState<any>(null);
  const [gaming, setGaming] = useState<any>(null);
  const [endDateEdit, setEndDateEdit] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [manualMin, setManualMin] = useState(30);
  const { showToast } = useToast();

  const loadAll = useCallback(async () => {
    try {
      const [d, g] = await Promise.all([
        apiFetch('/api/entertainment/donghua'),
        apiFetch('/api/entertainment/gaming'),
      ]);
      setDonghua(d);
      setEndDateEdit(d.end_date || '2027-03-31');
      setGaming(g);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const active = gaming?.active_session;
    if (!active) {
      setElapsedSec(0);
      return;
    }
    const calc = () => {
      let total = active.accumulated_seconds || 0;
      if (active.status === 'running' && active.last_resumed_at) {
        total += Math.max(0, Math.floor((Date.now() - new Date(active.last_resumed_at).getTime()) / 1000));
      }
      return total;
    };
    setElapsedSec(calc());
    if (active.status !== 'running') return;
    const id = setInterval(() => setElapsedSec(calc()), 1000);
    return () => clearInterval(id);
  }, [gaming?.active_session]);

  const saveEndDate = async () => {
    try {
      await apiFetch('/api/entertainment/donghua', {
        method: 'PUT',
        body: JSON.stringify({ end_date: endDateEdit }),
      });
      await loadAll();
      showToast('Restriction end date updated');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const checkInDonghua = async (respected: boolean) => {
    try {
      await apiFetch('/api/entertainment/donghua/check-in', {
        method: 'POST',
        body: JSON.stringify({ date: getKolkataToday(), respected }),
      });
      await loadAll();
      showToast(respected ? 'Respected restriction today (+10 XP)!' : 'Check-in removed');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const gamingAction = async (action: 'start' | 'pause' | 'resume' | 'stop') => {
    try {
      if (action === 'start') {
        await apiFetch('/api/entertainment/gaming/start', { method: 'POST' });
      } else if (gaming?.active_session) {
        await apiFetch(`/api/entertainment/gaming/${gaming.active_session.id}/${action}`, { method: 'POST' });
      }
      await loadAll();
      showToast(action === 'stop' ? 'Gaming session recorded' : `Gaming timer ${action}ed`);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const addManualGaming = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/entertainment/gaming/manual', {
        method: 'POST',
        body: JSON.stringify({ date: getKolkataToday(), duration_minutes: manualMin }),
      });
      await loadAll();
      showToast('Gaming duration added');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const active = gaming?.active_session;
  const totalTodayLiveMin = (gaming?.used_minutes || 0) + (active ? elapsedSec / 60 : 0);
  const overMaxLive = gaming && totalTodayLiveMin >= gaming.max_minutes;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Entertainment Control</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          3-month donghua restriction countdown & Solo Leveling Arise daily gaming limit
        </p>
      </div>

      {/* Donghua Restriction */}
      {donghua && (
        <div className="card p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-rose-500/10 p-3 text-rose-500">
                <ShieldBan className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-semibold text-lg">Donghua Restriction (3 Months)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Start: {donghua.start_date} · End: {donghua.end_date} · Status:{' '}
                  <span className="uppercase font-semibold text-emerald-500">{donghua.status}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-center">
                <p className="text-3xl font-bold text-rose-500">{donghua.days_remaining}</p>
                <p className="text-[11px] text-slate-500">Days Remaining</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-emerald-500">{donghua.days_maintained}</p>
                <p className="text-[11px] text-slate-500">Days Maintained</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-100 dark:bg-slate-800/60 p-3.5">
            <button
              onClick={() => checkInDonghua(!donghua.today_checked)}
              className={donghua.today_checked ? 'btn-primary bg-emerald-600 hover:bg-emerald-500' : 'btn-primary'}
            >
              <CheckCircle2 className="h-4 w-4" />
              {donghua.today_checked ? 'Today Respected ✓' : 'Confirm No Restricted Donghua Today'}
            </button>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">End date:</label>
              <input
                type="date"
                value={endDateEdit}
                onChange={(e) => setEndDateEdit(e.target.value)}
                className="input w-auto py-1.5 text-xs"
              />
              <button onClick={saveEndDate} className="btn-secondary py-1.5 text-xs">
                Update
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Restricted Ongoing Donghua ({donghua.shows?.length || 0}) — Do Not Watch During Restriction
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(donghua.shows || []).map((show: string, idx: number) => (
                <div
                  key={show}
                  className="flex items-center gap-2 rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs font-medium"
                >
                  <span className="text-rose-500 font-bold w-5">{idx + 1}.</span>
                  <span className="truncate">{show}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Solo Leveling Arise Gaming Tracker */}
      {gaming && (
        <div className="card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-500/10 p-3 text-blue-500">
                <Gamepad2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-semibold text-lg">Solo Leveling Arise — Gaming Tracker</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {gaming.is_weekend ? 'Weekend Limit' : 'Weekday Limit'}: Target {gaming.target_minutes} min · Max {gaming.max_minutes} min
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className={`text-2xl font-bold ${overMaxLive ? 'text-rose-500' : 'text-blue-500'}`}>
                {Math.max(0, +(gaming.max_minutes - totalTodayLiveMin).toFixed(1))} min left
              </p>
              <p className="text-xs text-slate-500">
                Used {+totalTodayLiveMin.toFixed(1)} / {gaming.max_minutes} min
              </p>
            </div>
          </div>

          {overMaxLive && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-500 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Maximum daily gaming limit reached! Stop playing and protect your focus.
            </div>
          )}

          <div className="flex flex-col md:flex-row items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-4xl font-mono font-bold text-blue-500">{formatSeconds(elapsedSec)}</div>
            <div className="flex flex-wrap gap-2">
              {!active ? (
                <button onClick={() => gamingAction('start')} className="btn-primary">
                  <Play className="h-4 w-4" /> Start Gaming Timer
                </button>
              ) : (
                <>
                  {active.status === 'running' ? (
                    <button onClick={() => gamingAction('pause')} className="btn-secondary">
                      <Pause className="h-4 w-4" /> Pause
                    </button>
                  ) : (
                    <button onClick={() => gamingAction('resume')} className="btn-primary">
                      <Play className="h-4 w-4" /> Resume
                    </button>
                  )}
                  <button onClick={() => gamingAction('stop')} className="btn-danger">
                    <Square className="h-4 w-4" /> Stop & Save
                  </button>
                </>
              )}
            </div>
          </div>

          <form onSubmit={addManualGaming} className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Log manual minutes:</span>
            <input
              type="number"
              min={1}
              max={300}
              value={manualMin}
              onChange={(e) => setManualMin(Number(e.target.value))}
              className="input w-24 py-1.5"
            />
            <button type="submit" className="btn-secondary py-1.5">Add</button>
          </form>

          {/* Weekly Gaming Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            <div>
              <h3 className="font-semibold text-sm mb-3">Weekly Gaming Duration (min)</h3>
              <div className="h-52">
                {gaming.weekly_analytics?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={gaming.weekly_analytics}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                      <Bar dataKey="minutes" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-xs text-slate-500 pt-10 text-center">No gaming history recorded yet.</p>
                )}
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-sm mb-3">Daily Usage History</h3>
              {gaming.daily_history?.length ? (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {gaming.daily_history.map((d: any) => (
                    <div
                      key={d.date}
                      className="flex items-center justify-between rounded border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs"
                    >
                      <span>{d.date}</span>
                      <span className="font-semibold text-blue-500">{d.minutes} min</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 pt-10 text-center">No daily usage recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
