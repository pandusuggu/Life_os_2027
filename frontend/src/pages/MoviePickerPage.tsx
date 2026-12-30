import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clapperboard, Sparkles, CheckCircle2, SkipForward, Film, Lock } from 'lucide-react';
import { apiFetch } from '../api/client';
import { MovieSelection } from '../types';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

export const MoviePickerPage: React.FC = () => {
  const [status, setStatus] = useState<{
    weekend_key: string;
    current_selection: MovieSelection | null;
    unwatched_count: number;
    empty_message: string | null;
    history: MovieSelection[];
  } | null>(null);
  const [rolling, setRolling] = useState(false);
  const [showSkipConfirm, setShowSkipConfirm] = useState(false);
  const [showWatchModal, setShowWatchModal] = useState(false);
  const [rating, setRating] = useState<string>('8.5');
  const { showToast } = useToast();

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/movies/picker/current');
      setStatus(res);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const pickMovie = async () => {
    setRolling(true);
    // Brief cinematic suspense animation
    await new Promise((r) => setTimeout(r, 900));
    try {
      const res = await apiFetch<{ selection: MovieSelection }>('/api/movies/picker/select', {
        method: 'POST',
      });
      showToast(`Selected: ${res.selection.movie_snapshot.title}!`);
      await load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setRolling(false);
    }
  };

  const confirmWatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!status?.current_selection) return;
    try {
      await apiFetch(`/api/movies/picker/${status.current_selection.id}/watch`, {
        method: 'POST',
        body: JSON.stringify({ personal_rating: rating ? Number(rating) : null }),
      });
      setShowWatchModal(false);
      await load();
      showToast('Marked as watched! Added to history.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const confirmSkip = async () => {
    if (!status?.current_selection) return;
    try {
      await apiFetch(`/api/movies/picker/${status.current_selection.id}/skip`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Skipped by user after confirmation' }),
      });
      await load();
      showToast('Selection skipped and recorded in history.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const current = status?.current_selection;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Random Weekend Movie Picker</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Selects exclusively from your personal unwatched collection · One movie per weekend ({status?.weekend_key})
          </p>
        </div>
        <Link to="/movies" className="btn-secondary whitespace-nowrap">
          <Film className="h-4 w-4" /> Manage Collection ({status?.unwatched_count || 0} unwatched)
        </Link>
      </div>

      {/* Main Picker Card */}
      <div className="card p-8 text-center bg-gradient-to-br from-violet-600/10 via-slate-900/5 to-blue-600/10 border-violet-500/20">
        {current ? (
          <div className="max-w-md mx-auto space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-500">
              <Lock className="h-3.5 w-3.5" /> Locked for {current.weekend_key} · {current.status.toUpperCase()}
            </span>

            {current.movie_snapshot.poster_url ? (
              <img
                src={current.movie_snapshot.poster_url}
                alt={current.movie_snapshot.title}
                className="mx-auto h-72 w-48 object-cover rounded-xl shadow-2xl border border-slate-700/60"
              />
            ) : (
              <div className="mx-auto h-64 w-44 rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 flex items-center justify-center">
                <Clapperboard className="h-12 w-12 text-violet-400/70" />
              </div>
            )}

            <div>
              <h2 className="text-2xl font-bold">{current.movie_snapshot.title}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {current.movie_snapshot.language} · {current.movie_snapshot.genre}
                {current.movie_snapshot.release_year ? ` · ${current.movie_snapshot.release_year}` : ''}
              </p>
            </div>

            {current.status === 'selected' && (
              <div className="flex justify-center gap-3 pt-2">
                <button
                  onClick={() => setShowWatchModal(true)}
                  className="btn-primary bg-emerald-600 hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-4 w-4" /> Mark as Watched
                </button>
                <button onClick={() => setShowSkipConfirm(true)} className="btn-secondary text-rose-500">
                  <SkipForward className="h-4 w-4" /> Skip
                </button>
              </div>
            )}
            {current.status === 'watched' && (
              <p className="text-sm font-medium text-emerald-500">
                Watched {current.date_watched ? `on ${current.date_watched}` : ''}
                {current.personal_rating ? ` · Rating: ${current.personal_rating}/10` : ''}
              </p>
            )}
          </div>
        ) : status?.empty_message ? (
          <div className="max-w-md mx-auto py-8 space-y-4">
            <Film className="h-12 w-12 text-slate-400 mx-auto" />
            <p className="text-base font-medium text-slate-600 dark:text-slate-300">
              {status.empty_message}
            </p>
            <Link to="/movies" className="btn-primary">
              Go to My Movie Collection
            </Link>
          </div>
        ) : (
          <div className="py-8 space-y-5">
            <div className={`mx-auto h-20 w-20 rounded-2xl bg-violet-600/20 flex items-center justify-center ${rolling ? 'animate-spin' : ''}`}>
              <Clapperboard className="h-10 w-10 text-violet-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Ready for Weekend Movie Night?</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {status?.unwatched_count || 0} unwatched movies eligible from your personal collection.
              </p>
            </div>
            <button
              onClick={pickMovie}
              disabled={rolling}
              className="btn-primary px-8 py-3.5 text-base font-bold shadow-lg shadow-violet-600/30"
            >
              <Sparkles className="h-5 w-5" />
              {rolling ? 'Selecting...' : 'PICK MY WEEKEND MOVIE'}
            </button>
          </div>
        )}
      </div>

      {/* Selection History */}
      <div className="card p-5">
        <h3 className="font-semibold text-base mb-3">Movie Selection History</h3>
        {!status?.history?.length ? (
          <p className="text-sm text-slate-500">No weekend movie selections yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3">Weekend</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Genre / Lang</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Rating</th>
                </tr>
              </thead>
              <tbody>
                {status.history.map((h) => (
                  <tr key={h.id} className="border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                    <td className="py-2 pr-3 text-xs text-slate-500">{h.weekend_key}</td>
                    <td className="py-2 pr-3 font-medium">{h.movie_snapshot.title}</td>
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {h.movie_snapshot.genre} · {h.movie_snapshot.language}
                    </td>
                    <td className="py-2 pr-3 text-xs capitalize">
                      <span
                        className={
                          h.status === 'watched'
                            ? 'text-emerald-500 font-medium'
                            : h.status === 'skipped'
                            ? 'text-rose-500'
                            : 'text-violet-500 font-medium'
                        }
                      >
                        {h.status}
                      </span>
                    </td>
                    <td className="py-2 text-right text-xs">{h.personal_rating ? `${h.personal_rating}/10` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={showWatchModal} onClose={() => setShowWatchModal(false)} title="Mark Movie as Watched" maxWidth="max-w-sm">
        <form onSubmit={confirmWatch} className="space-y-4">
          <div>
            <label className="label">Personal Rating (0–10)</label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={10}
              className="input"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowWatchModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Confirm Watched</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={showSkipConfirm}
        onClose={() => setShowSkipConfirm(false)}
        onConfirm={confirmSkip}
        title="Skip Weekend Selection?"
        message="Are you sure you want to skip this selected movie? It will be logged in your skip history."
        confirmText="Yes, Skip"
      />
    </div>
  );
};
