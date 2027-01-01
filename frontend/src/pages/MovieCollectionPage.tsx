import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Search, Trash2, Upload, Download, Film, Sparkles, RefreshCw } from 'lucide-react';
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
  const [findingPoster, setFindingPoster] = useState(false);
  const [savingMovie, setSavingMovie] = useState(false);
  const [fetchingCardId, setFetchingCardId] = useState<string | null>(null);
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
    setSavingMovie(true);
    try {
      const created = await apiFetch<MovieItem>('/api/movies', {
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
      showToast(
        created.poster_url
          ? 'Movie added with poster!'
          : 'Movie added! (No matching poster found automatically.)'
      );
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingMovie(false);
    }
  };

  const handlePreviewPoster = async () => {
    if (!form.title.trim()) {
      showToast('Enter a movie title first', 'error');
      return;
    }
    setFindingPoster(true);
    try {
      const params = new URLSearchParams({ title: form.title.trim() });
      if (form.release_year) params.set('release_year', form.release_year);
      if (form.language) params.set('language', form.language);
      const res = await apiFetch<{ poster_url: string }>(`/api/movies/poster-preview?${params.toString()}`);
      if (res.poster_url) {
        setForm((prev) => ({ ...prev, poster_url: res.poster_url }));
        showToast('Found a matching movie poster!');
      } else {
        showToast('No poster found automatically — you can paste a URL.', 'error');
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setFindingPoster(false);
    }
  };

  const handleFetchCardPoster = async (m: MovieItem) => {
    setFetchingCardId(m.id);
    try {
      const updated = await apiFetch<MovieItem>(`/api/movies/${m.id}/fetch-poster`, {
        method: 'POST',
      });
      setMovies((prev) => prev.map((item) => (item.id === m.id ? updated : item)));
      showToast(`Poster updated for "${m.title}"!`);
    } catch (err: any) {
      showToast(err.message || 'Could not find a poster', 'error');
    } finally {
      setFetchingCardId(null);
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
            <div key={m.id} className="group card overflow-hidden flex flex-col">
              {m.poster_url ? (
                <div className="relative h-56 w-full bg-slate-900">
                  <img
                    src={m.poster_url}
                    alt={m.title}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                  <button
                    type="button"
                    disabled={fetchingCardId === m.id}
                    onClick={() => handleFetchCardPoster(m)}
                    className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 rounded-lg bg-black/65 p-1.5 text-white hover:bg-black/85 transition"
                    title="Refresh movie poster"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${fetchingCardId === m.id ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              ) : (
                <div className="h-44 w-full bg-slate-100 dark:bg-slate-800/80 flex flex-col items-center justify-center gap-2.5 p-3">
                  <Film className="h-8 w-8 text-slate-400" />
                  <button
                    type="button"
                    disabled={fetchingCardId === m.id}
                    onClick={() => handleFetchCardPoster(m)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2f7cf6]/15 px-3 py-1.5 text-[11px] font-semibold text-[#2f7cf6] hover:bg-[#2f7cf6]/25 transition disabled:opacity-60"
                  >
                    <Sparkles className={`h-3.5 w-3.5 ${fetchingCardId === m.id ? 'animate-pulse' : ''}`} />
                    {fetchingCardId === m.id ? 'Finding...' : 'Fetch Poster'}
                  </button>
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
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">Poster URL (auto-fetched if left blank)</label>
              <button
                type="button"
                disabled={findingPoster}
                onClick={handlePreviewPoster}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2f7cf6] hover:underline disabled:opacity-60"
              >
                <Sparkles className={`h-3 w-3 ${findingPoster ? 'animate-pulse' : ''}`} />
                {findingPoster ? 'Searching...' : 'Auto-Find Poster'}
              </button>
            </div>
            <input className="input" placeholder="Leave blank to auto-fetch or paste https://..." value={form.poster_url} onChange={(e) => setForm({ ...form, poster_url: e.target.value })} />
            {form.poster_url && (
              <div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-2">
                <img src={form.poster_url} alt="Poster preview" className="h-16 w-12 rounded-lg object-cover bg-slate-900 shrink-0" />
                <span className="text-xs text-emerald-500 font-medium">Poster ready!</span>
              </div>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.watched} onChange={(e) => setForm({ ...form, watched: e.target.checked })} />
            Already watched
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={savingMovie} className="btn-primary">
              {savingMovie ? 'Adding...' : 'Add Movie'}
            </button>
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
