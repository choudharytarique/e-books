import { useCallback, useEffect, useState } from 'react';
import { BookMarked, BookOpen, Clock, Download, Loader2, Share2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api, assetUrl, downloadProtectedPdf } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { shareBookLink } from '../utils/shareBook';

export default function LibraryPage() {
  const { user, loadingUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState('all');
  const [data, setData] = useState({ library: [], downloaded: [], recentlyOpened: [] });
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);

  const fetchLibrary = useCallback(() => {
    setLoading(true);
    api
      .get('/api/library')
      .then((res) => setData(res.data))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    if (loadingUser) return;
    if (!user) return;
    fetchLibrary();
  }, [user, loadingUser, fetchLibrary]);

  const handleDownload = async (item) => {
    setDownloadingId(item.id);
    try {
      await downloadProtectedPdf(item.id, item.slug || item.title);
      showToast(`Downloaded "${item.title}"`, 'success');
      fetchLibrary();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  if (!loadingUser && !user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <BookMarked className="w-12 h-12 text-cyan-400 mx-auto" />
        <h1 className="font-display font-bold text-2xl">Your Personal Digital Library</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in to access your purchased eBooks, sync reading progress, and download PDFs across devices.
        </p>
        <button
          onClick={() => navigate('/login', { state: { from: '/library' } })}
          className="px-6 py-3 rounded-2xl font-display font-bold bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950"
        >
          Sign In to Library
        </button>
      </div>
    );
  }

  const activeList =
    tab === 'downloaded' ? data.downloaded : tab === 'recent' ? data.recentlyOpened : data.library;

  return (
    <div className="page-enter max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl">My Library</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {data.library.length} purchased • {data.downloaded.length} downloaded
          </p>
        </div>

        <div className="inline-flex p-1 rounded-2xl glass-panel self-start">
          {[
            { id: 'all', label: 'Purchased', icon: BookMarked },
            { id: 'recent', label: 'Recently Opened', icon: Clock },
            { id: 'downloaded', label: 'Downloaded', icon: Download },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  tab === t.id
                    ? 'bg-cyan-400 text-slate-950 shadow'
                    : 'text-slate-500 dark:text-slate-300 hover:text-cyan-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
        </div>
      ) : activeList.length === 0 ? (
        <div className="rounded-3xl glass-panel p-12 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-cyan-400 mx-auto" />
          <h2 className="font-display font-bold text-lg">
            {tab === 'all' ? 'No eBooks in your library yet' : `No ${tab === 'downloaded' ? 'downloaded' : 'recently opened'} eBooks`}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Discover our catalog — including free editions — to start reading inside E-BOOKS.
          </p>
          <Link to="/explore" className="inline-block mt-2 px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-sm">
            Explore Store
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeList.map((item) => (
            <div key={item.id} className="rounded-2xl glass-panel p-4 flex gap-4">
              <Link to={`/books/${item.slug || item.id}`} className="w-24 shrink-0 aspect-[5/7] rounded-xl overflow-hidden bg-obsidian-950">
                {item.cover_url ? (
                  <img src={assetUrl(item.cover_url)} alt={item.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <BookOpen className="w-8 h-8 text-cyan-400" />
                  </div>
                )}
              </Link>

              <div className="flex-1 min-w-0 flex flex-col">
                <span className="text-[11px] font-semibold text-cyan-500 truncate">{item.category_name}</span>
                <Link to={`/books/${item.slug || item.id}`} className="font-display font-bold text-base truncate hover:text-cyan-400">
                  {item.title}
                </Link>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.author_name}</p>

                {/* Progress Bar */}
                <div className="mt-3 space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>
                      Page {item.current_page} / {item.total_pages}
                    </span>
                    <span>{Math.round(item.percentage)}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-violet-500"
                      style={{ width: `${Math.min(100, item.percentage)}%` }}
                    />
                  </div>
                </div>

                <div className="mt-auto pt-3 flex gap-2">
                  <Link
                    to={`/reader/${item.id}`}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-bold bg-cyan-400 text-slate-950 text-center active:scale-95"
                  >
                    {item.current_page > 1 ? 'Continue Reading' : 'Read Now'}
                  </Link>
                  <button
                    onClick={() => handleDownload(item)}
                    disabled={downloadingId === item.id}
                    className="p-2 rounded-xl bg-slate-200 dark:bg-white/10 hover:bg-white/20 active:scale-95"
                    title="Download PDF"
                    aria-label="Download PDF"
                  >
                    {downloadingId === item.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => shareBookLink(item, showToast)}
                    className="p-2 rounded-xl bg-slate-200 dark:bg-white/10 hover:bg-white/20 active:scale-95"
                    title="Share eBook link"
                    aria-label="Share eBook link"
                  >
                    <Share2 className="w-4 h-4 text-cyan-400" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
