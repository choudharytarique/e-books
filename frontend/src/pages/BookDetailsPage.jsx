import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Globe,
  Hash,
  Heart,
  Loader2,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  api,
  apiUrl,
  assetUrl,
  downloadProtectedPdf,
  formatInr,
  getCustomerToken,
  loadRazorpayCheckoutScript,
} from '../api/client';
import BookCard from '../components/BookCard';
import PdfViewer from '../components/PdfViewer';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { shareBookLink } from '../utils/shareBook';

export default function BookDetailsPage() {
  const { slugOrId } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  const [couponCode, setCouponCode] = useState('');
  const [couponPreview, setCouponPreview] = useState(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/books/${slugOrId}`);
      setDetails(res.data);

      // Persist local recently viewed for fast home display
      if (res.data?.book) {
        try {
          const prev = JSON.parse(localStorage.getItem('bookora_recent_books') || '[]');
          const next = [res.data.book, ...prev.filter((b) => b.id !== res.data.book.id)].slice(0, 8);
          localStorage.setItem('bookora_recent_books', JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      }
    } catch (err) {
      showToast(err.message || 'Could not load eBook details.', 'error');
    } finally {
      setLoading(false);
    }
  }, [slugOrId, showToast]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleToggleWishlist = async () => {
    if (!user) {
      showToast('Please sign in to save eBooks to your wishlist.', 'info');
      return navigate('/login', { state: { from: `/books/${slugOrId}` } });
    }
    try {
      const res = await api.post(`/api/wishlist/${details.book.id}`, {});
      setDetails((prev) => ({ ...prev, isWishlisted: res.data.wishlisted }));
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!user) {
      return navigate('/login', { state: { from: `/books/${slugOrId}` } });
    }
    if (!couponCode.trim()) return;
    setApplyingCoupon(true);
    try {
      const res = await api.post('/api/payments/validate-coupon', {
        bookId: details.book.id,
        couponCode: couponCode.trim(),
      });
      setCouponPreview(res.data);
      showToast(`Coupon ${res.data.code} applied!`, 'success');
    } catch (err) {
      setCouponPreview(null);
      showToast(err.message, 'error');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleBuyOrClaim = async () => {
    if (!user) {
      showToast('Sign in to purchase or claim this eBook.', 'info');
      return navigate('/login', { state: { from: `/books/${slugOrId}` } });
    }

    const finalPrice = couponPreview ? couponPreview.final_amount_inr : details.book.effective_price_inr;

    if (details.book.is_free || finalPrice === 0) {
      setProcessingPayment(true);
      try {
        const res = await api.post('/api/payments/claim-free', {
          bookId: details.book.id,
          couponCode: couponPreview?.code || undefined,
        });
        showToast(res.message, 'success');
        await loadDetails();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setProcessingPayment(false);
      }
      return;
    }

    setProcessingPayment(true);
    try {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout. Check your internet connection.');
      }

      const orderRes = await api.post('/api/payments/create-order', {
        bookId: details.book.id,
        couponCode: couponPreview?.code || undefined,
      });

      const { keyId, razorpayOrderId, amountPaise, currency, book: orderBook, customer } = orderRes.data;

      const options = {
        key: keyId,
        amount: amountPaise,
        currency,
        name: 'E-BOOKS',
        description: orderBook.title,
        order_id: razorpayOrderId,
        prefill: {
          name: customer.name,
          email: customer.email,
          contact: customer.phone || '',
        },
        theme: { color: '#00F0FF' },
        handler: async (response) => {
          try {
            const verifyRes = await api.post('/api/payments/verify', {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            showToast(verifyRes.message || 'Payment verified! eBook unlocked.', 'success');
            await loadDetails();
          } catch (verifyErr) {
            showToast(verifyErr.message || 'Payment verification failed.', 'error');
          } finally {
            setProcessingPayment(false);
          }
        },
        modal: {
          ondismiss: async () => {
            await api
              .post('/api/payments/failure', {
                razorpay_order_id: razorpayOrderId,
                cancelled: true,
                reason: 'Checkout dismissed by customer',
              })
              .catch(() => {});
            setProcessingPayment(false);
            showToast('Checkout cancelled.', 'info');
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async (resp) => {
        await api
          .post('/api/payments/failure', {
            razorpay_order_id: razorpayOrderId,
            razorpay_payment_id: resp?.error?.metadata?.payment_id || null,
            cancelled: false,
            reason: resp?.error?.description || 'Razorpay payment failed',
          })
          .catch(() => {});
        setProcessingPayment(false);
        showToast(resp?.error?.description || 'Payment failed. Please try again.', 'error');
      });

      rzp.open();
    } catch (err) {
      setProcessingPayment(false);
      showToast(err.message || 'Unable to start Razorpay checkout.', 'error');
    }
  };

  const handleDownload = async () => {
    if (!user) return navigate('/login');
    setDownloading(true);
    try {
      await downloadProtectedPdf(details.book.id, details.book.slug || details.book.title);
      showToast('eBook PDF download started!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) return navigate('/login', { state: { from: `/books/${slugOrId}` } });
    setSubmittingReview(true);
    try {
      await api.post(`/api/books/${details.book.id}/reviews`, {
        rating: reviewRating,
        title: reviewTitle.trim() || null,
        comment: reviewComment.trim(),
      });
      showToast('Review submitted!', 'success');
      setReviewTitle('');
      setReviewComment('');
      await loadDetails();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (!details?.book) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display font-bold text-2xl">eBook not found</h1>
        <Link to="/explore" className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-semibold">
          Browse Catalog
        </Link>
      </div>
    );
  }

  const { book, reviews, isPurchased, isWishlisted, canReadFull, readingProgress, related } = details;
  const displayPrice = couponPreview ? couponPreview.final_amount_inr : book.effective_price_inr;

  return (
    <div className="page-enter max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-12">
      {/* Main Product Showcase */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Cover + Preview Trigger */}
        <div className="lg:col-span-4 space-y-4">
          <div className="book-3d-wrapper rounded-3xl glass-panel p-4">
            <div className="aspect-[5/7] rounded-2xl overflow-hidden bg-obsidian-950 book-3d-cover shadow-2xl">
              {book.cover_url ? (
                <img src={assetUrl(book.cover_url)} alt={book.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <BookOpen className="w-16 h-16 text-cyan-400" />
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setShowPreviewModal(true)}
              className="flex-1 py-3.5 px-4 rounded-2xl glass-panel font-display font-bold text-sm inline-flex items-center justify-center gap-2 hover:border-cyan-400/50 active:scale-95 transition-all"
            >
              <Eye className="w-4 h-4 text-cyan-400" />
              <span>Preview First {book.preview_pages_count} Pages</span>
            </button>
            <button
              type="button"
              onClick={() => shareBookLink(book, showToast, { pdfPreview: true })}
              title="Share sample PDF link"
              aria-label="Share sample PDF link"
              className="py-3.5 px-4 rounded-2xl glass-panel font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 hover:border-cyan-400/50 active:scale-95 transition-all"
            >
              <Share2 className="w-4 h-4 text-cyan-400" />
              <span>Share PDF</span>
            </button>
          </div>
        </div>

        {/* Right: Details, Pricing & Actions */}
        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/explore?category=${encodeURIComponent(book.category_slug)}`}
                className="px-3 py-1 rounded-full text-xs font-bold bg-cyan-400/15 text-cyan-500 dark:text-cyan-300"
              >
                {book.category_name}
              </Link>
              {book.is_bestseller && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-violet-500/20 text-violet-300">
                  Bestseller
                </span>
              )}
              {isPurchased && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Owned in Library
                </span>
              )}
            </div>

            <h1 className="font-display font-bold text-2xl sm:text-4xl text-slate-900 dark:text-white leading-tight">
              {book.title}
            </h1>
            {book.subtitle && <p className="text-base sm:text-lg text-slate-500 dark:text-slate-300">{book.subtitle}</p>}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
              <span>
                By{' '}
                <Link to={`/explore?author=${encodeURIComponent(book.author_slug)}`} className="font-semibold text-cyan-500 hover:underline">
                  {book.author_name}
                </Link>
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                <Star className="w-4 h-4 fill-amber-400" />
                {Number(book.avg_rating || 0).toFixed(1)}
                <span className="text-slate-400 font-normal">({book.ratings_count} reviews)</span>
              </span>
            </div>
          </div>

          {/* Pricing & Buy Box */}
          <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-display font-bold text-3xl text-slate-900 dark:text-white">
                {formatInr(displayPrice)}
              </span>
              {!book.is_free && book.discount_percent > 0 && (
                <>
                  <span className="text-lg text-slate-400 line-through">{formatInr(book.price_inr)}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400">
                    Save {book.discount_percent}%
                  </span>
                </>
              )}
              <span className="ml-auto text-xs text-slate-400">Instant PDF Download & Reader</span>
            </div>

            {!canReadFull && !book.is_free && (
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <div className="relative flex-1 max-w-xs">
                  <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Have a coupon? (e.g. WELCOME20)"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-xs sm:text-sm uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={applyingCoupon}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/10"
                >
                  {applyingCoupon ? 'Checking...' : 'Apply'}
                </button>
              </form>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              {canReadFull ? (
                <>
                  <Link
                    to={`/reader/${book.id}`}
                    className="flex-1 py-3.5 px-6 rounded-2xl font-display font-bold text-sm sm:text-base bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 shadow-neon-cyan inline-flex items-center justify-center gap-2 active:scale-95 transition-transform"
                  >
                    <BookOpen className="w-5 h-5" />
                    <span>
                      {readingProgress && readingProgress.current_page > 1
                        ? `Continue Reading (Page ${readingProgress.current_page})`
                        : 'Read Inside E-BOOKS'}
                    </span>
                  </Link>
                  <button
                    onClick={handleDownload}
                    disabled={downloading}
                    className="py-3.5 px-6 rounded-2xl font-display font-bold text-sm glass-panel hover:border-cyan-400/50 inline-flex items-center justify-center gap-2 active:scale-95"
                  >
                    <Download className="w-4 h-4 text-cyan-400" />
                    <span>{downloading ? 'Downloading...' : 'Download PDF'}</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={handleBuyOrClaim}
                  disabled={processingPayment}
                  className="flex-1 py-3.5 px-6 rounded-2xl font-display font-bold text-sm sm:text-base bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 shadow-neon-cyan inline-flex items-center justify-center gap-2 active:scale-95 transition-transform disabled:opacity-60"
                >
                  {processingPayment ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <ShoppingBag className="w-5 h-5" />
                  )}
                  <span>
                    {processingPayment
                      ? 'Initializing...'
                      : book.is_free || displayPrice === 0
                        ? 'Get Free eBook Now'
                        : `Buy Now • ${formatInr(displayPrice)}`}
                  </span>
                </button>
              )}

              <button
                onClick={handleToggleWishlist}
                className={`py-3.5 px-5 rounded-2xl font-semibold text-sm inline-flex items-center justify-center gap-2 border transition-all active:scale-95 ${
                  isWishlisted
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                    : 'glass-panel hover:border-rose-400/40'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-400 text-rose-400' : ''}`} />
                <span>{isWishlisted ? 'Wishlisted' : 'Add to Wishlist'}</span>
              </button>

              <button
                type="button"
                onClick={() => shareBookLink(book, showToast)}
                className="py-3.5 px-5 rounded-2xl glass-panel font-semibold text-sm inline-flex items-center justify-center gap-2 hover:border-cyan-400/50 transition-all active:scale-95"
                title="Share eBook link"
              >
                <Share2 className="w-4 h-4 text-cyan-400" />
                <span>Share</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Secured by Razorpay India (UPI, Cards, NetBanking, Wallets). Instant lifetime library access.</span>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <h2 className="font-display font-bold text-lg">About This eBook</h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {book.description}
            </p>
          </div>

          {/* Publication Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl glass-panel p-3.5">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-cyan-400" /> Pages
              </div>
              <div className="font-display font-bold mt-1">{book.pages_count} Pages</div>
            </div>
            <div className="rounded-2xl glass-panel p-3.5">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-cyan-400" /> Language
              </div>
              <div className="font-display font-bold mt-1">{book.language}</div>
            </div>
            <div className="rounded-2xl glass-panel p-3.5">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" /> Published
              </div>
              <div className="font-display font-bold mt-1">{book.published_year || '2026'}</div>
            </div>
            <div className="rounded-2xl glass-panel p-3.5">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-cyan-400" /> Publisher
              </div>
              <div className="font-display font-bold mt-1 truncate">{book.publisher || 'E-BOOKS'}</div>
            </div>
          </div>
          {book.isbn && <p className="text-xs text-slate-400">ISBN: {book.isbn}</p>}
        </div>
      </div>

      {/* Ratings & Reviews */}
      <section className="grid lg:grid-cols-12 gap-8 pt-4 border-t border-slate-200 dark:border-white/10">
        <div className="lg:col-span-5">
          <h2 className="font-display font-bold text-xl mb-3">Write a Review</h2>
          <form onSubmit={handleSubmitReview} className="rounded-3xl glass-panel p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Your Rating</label>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-1.5 rounded-lg hover:bg-white/5"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-500'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Headline (optional)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            />
            <textarea
              required
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share what you learned from this eBook..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            />
            <button
              type="submit"
              disabled={submittingReview}
              className="w-full py-3 rounded-xl font-semibold text-sm bg-cyan-400 text-slate-950 active:scale-95 disabled:opacity-50"
            >
              {submittingReview ? 'Submitting...' : 'Post Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display font-bold text-xl">Reader Reviews ({reviews.length})</h2>
          {reviews.length === 0 ? (
            <div className="rounded-2xl glass-panel p-6 text-sm text-slate-400">
              No reviews yet. Be the first reader to review this eBook!
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-2xl glass-panel p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm flex items-center gap-2">
                      <span>{rev.user_name}</span>
                      {Boolean(rev.is_verified_purchase) && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold">
                          Verified Buyer
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-amber-400" />
                      ))}
                    </div>
                  </div>
                  {rev.title && <div className="font-semibold text-sm">{rev.title}</div>}
                  <p className="text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Related eBooks */}
      {related?.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display font-bold text-xl">More in {book.category_name}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {related.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}

      {/* Embedded PDF Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-[85] bg-black/85 backdrop-blur-md flex flex-col">
          <div className="flex-1 relative">
            <PdfViewer
              url={apiUrl(`/api/books/${book.id}/preview`)}
              authToken={getCustomerToken()}
              title={`${book.title} — Preview`}
              isPreview={!canReadFull}
              headerExtra={
                <button
                  onClick={() => setShowPreviewModal(false)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
