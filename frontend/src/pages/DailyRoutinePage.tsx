import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { DailyTask } from '../types';
import { getKolkataToday } from '../utils/date';
import { useToast } from '../components/Toast';
import { Modal, ConfirmDialog } from '../components/Modal';

export const DailyRoutinePage: React.FC = () => {
  const [date, setDate] = useState(getKolkataToday());
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DailyTask | null>(null);
  const [form, setForm] = useState({
    title: '',
    category: 'habit',
    group: 'custom',
    target: '',
    mandatory: false,
    xp_reward: 5,
  });
  const { showToast } = useToast();

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ tasks: DailyTask[] }>(`/api/tasks?date=${date}`);
      setTasks(res.tasks);
    } catch (err: any) {
      showToast(err.message || 'Failed to load routine', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, showToast]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const toggle = async (task: DailyTask) => {
    const nextCompleted = !task.completed;
    setTogglingId(task.id);
    // Optimistic update: update only this task in place without reloading the page
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted } : t))
    );
    try {
      const res = await apiFetch<{ task: DailyTask }>(`/api/tasks/${task.id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: nextCompleted }),
      });
      if (res?.task) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
      }
      showToast(nextCompleted ? `Completed (+${task.xp_reward} XP)` : 'Marked pending');
    } catch (err: any) {
      // Revert only this task if request failed
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: task.completed } : t))
      );
      showToast(err.message, 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ ...form, date }),
      });
      setShowAdd(false);
      setForm({ title: '', category: 'habit', group: 'custom', target: '', mandatory: false, xp_reward: 5 });
      await loadTasks();
      showToast('Custom task added');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (task: DailyTask) => {
    try {
      await apiFetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
      await loadTasks();
      showToast('Custom task deleted');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const sections = [
    { key: 'morning', title: 'Morning Routine', desc: 'Wake up 5:30 AM, Meditation, Pushups & Plank tracked independently' },
    { key: 'study', title: 'Study Routine', desc: 'At least 4 mandatory study sessions every day; 5th is optional' },
    { key: 'additional', title: 'Additional Daily Activities', desc: 'Flashcards, physical sticky notes, periodic career updates & restrictions' },
    { key: 'custom', title: 'Custom Tasks', desc: 'Extra tasks added specifically for this day' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Daily Routine</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage morning habits, study blocks, and additional daily goals
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input w-auto" />
          <button onClick={() => setShowAdd(true)} className="btn-primary whitespace-nowrap">
            <Plus className="h-4 w-4" /> Add Task
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card h-64 animate-pulse" />
      ) : (
        <div className="space-y-5">
          {sections.map((sec) => {
            const list = tasks.filter((t) => t.group === sec.key);
            if (sec.key === 'custom' && list.length === 0) return null;
            return (
              <div key={sec.key} className="card p-5">
                <div className="mb-3">
                  <h2 className="font-semibold text-base">{sec.title}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{sec.desc}</p>
                </div>
                <div className="space-y-2">
                  {list.map((t) => (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
                        t.completed
                          ? 'border-emerald-500/30 bg-emerald-500/5'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={togglingId === t.id}
                        onClick={() => toggle(t)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left disabled:opacity-70"
                      >
                        {t.completed ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                        ) : (
                          <Circle className="h-5 w-5 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className={`text-sm font-medium ${t.completed ? 'line-through text-slate-500' : ''}`}>
                            {t.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Target: {t.target || '—'} · Category: {t.category}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded-full bg-violet-500/10 px-2.5 py-0.5 text-xs font-semibold text-violet-600 dark:text-violet-300">
                          +{t.xp_reward} XP
                        </span>
                        {t.is_custom && (
                          <button
                            onClick={() => setDeleteTarget(t)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                            title="Delete custom task"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Custom Daily Task">
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="label">Task Title</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="input"
              placeholder="e.g., Read 15 pages of system design"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="input"
              >
                <option value="habit">Habit</option>
                <option value="dsa">DSA</option>
                <option value="genai">GenAI Testing</option>
                <option value="gate">GATE</option>
                <option value="fitness">Fitness</option>
                <option value="meditation">Meditation</option>
                <option value="flashcards">Flashcards</option>
              </select>
            </div>
            <div>
              <label className="label">XP Reward</label>
              <input
                type="number"
                min={0}
                max={50}
                value={form.xp_reward}
                onChange={(e) => setForm({ ...form, xp_reward: Number(e.target.value) })}
                className="input"
              />
            </div>
          </div>
          <div>
            <label className="label">Target</label>
            <input
              value={form.target}
              onChange={(e) => setForm({ ...form, target: e.target.value })}
              className="input"
              placeholder="e.g., 30 minutes"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add Task</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete Custom Task"
        message={`Delete "${deleteTarget?.title}"?`}
        confirmText="Delete"
      />
    </div>
  );
};
