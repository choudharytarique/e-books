import { useEffect, useState } from 'react';
import { Heart, Loader2, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api, assetUrl, formatInr } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function WishlistPage() {
  const { user, loadingUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (loadingUser) return;
    if (!user) return;
    setLoading(true);
    api
      .get('/api/wishlist')
      .then((res) => setItems(res.data.wishlist || []))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [user, loadingUser, showToast]);

  const removeItem = async (bookId) => {
    try {
      await api.delete(`/api/wishlist/${bookId}`);
      setItems((prev) => prev.filter((i) => i.id !== bookId));
      showToast('Removed from Wishlist.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!loadingUser && !user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <Heart className="w-12 h-12 text-rose-400 mx-auto" />
        <h1 className="font-display font-bold text-2xl">Save eBooks for Later</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in to manage your E-BOOKS wishlist across Android and desktop.
        </p>
        <button
          onClick={() => navigate('/login', { state: { from: '/wishlist' } })}
          className="px-6 py-3 rounded-2xl font-display font-bold bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="page-enter max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl">My Wishlist</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{items.length} saved eBooks</p>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl glass-panel p-12 text-center space-y-3">
          <Heart className="w-10 h-10 text-rose-400 mx-auto" />
          <h2 className="font-display font-bold text-lg">Your Wishlist is empty</h2>
          <Link to="/explore" className="inline-block mt-2 px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-sm">
            Discover eBooks
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div key={item.id} className="rounded-2xl glass-panel p-4 flex gap-4">
              <Link to={`/books/${item.slug || item.id}`} className="w-20 shrink-0 aspect-[5/7] rounded-xl overflow-hidden bg-obsidian-950">
                {item.cover_url && <img src={assetUrl(item.cover_url)} alt={item.title} className="w-full h-full object-cover" />}
              </Link>
              <div className="flex-1 min-w-0 flex flex-col">
                <Link to={`/books/${item.slug || item.id}`} className="font-display font-bold text-base truncate hover:text-cyan-400">
                  {item.title}
                </Link>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.author_name}</p>
                <div className="mt-2 font-display font-bold text-base text-cyan-500">
                  {formatInr(item.effective_price_inr)}
                </div>
                <div className="mt-auto pt-3 flex gap-2">
                  <Link
                    to={`/books/${item.slug || item.id}`}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-bold bg-cyan-400 text-slate-950 text-center"
                  >
                    View & Buy
                  </Link>
                  <button
                    onClick={() => removeItem(item.id)}
                    className="p-2 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                    aria-label="Remove from wishlist"
                  >
                    <Trash2 className="w-4 h-4" />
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
