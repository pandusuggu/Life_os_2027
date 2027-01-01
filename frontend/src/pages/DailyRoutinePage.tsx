import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Circle, Plus, Trash2, Pencil } from 'lucide-react';
import { apiFetch } from '../api/client';
import { DailyTask } from '../types';
import { getKolkataToday } from '../utils/date';
import { useToast } from '../components/Toast';
import { Modal, ConfirmDialog } from '../components/Modal';

type GroupKey = 'morning' | 'study' | 'additional' | 'custom';

interface TaskFormState {
  title: string;
  category: string;
  group: GroupKey;
  target: string;
  mandatory: boolean;
  xp_reward: number;
}

const DEFAULT_FORM = (group: GroupKey = 'morning'): TaskFormState => ({
  title: '',
  category: group === 'study' ? 'dsa' : group === 'morning' ? 'habit' : 'habit',
  group,
  target: '',
  mandatory: group === 'morning' || group === 'study',
  xp_reward: group === 'study' ? 20 : 10,
});

const SECTIONS: { key: GroupKey; title: string; desc: string }[] = [
  { key: 'morning', title: 'Morning Routine', desc: 'Wake up, meditation, fitness & morning habits' },
  { key: 'study', title: 'Study Routine', desc: 'Mandatory & optional study blocks for the day' },
  { key: 'additional', title: 'Additional Daily Activities', desc: 'Flashcards, sticky notes, career & restrictions' },
  { key: 'custom', title: 'Custom Tasks', desc: 'Extra tasks added specifically for this day' },
];

export const DailyRoutinePage: React.FC = () => {
  const [date, setDate] = useState(getKolkataToday());
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState<DailyTask | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<TaskFormState>(DEFAULT_FORM('morning'));

  const [deleteTarget, setDeleteTarget] = useState<DailyTask | null>(null);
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

  const openAddModal = (group: GroupKey = 'morning') => {
    setEditingTask(null);
    setForm(DEFAULT_FORM(group));
    setShowModal(true);
  };

  const openEditModal = (task: DailyTask) => {
    setEditingTask(task);
    setForm({
      title: task.title,
      category: task.category,
      group: task.group,
      target: task.target || '',
      mandatory: Boolean(task.mandatory),
      xp_reward: Number(task.xp_reward ?? 0),
    });
    setShowModal(true);
  };

  const toggle = async (task: DailyTask) => {
    const nextCompleted = !task.completed;
    setTogglingId(task.id);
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
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: task.completed } : t))
      );
      showToast(err.message, 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingTask) {
        const updated = await apiFetch<DailyTask>(`/api/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify(form),
        });
        setTasks((prev) => prev.map((t) => (t.id === editingTask.id ? updated : t)));
        showToast('Task updated!');
      } else {
        const created = await apiFetch<DailyTask>('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({ ...form, date }),
        });
        setTasks((prev) => [...prev, created]);
        showToast(`Added to ${SECTIONS.find((s) => s.key === form.group)?.title || form.group}!`);
      }
      setShowModal(false);
      setEditingTask(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to save task', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (task: DailyTask) => {
    try {
      await apiFetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      showToast('Task deleted');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Daily Routine</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Add, edit, or delete tasks across every category for this day
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input w-auto"
          />
          <button onClick={() => openAddModal('morning')} className="btn-primary whitespace-nowrap">
            <Plus className="h-4 w-4" /> Add Task
          </button>
        </div>
      </div>

      {loading ? (
        <div className="min-h-[40vh] flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#2f7cf6] border-t-transparent" />
        </div>
      ) : (
        <div className="space-y-5">
          {SECTIONS.map((sec) => {
            const list = tasks.filter((t) => t.group === sec.key);
            return (
              <div key={sec.key} className="card p-5">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-base">{sec.title}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{sec.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddModal(sec.key)}
                    className="btn-secondary py-1.5 px-3 text-xs shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-4 py-4 text-center">
                    No tasks in {sec.title.toLowerCase()} yet. Click <strong>+ Add</strong> to create one.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {list.map((t) => (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition ${
                          t.completed
                            ? 'border-emerald-500/30 bg-emerald-500/5'
                            : 'border-slate-200 dark:border-slate-800 hover:border-[#2f7cf6]/30'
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
                            <p
                              className={`text-sm font-medium ${
                                t.completed ? 'line-through text-slate-500' : ''
                              }`}
                            >
                              {t.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Target: {t.target || '—'} · Category: {t.category}
                              {!t.mandatory && (
                                <span className="ml-1.5 inline-block rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 text-[10px]">
                                  Optional
                                </span>
                              )}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-semibold text-[#2f7cf6]">
                            +{t.xp_reward} XP
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#2f7cf6] hover:bg-blue-500/10 transition"
                            title="Edit task"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(t)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
                            title="Delete task"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Task Modal */}
      <Modal
        open={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingTask(null);
        }}
        title={editingTask ? 'Edit Routine Task' : 'Add Routine Task'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label">Section / Group</label>
            <select
              value={form.group}
              onChange={(e) => setForm({ ...form, group: e.target.value as GroupKey })}
              className="input"
            >
              <option value="morning">Morning Routine</option>
              <option value="study">Study Routine</option>
              <option value="additional">Additional Daily Activities</option>
              <option value="custom">Custom Tasks</option>
            </select>
          </div>

          <div>
            <label className="label">Task Title</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="input"
              placeholder="e.g., Wake up at 5:30 AM or Study System Design"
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
                <option value="revision">Revision</option>
                <option value="fitness">Fitness</option>
                <option value="meditation">Meditation</option>
                <option value="flashcards">Flashcards</option>
                <option value="notes">Handwritten Notes</option>
                <option value="career">Career</option>
                <option value="entertainment">Entertainment</option>
              </select>
            </div>
            <div>
              <label className="label">XP Reward</label>
              <input
                type="number"
                min={0}
                max={100}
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
              placeholder="e.g., 30 minutes, 20 reps, 5:30 AM"
            />
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.mandatory}
              onChange={(e) => setForm({ ...form, mandatory: e.target.checked })}
              className="accent-[#2f7cf6]"
            />
            Mandatory task (uncheck for Optional)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowModal(false);
                setEditingTask(null);
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Add Task'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete Task"
        message={`Delete "${deleteTarget?.title}" from ${date}?`}
        confirmText="Delete"
      />
    </div>
  );
};
