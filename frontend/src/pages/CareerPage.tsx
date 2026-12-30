import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Plus, Trash2, Bell } from 'lucide-react';
import { apiFetch } from '../api/client';
import { CareerActivity } from '../types';
import { getKolkataToday } from '../utils/date';
import { StatCard } from '../components/StatCard';
import { Modal, ConfirmDialog } from '../components/Modal';
import { useToast } from '../components/Toast';

export const CareerPage: React.FC = () => {
  const [items, setItems] = useState<CareerActivity[]>([]);
  const [reminders, setReminders] = useState<CareerActivity[]>([]);
  const [stats, setStats] = useState({ linkedin_count: 0, naukri_count: 0, completed_count: 0 });
  const [showAdd, setShowAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CareerActivity | null>(null);
  const [form, setForm] = useState({
    platform: 'LinkedIn',
    activity_type: 'Profile update',
    title: '',
    description: '',
    status: 'Completed',
    date: getKolkataToday(),
    next_reminder_date: '',
  });
  const { showToast } = useToast();

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/career');
      setItems(res.items || []);
      setReminders(res.reminders_due || []);
      setStats(res.stats || { linkedin_count: 0, naukri_count: 0, completed_count: 0 });
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/career', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          next_reminder_date: form.next_reminder_date || null,
        }),
      });
      setShowAdd(false);
      setForm({ ...form, title: '', description: '', next_reminder_date: '' });
      await load();
      showToast('Career activity logged!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (item: CareerActivity) => {
    await apiFetch(`/api/career/${item.id}`, { method: 'DELETE' });
    await load();
    showToast('Deleted');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Career Development</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Periodic LinkedIn & Naukri maintenance — not forced daily
          </p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary">
          <Plus className="h-4 w-4" /> Log Activity
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="LinkedIn Updates" value={stats.linkedin_count} icon={Briefcase} accent="blue" />
        <StatCard label="Naukri Updates" value={stats.naukri_count} icon={Briefcase} accent="purple" />
        <StatCard label="Completed Actions" value={stats.completed_count} icon={Briefcase} accent="green" />
      </div>

      {reminders.length > 0 && (
        <div className="card p-4 border-amber-500/30 bg-amber-500/5 space-y-1.5">
          <h3 className="text-sm font-semibold flex items-center gap-1.5 text-amber-500">
            <Bell className="h-4 w-4" /> Periodic Maintenance Reminders Due
          </h3>
          {reminders.map((r) => (
            <p key={r.id} className="text-xs text-slate-600 dark:text-slate-300">
              [{r.platform}] {r.title} (due {r.next_reminder_date})
            </p>
          ))}
        </div>
      )}

      <div className="card p-5 overflow-x-auto">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">No career activities logged yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Platform</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Reminder</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                  <td className="py-2.5 pr-3 text-xs text-slate-500">{item.date}</td>
                  <td className="py-2.5 pr-3 text-xs font-semibold text-blue-500">{item.platform}</td>
                  <td className="py-2.5 pr-3 text-xs">{item.activity_type}</td>
                  <td className="py-2.5 pr-3 font-medium">{item.title}</td>
                  <td className="py-2.5 pr-3 text-xs text-slate-500">{item.next_reminder_date || '—'}</td>
                  <td className="py-2.5 text-right">
                    <button onClick={() => setDeleteTarget(item)} className="p-1 text-rose-500 hover:bg-rose-500/10 rounded">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Log Career Activity">
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Platform</label>
              <select className="input" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Naukri">Naukri</option>
              </select>
            </div>
            <div>
              <label className="label">Activity Type</label>
              <select className="input" value={form.activity_type} onChange={(e) => setForm({ ...form, activity_type: e.target.value })}>
                <option>Profile update</option>
                <option>Resume update</option>
                <option>Skills update</option>
                <option>Projects update</option>
                <option>Job application</option>
                <option>Relevant post</option>
                <option>Job preferences</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Title</label>
            <input required className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., Added RAGAS project to Featured section" />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Date</label>
              <input type="date" className="input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div>
              <label className="label">Next Reminder (optional)</label>
              <input type="date" className="input" value={form.next_reminder_date} onChange={(e) => setForm({ ...form, next_reminder_date: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete Activity"
        message={`Delete "${deleteTarget?.title}"?`}
      />
    </div>
  );
};
