import { BookOpen, Share2, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { assetUrl, formatInr } from '../api/client';
import { useToast } from '../context/ToastContext';
import { shareBookLink } from '../utils/shareBook';

export default function BookCard({ book }) {
  const { showToast } = useToast();
  const hasDiscount = !book.is_free && book.discount_percent > 0;
  const coverSrc = assetUrl(book.cover_url);

  return (
    <Link
      to={`/books/${book.slug || book.id}`}
      className="group book-3d-wrapper flex flex-col rounded-2xl glass-panel p-3 transition-all duration-200 hover:border-cyan-400/50 hover:shadow-neon-cyan active:scale-[0.98]"
    >
      <div className="relative aspect-[5/7] w-full rounded-xl overflow-hidden bg-obsidian-800 book-3d-cover">
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={book.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-obsidian-800 to-obsidian-950">
            <BookOpen className="w-10 h-10 text-cyan-400 mb-2" />
            <span className="text-xs font-semibold text-slate-200 line-clamp-2">{book.title}</span>
          </div>
        )}

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          {book.is_free ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/90 text-slate-950 shadow">
              Free
            </span>
          ) : hasDiscount ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-400 text-slate-950 shadow">
              {book.discount_percent}% OFF
            </span>
          ) : null}
          {book.is_bestseller && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-600/90 text-white shadow">
              Bestseller
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            shareBookLink(book, showToast);
          }}
          title="Share eBook link"
          aria-label="Share eBook link"
          className="absolute top-2 right-2 p-2 rounded-full bg-slate-950/75 text-white hover:text-cyan-300 hover:bg-slate-950 shadow transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-3 flex-1 flex flex-col">
        <span className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 truncate">
          {book.category_name}
        </span>
        <h3 className="mt-0.5 font-display font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-cyan-500 dark:group-hover:text-cyan-300 transition-colors">
          {book.title}
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">{book.author_name}</p>

        <div className="mt-auto pt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              {formatInr(book.effective_price_inr)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-slate-400 line-through">{formatInr(book.price_inr)}</span>
            )}
          </div>
          <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-500">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            <span>{Number(book.avg_rating || 0).toFixed(1)}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
