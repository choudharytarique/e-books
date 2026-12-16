import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Flame,
  Search,
  Sparkles,
  Tag,
  TrendingUp,
  UserCheck,
  Clock,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api, assetUrl, formatInr } from '../api/client';
import BookCard from '../components/BookCard';
import BookSkeleton from '../components/BookSkeleton';
import { useAuth } from '../context/AuthContext';

function SectionHeader({ title, subtitle, icon: Icon, to }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-4">
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
          {Icon && <Icon className="w-3.5 h-3.5" />}
          <span>{subtitle}</span>
        </div>
        <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white mt-0.5">
          {title}
        </h2>
      </div>
      {to && (
        <Link
          to={to}
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline shrink-0"
        >
          <span>View all</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [localRecent, setLocalRecent] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bookora_recent_books') || '[]');
      if (Array.isArray(saved)) setLocalRecent(saved);
    } catch {
      setLocalRecent([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get('/api/books/home')
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(searchTerm.trim() ? `/explore?q=${encodeURIComponent(searchTerm.trim())}` : '/explore');
  };

  const heroBook = data?.featured?.[0] || data?.recent?.[0];
  const recentlyViewed = data?.recentlyViewed?.length > 0 ? data.recentlyViewed : localRecent;

  return (
    <div className="page-enter max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 space-y-10 sm:space-y-14">
      {/* Futuristic Hero Section */}
      <section className="relative rounded-3xl overflow-hidden glass-panel p-6 sm:p-10 shadow-xl">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 via-transparent to-violet-600/15 pointer-events-none" />
        <div className="relative grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-400/10 border border-cyan-400/30 text-cyan-600 dark:text-cyan-300 text-xs font-bold tracking-wider uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>E-BOOKS • Discover. Read. Grow.</span>
            </div>

            <h1 className="font-display font-bold text-3xl sm:text-5xl leading-[1.1] text-slate-900 dark:text-white">
              Your Next-Gen{' '}
              <span className="neon-gradient-text">Digital Library</span>{' '}
              in India.
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl">
              Discover curated PDF eBooks across AI, startups, finance, and sci-fi. Pay securely in INR (₹) via Razorpay and read anywhere — right inside E-BOOKS.
            </p>

            {/* Mobile + Hero Search Bar */}
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search titles, authors, categories..."
                  className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white dark:bg-obsidian-950/90 border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3.5 rounded-2xl font-display font-bold text-sm bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 shadow-neon-cyan active:scale-95 transition-transform"
              >
                Explore Books
              </button>
            </form>

            {data?.activeCoupons?.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-emerald-400" /> Live Offers:
                </span>
                {data.activeCoupons.map((c) => (
                  <span
                    key={c.code}
                    className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30"
                  >
                    {c.code}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 3D Spotlight Featured Book */}
          {heroBook && (
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <Link
                to={`/books/${heroBook.slug || heroBook.id}`}
                className="book-3d-wrapper group w-full max-w-[300px] rounded-2xl glass-panel p-4 border-cyan-400/30 shadow-neon-cyan"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-cyan-400/15 text-cyan-500 dark:text-cyan-300">
                    Editor&apos;s Spotlight
                  </span>
                  <span className="font-display font-bold text-sm text-emerald-500">
                    {formatInr(heroBook.effective_price_inr)}
                  </span>
                </div>
                <div className="aspect-[5/7] rounded-xl overflow-hidden bg-obsidian-950 book-3d-cover">
                  {heroBook.cover_url ? (
                    <img src={assetUrl(heroBook.cover_url)} alt={heroBook.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <BookOpen className="w-12 h-12 text-cyan-400" />
                    </div>
                  )}
                </div>
                <h3 className="mt-3 font-display font-bold text-base truncate text-slate-900 dark:text-white group-hover:text-cyan-400">
                  {heroBook.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  by {heroBook.author_name}
                </p>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Categories Strip */}
      {data?.categories?.length > 0 && (
        <section>
          <SectionHeader title="Browse Categories" subtitle="Curated Genres" icon={BookOpen} to="/explore" />
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
            {data.categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/explore?category=${encodeURIComponent(cat.slug)}`}
                className="shrink-0 px-4 py-3 rounded-2xl glass-panel hover:border-cyan-400/50 transition-all active:scale-95 min-w-[160px]"
              >
                <div className="font-display font-bold text-sm text-slate-900 dark:text-white">{cat.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {cat.books_count} {Number(cat.books_count) === 1 ? 'eBook' : 'eBooks'}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed (if any) */}
      {recentlyViewed.length > 0 && (
        <section>
          <SectionHeader title="Recently Viewed" subtitle="Pick Up Where You Left Off" icon={Clock} />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {recentlyViewed.slice(0, 4).map((book) => (
              <BookCard key={`rv-${book.id}`} book={book} />
            ))}
          </div>
        </section>
      )}

      {/* Featured Books */}
      <section>
        <SectionHeader title="Featured eBooks" subtitle="Handpicked" icon={Sparkles} to="/explore?sort=popular" />
        {loading ? (
          <BookSkeleton count={4} />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {(data?.featured || []).slice(0, 8).map((book) => (
              <BookCard key={`feat-${book.id}`} book={book} />
            ))}
          </div>
        )}
      </section>

      {/* Special Offers */}
      {data?.offers?.length > 0 && (
        <section>
          <SectionHeader title="Special Deals & Discounts" subtitle="Limited-Time Savings" icon={Tag} to="/explore?sort=price_asc" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {data.offers.slice(0, 4).map((book) => (
              <BookCard key={`offer-${book.id}`} book={book} />
            ))}
          </div>
        </section>
      )}

      {/* Trending & Bestsellers */}
      {data?.trending?.length > 0 && (
        <section>
          <SectionHeader title="Trending Now" subtitle="Most Discovered" icon={Flame} to="/explore?sort=popular" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {data.trending.slice(0, 4).map((book) => (
              <BookCard key={`trend-${book.id}`} book={book} />
            ))}
          </div>
        </section>
      )}

      {data?.bestsellers?.length > 0 && (
        <section>
          <SectionHeader title="Bestsellers" subtitle="Reader Favorites" icon={Award} to="/explore?sort=popular" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {data.bestsellers.slice(0, 4).map((book) => (
              <BookCard key={`best-${book.id}`} book={book} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Added & Recommended */}
      {data?.recent?.length > 0 && (
        <section>
          <SectionHeader title="Recently Added" subtitle="Fresh Releases" icon={TrendingUp} to="/explore?sort=newest" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {data.recent.slice(0, 4).map((book) => (
              <BookCard key={`recent-${book.id}`} book={book} />
            ))}
          </div>
        </section>
      )}

      {data?.recommended?.length > 0 && (
        <section>
          <SectionHeader title="Recommended For You" subtitle="Personalized Picks" icon={Sparkles} to="/explore?sort=rating" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {data.recommended.slice(0, 4).map((book) => (
              <BookCard key={`rec-${book.id}`} book={book} />
            ))}
          </div>
        </section>
      )}

      {/* Popular Authors */}
      {data?.authors?.length > 0 && (
        <section>
          <SectionHeader title="Popular Authors" subtitle="Voices Shaping Ideas" icon={UserCheck} to="/explore" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {data.authors.slice(0, 4).map((author) => (
              <Link
                key={author.id}
                to={`/explore?author=${encodeURIComponent(author.slug)}`}
                className="p-4 rounded-2xl glass-panel hover:border-cyan-400/50 transition-all flex items-start gap-3"
              >
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400 to-violet-600 text-slate-950 font-display font-bold flex items-center justify-center shrink-0">
                  {author.name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                    {author.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                    {author.bio || 'Featured E-BOOKS author'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
