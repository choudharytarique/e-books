import { useEffect, useState } from 'react';
import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import BookCard from '../components/BookCard';
import BookSkeleton from '../components/BookSkeleton';

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const author = searchParams.get('author') || '';
  const price = searchParams.get('price') || '';
  const sort = searchParams.get('sort') || 'popular';
  const page = Number(searchParams.get('page') || 1);

  const [searchInput, setSearchInput] = useState(q);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    api
      .get('/api/books/categories')
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    if (author) params.set('author', author);
    if (price) params.set('price', price);
    if (sort) params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '12');

    api
      .get(`/api/books?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setBooks(res.data.books || []);
        setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, category, author, price, sort, page]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const clearAll = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const handleSearch = (e) => {
    e.preventDefault();
    updateParam('q', searchInput.trim());
  };

  const priceOptions = [
    { value: '', label: 'All Prices' },
    { value: 'free', label: 'Free eBooks' },
    { value: 'under199', label: 'Under ₹199' },
    { value: '200to499', label: '₹200 – ₹499' },
    { value: '500plus', label: '₹500+' },
  ];

  const sortOptions = [
    { value: 'popular', label: 'Most Popular' },
    { value: 'newest', label: 'Newest First' },
    { value: 'rating', label: 'Highest Rated' },
    { value: 'price_asc', label: 'Price: Low to High' },
    { value: 'price_desc', label: 'Price: High to Low' },
  ];

  return (
    <div className="page-enter max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl">Explore Digital eBooks</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {pagination.total} {pagination.total === 1 ? 'title' : 'titles'} available in instant PDF format
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2 w-full md:w-auto md:min-w-[360px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, author, topic..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-obsidian-800 border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-cyan-400 text-slate-950 active:scale-95"
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="md:hidden p-2.5 rounded-xl glass-panel"
            aria-label="Toggle filters"
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </form>
      </div>

      {/* Filters & Sort Controls */}
      <div className={`${showMobileFilters ? 'block' : 'hidden md:block'} rounded-2xl glass-panel p-4 space-y-4`}>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => updateParam('category', e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name} ({c.books_count})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Price Range (INR)</label>
            <select
              value={price}
              onChange={(e) => updateParam('price', e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            >
              {priceOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Sort By</label>
            <select
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(q || category || author || price) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-400 inline-flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Active filters:
            </span>
            {q && (
              <button
                onClick={() => updateParam('q', '')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-cyan-400/15 text-cyan-400"
              >
                &ldquo;{q}&rdquo; <X className="w-3 h-3" />
              </button>
            )}
            {author && (
              <button
                onClick={() => updateParam('author', '')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-violet-500/20 text-violet-300"
              >
                Author: {author} <X className="w-3 h-3" />
              </button>
            )}
            <button onClick={clearAll} className="text-xs text-rose-400 hover:underline ml-auto">
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Results Grid */}
      {loading ? (
        <BookSkeleton count={8} />
      ) : books.length === 0 ? (
        <div className="rounded-3xl glass-panel p-12 text-center">
          <h3 className="font-display font-bold text-lg">No matching eBooks found</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Try clearing your filters or searching for another topic.
          </p>
          <button
            onClick={clearAll}
            className="mt-4 px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {books.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
                className="px-4 py-2 rounded-xl glass-panel text-sm font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-slate-500 dark:text-slate-400 px-3">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => updateParam('page', String(page + 1))}
                className="px-4 py-2 rounded-xl glass-panel text-sm font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
