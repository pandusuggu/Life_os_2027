import React, { useCallback, useEffect, useState } from 'react';
import { Play, Pause, Square, Plus, Trash2, CheckCircle2, Clock } from 'lucide-react';
import { apiFetch } from '../api/client';
import { DsaProblem, GateTopic, GenAiTopic, StudySession } from '../types';
import { formatSeconds, getKolkataToday } from '../utils/date';
import { useToast } from '../components/Toast';
import { Modal, ConfirmDialog } from '../components/Modal';

type Tab = 'timer' | 'dsa' | 'genai' | 'gate';

export const StudyTrackerPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('timer');
  const [meta, setMeta] = useState<{ dsa_topics: string[]; genai_categories: string[]; gate_subjects: string[] }>({
    dsa_topics: [],
    genai_categories: [],
    gate_subjects: [],
  });
  const [activeTimer, setActiveTimer] = useState<StudySession | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerForm, setTimerForm] = useState({
    category: 'dsa',
    session_slot: 'dsa_session',
    title: '',
    target_minutes: 60,
  });
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [dsaItems, setDsaItems] = useState<DsaProblem[]>([]);
  const [genaiItems, setGenaiItems] = useState<GenAiTopic[]>([]);
  const [gateItems, setGateItems] = useState<GateTopic[]>([]);

  const [showManualSession, setShowManualSession] = useState(false);
  const [manualSession, setManualSession] = useState({
    date: getKolkataToday(),
    category: 'dsa',
    session_slot: 'dsa_session',
    title: '',
    duration_minutes: 60,
    notes: '',
  });

  const [showDsaModal, setShowDsaModal] = useState(false);
  const [dsaForm, setDsaForm] = useState({
    problem_name: '',
    platform: 'LeetCode',
    topic: 'Arrays',
    difficulty: 'Medium',
    time_spent_min: 30,
    solved: true,
    approach: '',
    mistakes: '',
    revision_status: 'Needs Revision',
  });

  const [showGenaiModal, setShowGenaiModal] = useState(false);
  const [genaiForm, setGenaiForm] = useState({
    topic: '',
    category: 'RAG testing',
    concepts_learned: '',
    practical_exercises: '',
    time_spent_min: 60,
    completion_status: 'In Progress',
    notes: '',
    confidence_level: 3,
  });

  const [showGateModal, setShowGateModal] = useState(false);
  const [gateForm, setGateForm] = useState({
    subject: 'Operating System',
    topic: '',
    concepts_studied: '',
    pyq_attempted: 0,
    correct_answers: 0,
    incorrect_answers: 0,
    time_spent_min: 45,
    revision_status: 'Needs Revision',
  });

  const [deleteConfirm, setDeleteConfirm] = useState<{ url: string; label: string } | null>(null);
  const { showToast } = useToast();

  const loadAll = useCallback(async () => {
    try {
      const [m, act, sess, dsa, gen, gt] = await Promise.all([
        apiFetch('/api/study/metadata'),
        apiFetch('/api/study/timer/active'),
        apiFetch('/api/study/sessions'),
        apiFetch('/api/study/dsa'),
        apiFetch('/api/study/genai'),
        apiFetch('/api/study/gate'),
      ]);
      setMeta(m);
      setActiveTimer(act.active);
      setSessions(sess.sessions || []);
      setDsaItems(dsa.items || []);
      setGenaiItems(gen.items || []);
      setGateItems(gt.items || []);
    } catch (err: any) {
      showToast(err.message || 'Failed to load study tracker', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Live ticking timer
  useEffect(() => {
    if (!activeTimer) {
      setElapsedSec(0);
      return;
    }
    const computeElapsed = () => {
      let total = activeTimer.accumulated_seconds || 0;
      if (activeTimer.status === 'running' && activeTimer.last_resumed_at) {
        const resumedMs = new Date(activeTimer.last_resumed_at).getTime();
        total += Math.max(0, Math.floor((Date.now() - resumedMs) / 1000));
      }
      return total;
    };
    setElapsedSec(computeElapsed());
    if (activeTimer.status !== 'running') return;
    const id = setInterval(() => setElapsedSec(computeElapsed()), 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  const startTimer = async () => {
    try {
      const s = await apiFetch<StudySession>('/api/study/timer/start', {
        method: 'POST',
        body: JSON.stringify({ ...timerForm, date: getKolkataToday() }),
      });
      setActiveTimer(s);
      showToast('Study timer started!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const pauseTimer = async () => {
    if (!activeTimer) return;
    const s = await apiFetch<StudySession>(`/api/study/timer/${activeTimer.id}/pause`, { method: 'POST' });
    setActiveTimer(s);
  };

  const resumeTimer = async () => {
    if (!activeTimer) return;
    const s = await apiFetch<StudySession>(`/api/study/timer/${activeTimer.id}/resume`, { method: 'POST' });
    setActiveTimer(s);
  };

  const stopTimer = async (completed: boolean) => {
    if (!activeTimer) return;
    try {
      await apiFetch(`/api/study/timer/${activeTimer.id}/stop?mark_completed=${completed}`, { method: 'POST' });
      setActiveTimer(null);
      await loadAll();
      showToast(completed ? 'Session saved as completed!' : 'Session cancelled');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const submitManualSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/study/sessions', { method: 'POST', body: JSON.stringify(manualSession) });
      setShowManualSession(false);
      await loadAll();
      showToast('Study session logged');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const submitDsa = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/study/dsa', { method: 'POST', body: JSON.stringify(dsaForm) });
      setShowDsaModal(false);
      setDsaForm({ ...dsaForm, problem_name: '', approach: '', mistakes: '' });
      await loadAll();
      showToast('DSA problem added');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const submitGenai = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/study/genai', { method: 'POST', body: JSON.stringify(genaiForm) });
      setShowGenaiModal(false);
      setGenaiForm({ ...genaiForm, topic: '', concepts_learned: '', practical_exercises: '', notes: '' });
      await loadAll();
      showToast('GenAI Testing topic added');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const submitGate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/study/gate', { method: 'POST', body: JSON.stringify(gateForm) });
      setShowGateModal(false);
      setGateForm({ ...gateForm, topic: '', concepts_studied: '' });
      await loadAll();
      showToast('GATE topic added');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await apiFetch(deleteConfirm.url, { method: 'DELETE' });
      await loadAll();
      showToast('Record deleted');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Study Tracker</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Timer, DSA preparation, GenAI Testing learning & secondary-priority GATE 2027
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {(
          [
            ['timer', 'Study Timer & Sessions'],
            ['dsa', `DSA Tracker (${dsaItems.length})`],
            ['genai', `GenAI Testing (${genaiItems.length})`],
            ['gate', `GATE 2027 (${gateItems.length})`],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === key
                ? 'bg-violet-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TIMER TAB */}
      {tab === 'timer' && (
        <div className="space-y-6">
          <div className="card p-6">
            {activeTimer ? (
              <div className="flex flex-col items-center text-center space-y-4">
                <span className="rounded-full bg-violet-500/15 text-violet-500 px-3 py-1 text-xs font-semibold uppercase">
                  {activeTimer.category} · {activeTimer.status}
                </span>
                <h2 className="text-lg font-semibold">{activeTimer.title}</h2>
                <div className="text-5xl sm:text-6xl font-mono font-bold tracking-tight text-emerald-500">
                  {formatSeconds(elapsedSec)}
                </div>
                <p className="text-xs text-slate-500">Target: {activeTimer.target_minutes} min</p>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  {activeTimer.status === 'running' ? (
                    <button onClick={pauseTimer} className="btn-secondary">
                      <Pause className="h-4 w-4" /> Pause
                    </button>
                  ) : (
                    <button onClick={resumeTimer} className="btn-primary">
                      <Play className="h-4 w-4" /> Resume
                    </button>
                  )}
                  <button onClick={() => stopTimer(true)} className="btn-primary bg-emerald-600 hover:bg-emerald-500">
                    <CheckCircle2 className="h-4 w-4" /> Complete & Save
                  </button>
                  <button onClick={() => stopTimer(false)} className="btn-danger">
                    <Square className="h-4 w-4" /> Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="font-semibold text-base flex items-center gap-2">
                  <Clock className="h-4 w-4 text-violet-500" /> Start a Focus Session
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="label">Category</label>
                    <select
                      className="input"
                      value={timerForm.category}
                      onChange={(e) => {
                        const cat = e.target.value;
                        const slot =
                          cat === 'dsa' ? 'dsa_session' : cat === 'genai' ? 'genai_session_1' : cat === 'gate' ? 'gate_session' : 'optional_session';
                        setTimerForm({ ...timerForm, category: cat, session_slot: slot });
                      }}
                    >
                      <option value="dsa">DSA (Mandatory)</option>
                      <option value="genai">GenAI Testing (Mandatory)</option>
                      <option value="gate">GATE 2027 (Secondary)</option>
                      <option value="revision">Revision / Extra (Optional)</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Routine Slot</label>
                    <select
                      className="input"
                      value={timerForm.session_slot}
                      onChange={(e) => setTimerForm({ ...timerForm, session_slot: e.target.value })}
                    >
                      <option value="dsa_session">Session 1: DSA</option>
                      <option value="genai_session_1">Session 2: GenAI Testing</option>
                      <option value="genai_session_2">Session 3: GenAI Testing</option>
                      <option value="gate_session">Session 4: GATE</option>
                      <option value="optional_session">Session 5: Optional</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Session Title</label>
                    <input
                      className="input"
                      placeholder="e.g., Sliding Window Problems"
                      value={timerForm.title}
                      onChange={(e) => setTimerForm({ ...timerForm, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Target (minutes)</label>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      className="input"
                      value={timerForm.target_minutes}
                      onChange={(e) => setTimerForm({ ...timerForm, target_minutes: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={startTimer} className="btn-primary">
                    <Play className="h-4 w-4" /> Start Timer
                  </button>
                  <button onClick={() => setShowManualSession(true)} className="btn-secondary">
                    <Plus className="h-4 w-4" /> Log Manual Session
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Session History */}
          <div className="card p-5">
            <h3 className="font-semibold text-base mb-3">Study Session History</h3>
            {sessions.length === 0 ? (
              <p className="text-sm text-slate-500">No study sessions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Title</th>
                      <th className="py-2 pr-3">Duration</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                        <td className="py-2 pr-3 text-xs text-slate-500 whitespace-nowrap">{s.date}</td>
                        <td className="py-2 pr-3 uppercase text-xs font-semibold text-blue-500">{s.category}</td>
                        <td className="py-2 pr-3">{s.title}</td>
                        <td className="py-2 pr-3 text-xs">{s.duration_minutes} min</td>
                        <td className="py-2 pr-3">
                          <span className={`text-xs font-medium ${s.completed ? 'text-emerald-500' : 'text-slate-400'}`}>
                            {s.completed ? 'Completed' : s.status}
                          </span>
                        </td>
                        <td className="py-2 text-right">
                          <button
                            onClick={() => setDeleteConfirm({ url: `/api/study/sessions/${s.id}`, label: s.title })}
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DSA TAB */}
      {tab === 'dsa' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => setShowDsaModal(true)} className="btn-primary">
              <Plus className="h-4 w-4" /> Add DSA Problem
            </button>
          </div>
          <div className="card p-5 overflow-x-auto">
            {dsaItems.length === 0 ? (
              <p className="text-sm text-slate-500">No DSA problems logged yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                    <th className="py-2 pr-3">Problem</th>
                    <th className="py-2 pr-3">Topic</th>
                    <th className="py-2 pr-3">Difficulty</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Revision</th>
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {dsaItems.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                      <td className="py-2.5 pr-3 font-medium">
                        {p.problem_name}
                        <span className="block text-[11px] text-slate-500">{p.platform}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{p.topic}</td>
                      <td className="py-2.5 pr-3 text-xs">{p.difficulty}</td>
                      <td className="py-2.5 pr-3 text-xs">
                        <span className={p.solved ? 'text-emerald-500 font-medium' : 'text-amber-500'}>
                          {p.solved ? 'Solved' : 'Unsolved'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{p.revision_status}</td>
                      <td className="py-2.5 pr-3 text-xs">{p.time_spent_min}m</td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => setDeleteConfirm({ url: `/api/study/dsa/${p.id}`, label: p.problem_name })}
                          className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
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
        </div>
      )}

      {/* GENAI TAB */}
      {tab === 'genai' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => setShowGenaiModal(true)} className="btn-primary">
              <Plus className="h-4 w-4" /> Add GenAI Testing Topic
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {genaiItems.length === 0 ? (
              <div className="card p-6 md:col-span-2 text-sm text-slate-500">
                No GenAI Testing topics logged yet.
              </div>
            ) : (
              genaiItems.map((g) => (
                <div key={g.id} className="card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-violet-500">{g.category}</span>
                      <h3 className="font-semibold text-sm">{g.topic}</h3>
                    </div>
                    <button
                      onClick={() => setDeleteConfirm({ url: `/api/study/genai/${g.id}`, label: g.topic })}
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {g.concepts_learned && <p className="text-xs text-slate-600 dark:text-slate-300">{g.concepts_learned}</p>}
                  <div className="flex items-center justify-between text-xs pt-1 text-slate-500">
                    <span>{g.completion_status} · {g.time_spent_min} min</span>
                    <span>Confidence: {g.confidence_level}/5</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* GATE TAB */}
      {tab === 'gate' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-xs text-amber-600 dark:text-amber-300">
            <span>Note: GATE 2027 is secondary priority. Do not let it override DSA & GenAI Testing sessions.</span>
            <button onClick={() => setShowGateModal(true)} className="btn-primary py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add GATE Topic
            </button>
          </div>
          <div className="card p-5 overflow-x-auto">
            {gateItems.length === 0 ? (
              <p className="text-sm text-slate-500">No GATE topics logged yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                    <th className="py-2 pr-3">Subject</th>
                    <th className="py-2 pr-3">Topic</th>
                    <th className="py-2 pr-3">PYQs</th>
                    <th className="py-2 pr-3">Accuracy</th>
                    <th className="py-2 pr-3">Revision</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {gateItems.map((gt) => {
                    const acc = gt.pyq_attempted > 0 ? Math.round((gt.correct_answers / gt.pyq_attempted) * 100) : 0;
                    return (
                      <tr key={gt.id} className="border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                        <td className="py-2.5 pr-3 text-xs font-medium">{gt.subject}</td>
                        <td className="py-2.5 pr-3">{gt.topic}</td>
                        <td className="py-2.5 pr-3 text-xs">
                          {gt.correct_answers}/{gt.pyq_attempted} ({gt.incorrect_answers} wrong)
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-emerald-500">{acc}%</td>
                        <td className="py-2.5 pr-3 text-xs">{gt.revision_status}</td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => setDeleteConfirm({ url: `/api/study/gate/${gt.id}`, label: gt.topic })}
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <Modal open={showManualSession} onClose={() => setShowManualSession(false)} title="Log Manual Study Session">
        <form onSubmit={submitManualSession} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Date</label>
              <input type="date" required className="input" value={manualSession.date} onChange={(e) => setManualSession({ ...manualSession, date: e.target.value })} />
            </div>
            <div>
              <label className="label">Duration (min)</label>
              <input type="number" min={1} max={600} required className="input" value={manualSession.duration_minutes} onChange={(e) => setManualSession({ ...manualSession, duration_minutes: Number(e.target.value) })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Category</label>
              <select className="input" value={manualSession.category} onChange={(e) => setManualSession({ ...manualSession, category: e.target.value })}>
                <option value="dsa">DSA</option>
                <option value="genai">GenAI Testing</option>
                <option value="gate">GATE</option>
                <option value="revision">Revision</option>
              </select>
            </div>
            <div>
              <label className="label">Linked Slot</label>
              <select className="input" value={manualSession.session_slot} onChange={(e) => setManualSession({ ...manualSession, session_slot: e.target.value })}>
                <option value="dsa_session">DSA Session</option>
                <option value="genai_session_1">GenAI Session 1</option>
                <option value="genai_session_2">GenAI Session 2</option>
                <option value="gate_session">GATE Session</option>
                <option value="optional_session">Optional Session</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Title</label>
            <input className="input" value={manualSession.title} onChange={(e) => setManualSession({ ...manualSession, title: e.target.value })} placeholder="Topic covered" />
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea className="input" rows={2} value={manualSession.notes} onChange={(e) => setManualSession({ ...manualSession, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowManualSession(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Session</button>
          </div>
        </form>
      </Modal>

      <Modal open={showDsaModal} onClose={() => setShowDsaModal(false)} title="Add DSA Problem">
        <form onSubmit={submitDsa} className="space-y-3">
          <div>
            <label className="label">Problem Name</label>
            <input required className="input" value={dsaForm.problem_name} onChange={(e) => setDsaForm({ ...dsaForm, problem_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">Platform</label>
              <input className="input" value={dsaForm.platform} onChange={(e) => setDsaForm({ ...dsaForm, platform: e.target.value })} />
            </div>
            <div>
              <label className="label">Topic</label>
              <select className="input" value={dsaForm.topic} onChange={(e) => setDsaForm({ ...dsaForm, topic: e.target.value })}>
                {(meta.dsa_topics.length ? meta.dsa_topics : ['Arrays']).map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Difficulty</label>
              <select className="input" value={dsaForm.difficulty} onChange={(e) => setDsaForm({ ...dsaForm, difficulty: e.target.value })}>
                <option>Easy</option><option>Medium</option><option>Hard</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Time Spent (min)</label>
              <input type="number" className="input" value={dsaForm.time_spent_min} onChange={(e) => setDsaForm({ ...dsaForm, time_spent_min: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Revision Status</label>
              <select className="input" value={dsaForm.revision_status} onChange={(e) => setDsaForm({ ...dsaForm, revision_status: e.target.value })}>
                <option>Not Needed</option><option>Needs Revision</option><option>Revised</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={dsaForm.solved} onChange={(e) => setDsaForm({ ...dsaForm, solved: e.target.checked })} />
            Solved
          </label>
          <div>
            <label className="label">Approach</label>
            <textarea className="input" rows={2} value={dsaForm.approach} onChange={(e) => setDsaForm({ ...dsaForm, approach: e.target.value })} />
          </div>
          <div>
            <label className="label">Mistakes</label>
            <textarea className="input" rows={2} value={dsaForm.mistakes} onChange={(e) => setDsaForm({ ...dsaForm, mistakes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowDsaModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add Problem</button>
          </div>
        </form>
      </Modal>

      <Modal open={showGenaiModal} onClose={() => setShowGenaiModal(false)} title="Add GenAI Testing Topic">
        <form onSubmit={submitGenai} className="space-y-3">
          <div>
            <label className="label">Topic</label>
            <input required className="input" value={genaiForm.topic} onChange={(e) => setGenaiForm({ ...genaiForm, topic: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Category</label>
              <select className="input" value={genaiForm.category} onChange={(e) => setGenaiForm({ ...genaiForm, category: e.target.value })}>
                {(meta.genai_categories.length ? meta.genai_categories : ['RAG testing']).map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Status</label>
              <select className="input" value={genaiForm.completion_status} onChange={(e) => setGenaiForm({ ...genaiForm, completion_status: e.target.value })}>
                <option>Not Started</option><option>In Progress</option><option>Completed</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Time Spent (min)</label>
              <input type="number" className="input" value={genaiForm.time_spent_min} onChange={(e) => setGenaiForm({ ...genaiForm, time_spent_min: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Confidence (1–5)</label>
              <input type="number" min={1} max={5} className="input" value={genaiForm.confidence_level} onChange={(e) => setGenaiForm({ ...genaiForm, confidence_level: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="label">Concepts Learned</label>
            <textarea className="input" rows={2} value={genaiForm.concepts_learned} onChange={(e) => setGenaiForm({ ...genaiForm, concepts_learned: e.target.value })} />
          </div>
          <div>
            <label className="label">Practical Exercises</label>
            <textarea className="input" rows={2} value={genaiForm.practical_exercises} onChange={(e) => setGenaiForm({ ...genaiForm, practical_exercises: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowGenaiModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Topic</button>
          </div>
        </form>
      </Modal>

      <Modal open={showGateModal} onClose={() => setShowGateModal(false)} title="Add GATE 2027 Topic">
        <form onSubmit={submitGate} className="space-y-3">
          <div>
            <label className="label">Subject</label>
            <select className="input" value={gateForm.subject} onChange={(e) => setGateForm({ ...gateForm, subject: e.target.value })}>
              {(meta.gate_subjects.length ? meta.gate_subjects : ['Operating System']).map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Topic</label>
            <input required className="input" value={gateForm.topic} onChange={(e) => setGateForm({ ...gateForm, topic: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">PYQs Attempted</label>
              <input type="number" className="input" value={gateForm.pyq_attempted} onChange={(e) => setGateForm({ ...gateForm, pyq_attempted: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Correct</label>
              <input type="number" className="input" value={gateForm.correct_answers} onChange={(e) => setGateForm({ ...gateForm, correct_answers: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Incorrect</label>
              <input type="number" className="input" value={gateForm.incorrect_answers} onChange={(e) => setGateForm({ ...gateForm, incorrect_answers: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="label">Concepts Studied</label>
            <textarea className="input" rows={2} value={gateForm.concepts_studied} onChange={(e) => setGateForm({ ...gateForm, concepts_studied: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowGateModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Topic</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={confirmDelete}
        title="Confirm Deletion"
        message={`Delete "${deleteConfirm?.label}"? This cannot be undone.`}
        confirmText="Delete"
      />
    </div>
  );
};
