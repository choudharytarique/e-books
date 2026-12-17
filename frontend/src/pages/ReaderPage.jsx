import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Loader2, Lock, Share2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, apiUrl, downloadProtectedPdf, getCustomerToken } from '../api/client';
import PdfViewer from '../components/PdfViewer';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { shareBookLink } from '../utils/shareBook';

export default function ReaderPage() {
  const { id } = useParams();
  const { user, loadingUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [book, setBook] = useState(null);
  const [initialPage, setInitialPage] = useState(1);
  const [canRead, setCanRead] = useState(false);
  const [loading, setLoading] = useState(true);
  const saveTimerRef = useRef(null);

  useEffect(() => {
    if (loadingUser) return;
    if (!user) {
      navigate('/login', { state: { from: `/reader/${id}` } });
      return;
    }

    let active = true;
    setLoading(true);
    Promise.all([api.get(`/api/books/${id}`), api.get(`/api/library/${id}/progress`).catch(() => null)])
      .then(([bookRes, progRes]) => {
        if (!active) return;
        setBook(bookRes.data.book);
        setCanRead(Boolean(bookRes.data.canReadFull));
        const savedPage = progRes?.data?.progress?.current_page || bookRes.data.readingProgress?.current_page || 1;
        setInitialPage(savedPage);
      })
      .catch((err) => {
        if (active) showToast(err.message || 'Unable to open eBook.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [id, user, loadingUser, navigate, showToast]);

  const handlePageChange = useCallback(
    (page, totalPages) => {
      if (!canRead || !book) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        api
          .put(`/api/library/${book.id}/progress`, { currentPage: page, totalPages })
          .catch(() => {});
      }, 450);
    },
    [canRead, book]
  );

  if (loading || loadingUser) {
    return (
      <div className="min-h-screen bg-obsidian-900 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (!book || !canRead) {
    return (
      <div className="min-h-screen bg-obsidian-900 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl glass-panel p-8 text-center space-y-4">
          <Lock className="w-12 h-12 text-amber-400 mx-auto" />
          <h1 className="font-display font-bold text-xl">eBook Locked</h1>
          <p className="text-sm text-slate-400">
            Purchase this eBook to unlock the full interactive PDF reader and download access.
          </p>
          <div className="flex gap-3 justify-center">
            <Link to={`/books/${book?.slug || id}`} className="px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-sm">
              View Book
            </Link>
            <Link to="/library" className="px-5 py-2.5 rounded-xl bg-white/10 text-sm font-semibold">
              My Library
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950">
      <PdfViewer
        url={apiUrl(`/api/books/${book.id}/read`)}
        authToken={getCustomerToken()}
        initialPage={initialPage}
        title={book.title}
        onPageChange={handlePageChange}
        headerExtra={
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => navigate('/library')}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              aria-label="Back to Library"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() =>
                downloadProtectedPdf(book.id, book.slug || book.title).catch((err) =>
                  showToast(err.message, 'error')
                )
              }
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-cyan-300"
              title="Download PDF"
              aria-label="Download PDF"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => shareBookLink(book, showToast)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-cyan-300"
              title="Share eBook link"
              aria-label="Share eBook link"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        }
      />
    </div>
  );
}
