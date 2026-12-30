import React, { useCallback, useEffect, useState } from 'react';
import { NotebookPen, Save, Calendar } from 'lucide-react';
import { apiFetch } from '../api/client';
import { JournalEntry } from '../types';
import { getKolkataToday } from '../utils/date';
import { useToast } from '../components/Toast';

const EMPTY_ENTRY = (date: string): JournalEntry => ({
  date,
  tasks_completed: '',
  concepts_learned: '',
  problems_encountered: '',
  mistakes_made: '',
  tomorrow_priorities: '',
  personal_reflection: '',
  physical_notebook_updated: false,
});

export const JournalPage: React.FC = () => {
  const [date, setDate] = useState(getKolkataToday());
  const [entry, setEntry] = useState<JournalEntry>(EMPTY_ENTRY(getKolkataToday()));
  const [history, setHistory] = useState<JournalEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  const loadEntry = useCallback(async (targetDate: string) => {
    try {
      const [eRes, hRes] = await Promise.all([
        apiFetch(`/api/journal/${targetDate}`),
        apiFetch('/api/journal'),
      ]);
      setEntry(eRes.entry || EMPTY_ENTRY(targetDate));
      setHistory(hRes.entries || []);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadEntry(date);
  }, [date, loadEntry]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/journal', {
        method: 'PUT',
        body: JSON.stringify({ ...entry, date }),
      });
      await loadEntry(date);
      showToast('Journal entry saved & sticky-note status synced!');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Daily Journal & Handwritten Notes</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track daily reflections and physical sticky-note notebook updates
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input w-auto" />
          <button onClick={() => setDate(getKolkataToday())} className="btn-secondary">Today</button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <form onSubmit={handleSave} className="xl:col-span-2 card p-5 space-y-4">
          <h2 className="font-semibold text-base flex items-center gap-2">
            <NotebookPen className="h-4 w-4 text-violet-500" /> Entry for {date}
          </h2>

          {/* Mandatory physical notebook checkbox */}
          <label className="flex items-center gap-3 rounded-lg border border-violet-500/30 bg-violet-500/10 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={entry.physical_notebook_updated}
              onChange={(e) => setEntry({ ...entry, physical_notebook_updated: e.target.checked })}
              className="h-4 w-4 accent-violet-600 rounded"
            />
            <span className="text-sm font-medium">
              Updated my physical notebook with today's handwritten sticky notes.
            </span>
          </label>

          {(
            [
              ['tasks_completed', 'Tasks Completed Today', 'What did you finish today?'],
              ['concepts_learned', 'Concepts Learned Today', 'Key DSA, GenAI Testing, or GATE takeaways...'],
              ['problems_encountered', 'Problems Encountered', 'Blockers or tricky edge cases...'],
              ['mistakes_made', 'Mistakes Made', 'Honest review of errors to avoid repeating...'],
              ['tomorrow_priorities', "Tomorrow's Priorities", 'Top 3 things to tackle tomorrow...'],
              ['personal_reflection', 'Personal Reflection', 'Energy, focus, mood, discipline check...'],
            ] as const
          ).map(([field, label, placeholder]) => (
            <div key={field}>
              <label className="label">{label}</label>
              <textarea
                rows={3}
                className="input"
                placeholder={placeholder}
                value={entry[field]}
                onChange={(e) => setEntry({ ...entry, [field]: e.target.value })}
              />
            </div>
          ))}

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Journal Entry'}
            </button>
          </div>
        </form>

        <div className="card p-5 space-y-3 h-fit">
          <h2 className="font-semibold text-base flex items-center gap-2">
            <Calendar className="h-4 w-4 text-blue-500" /> Previous Entries
          </h2>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">No journal entries saved yet.</p>
          ) : (
            <ul className="space-y-1.5 max-h-[500px] overflow-y-auto">
              {history.map((h) => (
                <li key={h.date}>
                  <button
                    onClick={() => setDate(h.date)}
                    className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                      h.date === date
                        ? 'border-violet-500 bg-violet-500/10 text-violet-400'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="font-medium">{h.date}</span>
                    <span className={h.physical_notebook_updated ? 'text-emerald-500' : 'text-slate-400'}>
                      {h.physical_notebook_updated ? 'Notes ✓' : 'No notes'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
