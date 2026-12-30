import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Search, Trash2, Upload, Download, Film } from 'lucide-react';
import { apiFetch, downloadCsv } from '../api/client';
import { MovieItem } from '../types';
import { Modal, ConfirmDialog } from '../components/Modal';
import { useToast } from '../components/Toast';

const EMPTY_MOVIE = {
  title: '',
  language: 'English',
  genre: 'Drama',
  release_year: '',
  poster_url: '',
  watched: false,
  personal_rating: '',
};

export const MovieCollectionPage: React.FC = () => {
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [stats, setStats] = useState({ total: 0, unwatched: 0, watched: 0 });
  const [genres, setGenres] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [langFilter, setLangFilter] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY_MOVIE);
  const [deleteTarget, setDeleteTarget] = useState<MovieItem | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (genreFilter) params.set('genre', genreFilter);
    if (langFilter) params.set('language', langFilter);
    try {
      const res = await apiFetch(`/api/movies?${params.toString()}`);
      setMovies(res.movies || []);
      setStats(res.stats || { total: 0, unwatched: 0, watched: 0 });
      setGenres(res.filters?.genres || []);
      setLanguages(res.filters?.languages || []);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [search, genreFilter, langFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/movies', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          language: form.language,
          genre: form.genre,
          release_year: form.release_year ? Number(form.release_year) : null,
          poster_url: form.poster_url,
          watched: form.watched,
          personal_rating: form.personal_rating ? Number(form.personal_rating) : null,
        }),
      });
      setShowAdd(false);
      setForm(EMPTY_MOVIE);
      await load();
      showToast('Movie added to collection!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (m: MovieItem) => {
    await apiFetch(`/api/movies/${m.id}`, { method: 'DELETE' });
    await load();
    showToast('Movie removed');
  };

  const toggleWatched = async (m: MovieItem) => {
    await apiFetch(`/api/movies/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ watched: !m.watched }),
    });
    await load();
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{ imported: number }>('/api/movies/import/csv', {
        method: 'POST',
        body: fd,
      });
      await load();
      showToast(`Imported ${res.imported} movies!`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Movie Collection</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {stats.total} total · {stats.unwatched} unwatched · {stats.watched} watched
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleImportCsv} />
          <button onClick={() => fileRef.current?.click()} className="btn-secondary text-xs">
            <Upload className="h-3.5 w-3.5" /> Import CSV
          </button>
          <button
            onClick={() => downloadCsv('/api/movies/export/csv', 'lifeos_2027_movies.csv')}
            className="btn-secondary text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button onClick={() => setShowAdd(true)} className="btn-primary text-xs">
            <Plus className="h-3.5 w-3.5" /> Add Movie
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search movies..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input w-auto" value={genreFilter} onChange={(e) => setGenreFilter(e.target.value)}>
          <option value="">All Genres</option>
          {genres.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select className="input w-auto" value={langFilter} onChange={(e) => setLangFilter(e.target.value)}>
          <option value="">All Languages</option>
          {languages.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </div>

      {movies.length === 0 ? (
        <div className="card p-10 text-center space-y-3">
          <Film className="h-10 w-10 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-500">
            Your movie collection is empty. Add movies manually or import via CSV.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {movies.map((m) => (
            <div key={m.id} className="card overflow-hidden flex flex-col">
              {m.poster_url ? (
                <img src={m.poster_url} alt={m.title} className="h-48 w-full object-cover" />
              ) : (
                <div className="h-36 w-full bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center">
                  <Film className="h-8 w-8 text-slate-400" />
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-sm line-clamp-1">{m.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {m.language} · {m.genre} {m.release_year ? `· ${m.release_year}` : ''}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => toggleWatched(m)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      m.watched ? 'bg-emerald-500/15 text-emerald-500' : 'bg-violet-500/15 text-violet-500'
                    }`}
                  >
                    {m.watched ? 'Watched' : 'Unwatched'}
                  </button>
                  <button
                    onClick={() => setDeleteTarget(m)}
                    className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Movie to Personal Collection">
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label className="label">Movie Title</label>
            <input required className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">Language</label>
              <input className="input" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} />
            </div>
            <div>
              <label className="label">Genre</label>
              <input className="input" value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} />
            </div>
            <div>
              <label className="label">Release Year</label>
              <input type="number" className="input" value={form.release_year} onChange={(e) => setForm({ ...form, release_year: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Poster URL (optional)</label>
            <input className="input" placeholder="https://..." value={form.poster_url} onChange={(e) => setForm({ ...form, poster_url: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.watched} onChange={(e) => setForm({ ...form, watched: e.target.checked })} />
            Already watched
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add Movie</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete Movie"
        message={`Remove "${deleteTarget?.title}" from your collection?`}
      />
    </div>
  );
};
