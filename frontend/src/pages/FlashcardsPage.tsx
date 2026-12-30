import React, { useCallback, useEffect, useState } from 'react';
import {
  Layers,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  BookOpen,
  AlertCircle,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { FlashcardItem } from '../types';
import { getKolkataToday } from '../utils/date';
import { StatCard } from '../components/StatCard';
import { Modal, ConfirmDialog } from '../components/Modal';
import { useToast } from '../components/Toast';

interface CompletedTopicOption {
  source: string;
  subject: string;
  topic: string;
  context: string;
  date: string;
}

export const FlashcardsPage: React.FC = () => {
  const [items, setItems] = useState<FlashcardItem[]>([]);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);
  const [completedTopics, setCompletedTopics] = useState<CompletedTopicOption[]>([]);
  const [stats, setStats] = useState<any>({
    total_cards: 0,
    days_logged: 0,
    pending_revisions: 0,
    entries_count: 0,
  });

  const [showAdd, setShowAdd] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FlashcardItem | null>(null);

  const [studyBatch, setStudyBatch] = useState<FlashcardItem | null>(null);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [form, setForm] = useState({
    subject: 'GenAI Testing',
    topic: '',
    count: 10,
    creation_date: getKolkataToday(),
    revision_status: 'Pending',
    notes: '',
  });

  const [aiForm, setAiForm] = useState({
    subject: 'GenAI Testing',
    topic: '',
    context: '',
    count: 8,
    difficulty: 'Mixed',
  });

  const { showToast } = useToast();

  const load = useCallback(async () => {
    try {
      const [res, topicsRes] = await Promise.all([
        apiFetch('/api/flashcards'),
        apiFetch('/api/flashcards/completed-topics'),
      ]);
      setItems(res.items || []);
      setAiConfigured(Boolean(res.ai_configured));
      setStats(res.weekly_stats || {});
      setCompletedTopics(topicsRes.topics || []);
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
      await apiFetch('/api/flashcards', { method: 'POST', body: JSON.stringify(form) });
      setShowAdd(false);
      setForm({ ...form, topic: '', notes: '' });
      await load();
      showToast('Flashcard batch recorded!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handlePickCompletedTopic = (idxStr: string) => {
    if (!idxStr) return;
    const t = completedTopics[Number(idxStr)];
    if (!t) return;
    setAiForm((prev) => ({
      ...prev,
      subject: t.subject,
      topic: t.topic,
      context: t.context || prev.context,
    }));
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const created = await apiFetch<FlashcardItem>('/api/flashcards/generate', {
        method: 'POST',
        body: JSON.stringify({ ...aiForm, creation_date: getKolkataToday() }),
      });
      setShowAiModal(false);
      setAiForm({ ...aiForm, topic: '', context: '' });
      await load();
      showToast(`Generated ${created.count} AI flashcards!`);
      setStudyBatch(created);
      setCardIdx(0);
      setFlipped(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to generate flashcards', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const toggleCardMastered = async (batch: FlashcardItem, idx: number) => {
    const card = batch.cards?.[idx];
    if (!card) return;
    try {
      const updated = await apiFetch<FlashcardItem>(
        `/api/flashcards/${batch.id}/cards/${idx}?mastered=${!card.mastered}`,
        { method: 'PATCH' }
      );
      setStudyBatch(updated);
      await load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const cycleStatus = async (item: FlashcardItem) => {
    const next =
      item.revision_status === 'Pending'
        ? 'Reviewed'
        : item.revision_status === 'Reviewed'
        ? 'Mastered'
        : 'Pending';
    await apiFetch(`/api/flashcards/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ revision_status: next }),
    });
    await load();
    showToast(`Marked as ${next}`);
  };

  const handleDelete = async (item: FlashcardItem) => {
    await apiFetch(`/api/flashcards/${item.id}`, { method: 'DELETE' });
    await load();
    showToast('Flashcard record deleted');
  };

  const activeCard = studyBatch?.cards?.[cardIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Daily Flashcards</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Generate AI flashcards from your completed topics or log manual batches
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowAiModal(true)} className="btn-primary">
            <Sparkles className="h-4 w-4" /> Generate with AI
          </button>
          <button onClick={() => setShowAdd(true)} className="btn-secondary">
            <Plus className="h-4 w-4" /> Log Manual
          </button>
        </div>
      </div>

      {!aiConfigured && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <strong>Gemini AI key not configured yet.</strong> Add{' '}
            <code className="rounded bg-black/10 px-1 py-0.5">GEMINI_API_KEY=your_key</code> to{' '}
            <code className="rounded bg-black/10 px-1 py-0.5">backend/.env</code> (free key from Google AI Studio) to enable AI flashcard generation.
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Cards This Week" value={stats.total_cards || 0} icon={Layers} accent="purple" />
        <StatCard label="Days Logged (Week)" value={stats.days_logged || 0} icon={CheckCircle2} accent="green" />
        <StatCard label="Pending Revisions" value={stats.pending_revisions || 0} icon={Clock} accent="amber" />
        <StatCard label="Batches This Week" value={stats.entries_count || 0} icon={Layers} accent="blue" />
      </div>

      <div className="card p-5 overflow-x-auto">
        {items.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <Sparkles className="h-8 w-8 text-violet-500 mx-auto" />
            <p className="text-sm text-slate-500">
              No flashcard batches yet. Click <strong>Generate with AI</strong> to turn your completed topics into active-recall flashcards!
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Subject</th>
                <th className="py-2 pr-3">Topic</th>
                <th className="py-2 pr-3">Cards</th>
                <th className="py-2 pr-3">Revision Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                  <td className="py-2.5 pr-3 text-xs text-slate-500 whitespace-nowrap">{item.creation_date}</td>
                  <td className="py-2.5 pr-3 font-medium">{item.subject}</td>
                  <td className="py-2.5 pr-3">
                    <span className="inline-flex items-center gap-1.5">
                      {item.ai_generated && (
                        <Sparkles className="h-3.5 w-3.5 text-violet-500 shrink-0" aria-label="AI Generated" />
                      )}
                      {item.topic}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-violet-500">{item.count}</td>
                  <td className="py-2.5 pr-3">
                    <button
                      onClick={() => cycleStatus(item)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        item.revision_status === 'Mastered'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : item.revision_status === 'Reviewed'
                          ? 'bg-blue-500/15 text-blue-500'
                          : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      {item.revision_status}
                    </button>
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                    {item.cards && item.cards.length > 0 && (
                      <button
                        onClick={() => {
                          setStudyBatch(item);
                          setCardIdx(0);
                          setFlipped(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-violet-500/10 px-2 py-1 text-xs font-medium text-violet-600 dark:text-violet-300 hover:bg-violet-500/20"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Study
                      </button>
                    )}
                    <button
                      onClick={() => setDeleteTarget(item)}
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded align-middle"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* AI Flashcard Generator Modal */}
      <Modal
        open={showAiModal}
        onClose={() => setShowAiModal(false)}
        title="Generate Flashcards with Gemini AI"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAiGenerate} className="space-y-4">
          {completedTopics.length > 0 && (
            <div>
              <label className="label">Quick-fill from your completed topics</label>
              <select
                className="input"
                defaultValue=""
                onChange={(e) => handlePickCompletedTopic(e.target.value)}
              >
                <option value="">-- Select a completed topic --</option>
                {completedTopics.map((t, i) => (
                  <option key={i} value={i}>
                    [{t.source}] {t.topic} {t.date ? `(${t.date})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Subject</label>
              <input
                required
                className="input"
                value={aiForm.subject}
                onChange={(e) => setAiForm({ ...aiForm, subject: e.target.value })}
                placeholder="e.g., GenAI Testing, DSA"
              />
            </div>
            <div>
              <label className="label">Difficulty</label>
              <select
                className="input"
                value={aiForm.difficulty}
                onChange={(e) => setAiForm({ ...aiForm, difficulty: e.target.value })}
              >
                <option value="Mixed">Mixed</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label">Completed Topic</label>
            <input
              required
              className="input"
              value={aiForm.topic}
              onChange={(e) => setAiForm({ ...aiForm, topic: e.target.value })}
              placeholder="e.g., RAGAS Faithfulness & Answer Relevancy"
            />
          </div>

          <div>
            <label className="label">Notes / Concepts Learned (optional context for better cards)</label>
            <textarea
              rows={3}
              className="input"
              value={aiForm.context}
              onChange={(e) => setAiForm({ ...aiForm, context: e.target.value })}
              placeholder="Paste key points, mistakes, formulas, or concepts you studied..."
            />
          </div>

          <div>
            <label className="label">Number of Flashcards (1–25)</label>
            <input
              type="number"
              min={1}
              max={25}
              required
              className="input w-32"
              value={aiForm.count}
              onChange={(e) => setAiForm({ ...aiForm, count: Number(e.target.value) })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAiModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={generating} className="btn-primary">
              <Sparkles className="h-4 w-4" />
              {generating ? 'Generating...' : 'Generate Flashcards'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Interactive Flip-Card Study Viewer */}
      <Modal
        open={!!studyBatch && !!activeCard}
        onClose={() => setStudyBatch(null)}
        title={studyBatch ? `${studyBatch.subject} — ${studyBatch.topic}` : ''}
        maxWidth="max-w-xl"
      >
        {studyBatch && activeCard && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Card {cardIdx + 1} of {studyBatch.cards!.length}
              </span>
              <span className="rounded-full bg-violet-500/10 text-violet-500 px-2 py-0.5 font-medium">
                {activeCard.difficulty}
              </span>
            </div>

            <div className="flip-scene w-full">
              <div
                key={`${studyBatch.id}-${cardIdx}`}
                role="button"
                tabIndex={0}
                onClick={() => setFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setFlipped((f) => !f);
                  }
                }}
                className={`flip-card cursor-pointer focus:outline-none ${flipped ? 'is-flipped' : ''}`}
              >
                {/* Front Face: Question */}
                <div className="flip-face rounded-2xl border-2 border-[#2f7cf6]/35 bg-gradient-to-br from-[#2f7cf6]/10 via-white to-indigo-500/10 dark:from-[#2f7cf6]/15 dark:via-[#111827] dark:to-indigo-500/10 p-6 flex flex-col items-center justify-center gap-3 text-center shadow-lg hover:border-[#2f7cf6]/60 transition-colors">
                  <span className="rounded-full bg-blue-500/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#2f7cf6]">
                    Question
                  </span>
                  <p className="text-base sm:text-lg font-semibold leading-relaxed text-slate-900 dark:text-white whitespace-pre-wrap overflow-y-auto max-h-[140px]">
                    {activeCard.question}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                    <RotateCw className="h-3.5 w-3.5" /> Click or press Space to flip
                  </span>
                </div>

                {/* Back Face: Answer */}
                <div className="flip-face flip-back rounded-2xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-white to-cyan-500/10 dark:from-emerald-500/15 dark:via-[#111827] dark:to-cyan-500/10 p-6 flex flex-col items-center justify-center gap-3 text-center shadow-lg hover:border-emerald-500/60 transition-colors">
                  <span className="rounded-full bg-emerald-500/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-500">
                    Answer
                  </span>
                  <p className="text-sm sm:text-base font-medium leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap overflow-y-auto max-h-[150px]">
                    {activeCard.answer}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                    <RotateCw className="h-3.5 w-3.5" /> Click to flip back
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={cardIdx === 0}
                onClick={() => {
                  setCardIdx((i) => i - 1);
                  setFlipped(false);
                }}
                className="btn-secondary text-xs"
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </button>

              <button
                type="button"
                onClick={() => toggleCardMastered(studyBatch, cardIdx)}
                className={
                  activeCard.mastered
                    ? 'btn-primary bg-emerald-600 hover:bg-emerald-500 text-xs'
                    : 'btn-secondary text-xs'
                }
              >
                <CheckCircle2 className="h-4 w-4" />
                {activeCard.mastered ? 'Mastered ✓' : 'Mark Mastered'}
              </button>

              <button
                type="button"
                disabled={cardIdx >= studyBatch.cards!.length - 1}
                onClick={() => {
                  setCardIdx((i) => i + 1);
                  setFlipped(false);
                }}
                className="btn-secondary text-xs"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Manual Log Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Log Flashcard Generation">
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Subject</label>
              <input
                required
                className="input"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Date</label>
              <input
                type="date"
                required
                className="input"
                value={form.creation_date}
                onChange={(e) => setForm({ ...form, creation_date: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">Topic</label>
            <input
              required
              className="input"
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="e.g., RAGAS Evaluation Metrics"
            />
          </div>
          <div>
            <label className="label">Number of Flashcards</label>
            <input
              type="number"
              min={1}
              max={500}
              required
              className="input"
              value={form.count}
              onChange={(e) => setForm({ ...form, count: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea
              className="input"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete Flashcard Record"
        message={`Delete flashcards for "${deleteTarget?.topic}"?`}
      />
    </div>
  );
};
