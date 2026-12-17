import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Image as ImageIcon, Loader2, UploadCloud, X } from 'lucide-react';
import { adminApi, apiUrl } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export default function AdminBookModal({ book, categories, authors, onClose, onSaved }) {
  const { showToast } = useToast();
  const isEditing = Boolean(book);

  const [form, setForm] = useState({
    title: book?.title || '',
    subtitle: book?.subtitle || '',
    description: book?.description || '',
    author_id: book?.author_id ? String(book.author_id) : authors[0]?.id ? String(authors[0].id) : '',
    category_id: book?.category_id ? String(book.category_id) : categories[0]?.id ? String(categories[0].id) : '',
    price_inr: book?.price_inr ?? 299,
    discount_price_inr: book?.discount_price_inr ?? '',
    is_free: Boolean(book?.is_free),
    language: book?.language || 'English',
    isbn: book?.isbn || '',
    publisher: book?.publisher || 'E-BOOKS Digital Press',
    published_year: book?.published_year || new Date().getFullYear(),
    preview_pages_count: book?.preview_pages_count || 5,
    is_published: book ? Boolean(book.is_published) : true,
    is_featured: Boolean(book?.is_featured),
    is_trending: Boolean(book?.is_trending),
    is_bestseller: Boolean(book?.is_bestseller),
  });

  const [coverFile, setCoverFile] = useState(null);
  const [pdfFile, setPdfFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Pre-warm backend on modal open so Render free tier wakes before submit
  useEffect(() => {
    fetch(apiUrl('/api/health')).catch(() => {});
  }, []);

  // Ensure default author/category populate if loaded asynchronously
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      author_id: prev.author_id || (authors[0]?.id ? String(authors[0].id) : ''),
      category_id: prev.category_id || (categories[0]?.id ? String(categories[0].id) : ''),
    }));
  }, [authors, categories]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const title = form.title.trim();
    const description = form.description.trim();

    if (title.length < 2) {
      const msg = 'Please enter a book title (at least 2 characters).';
      setFormError(msg);
      return showToast(msg, 'error');
    }
    if (!form.author_id) {
      const msg = 'Please select or create an author first.';
      setFormError(msg);
      return showToast(msg, 'error');
    }
    if (!form.category_id) {
      const msg = 'Please select or create a category first.';
      setFormError(msg);
      return showToast(msg, 'error');
    }
    if (description.length < 3) {
      const msg = 'Please enter a short description (at least 3 characters).';
      setFormError(msg);
      return showToast(msg, 'error');
    }
    if (!isEditing && !pdfFile) {
      const msg = 'Please tap "Upload eBook PDF" and choose a PDF file from your phone.';
      setFormError(msg);
      return showToast(msg, 'error');
    }

    const maxPdfBytes = 50 * 1024 * 1024;
    const maxCoverBytes = 5 * 1024 * 1024;
    if (pdfFile) {
      if (pdfFile.size > maxPdfBytes) {
        const sizeMb = (pdfFile.size / (1024 * 1024)).toFixed(1);
        const msg = `This PDF is ${sizeMb} MB, which exceeds the 50 MB upload limit. Please compress the PDF under 50 MB first.`;
        setFormError(msg);
        return showToast(msg, 'error');
      }
      try {
        const headerBytes = new Uint8Array(await pdfFile.slice(0, 5).arrayBuffer());
        const headerText = String.fromCharCode(...headerBytes);
        if (headerText !== '%PDF-') {
          const msg = 'Selected file could not be verified as a PDF. Move it to Downloads on your phone and pick it again.';
          setFormError(msg);
          return showToast(msg, 'error');
        }
      } catch {
        const msg = 'Your browser could not read the selected PDF. Save it to internal Downloads storage and pick it again.';
        setFormError(msg);
        return showToast(msg, 'error');
      }
    }
    if (coverFile && coverFile.size > maxCoverBytes) {
      const sizeMb = (coverFile.size / (1024 * 1024)).toFixed(1);
      const msg = `Cover image is ${sizeMb} MB (max 5 MB). Please choose a smaller image.`;
      setFormError(msg);
      return showToast(msg, 'error');
    }

    if (!form.is_free && form.discount_price_inr !== '' && form.discount_price_inr !== null) {
      if (Number(form.discount_price_inr) >= Number(form.price_inr)) {
        const msg = 'Discount price must be lower than the regular price.';
        setFormError(msg);
        return showToast(msg, 'error');
      }
    }

    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (v !== null && v !== undefined) {
        fd.append(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
      }
    });
    if (coverFile) fd.append('cover', coverFile);
    if (pdfFile) fd.append('pdf', pdfFile);

    setSubmitting(true);
    setUploadProgress(0);
    try {
      const endpoint = isEditing ? `/api/admin/books/${book.id}` : '/api/admin/books';
      const method = isEditing ? 'PUT' : 'POST';
      const res = await adminApi.uploadWithProgress(endpoint, {
        method,
        formData: fd,
        onProgress: setUploadProgress,
      });
      showToast(res.message || 'eBook published!', 'success');
      onSaved();
    } catch (err) {
      const msg = err.message || 'Upload failed. Please check your connection and try again.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-obsidian-900 border border-white/10 p-5 sm:p-7 pb-8 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-xl">
            {isEditing ? `Edit eBook: ${book.title}` : 'Upload & Publish New eBook'}
          </h2>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Book Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Enter eBook title"
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Subtitle</label>
              <input
                type="text"
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                placeholder="Optional subtitle"
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Author *</label>
              <select
                value={form.author_id}
                onChange={(e) => setForm((f) => ({ ...f, author_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              >
                {authors.length === 0 && <option value="">No authors yet</option>}
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Category *</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              >
                {categories.length === 0 && <option value="">No categories yet</option>}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Description *</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Write a summary of this eBook..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
            />
          </div>

          {/* Pricing */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            <label className="flex items-center gap-2 text-sm py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_free}
                onChange={(e) => setForm((f) => ({ ...f, is_free: e.target.checked }))}
                className="w-4 h-4 accent-cyan-400"
              />
              <span>Free eBook</span>
            </label>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Price (₹ INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                disabled={form.is_free}
                value={form.is_free ? 0 : form.price_inr}
                onChange={(e) => setForm((f) => ({ ...f, price_inr: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm disabled:opacity-40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Discount Price (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                disabled={form.is_free}
                value={form.is_free ? '' : form.discount_price_inr}
                onChange={(e) => setForm((f) => ({ ...f, discount_price_inr: e.target.value }))}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm disabled:opacity-40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Preview Pages</label>
              <input
                type="number"
                min={1}
                max={50}
                value={form.preview_pages_count}
                onChange={(e) => setForm((f) => ({ ...f, preview_pages_count: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Language</label>
              <input
                type="text"
                value={form.language}
                onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Year</label>
              <input
                type="number"
                value={form.published_year}
                onChange={(e) => setForm((f) => ({ ...f, published_year: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Publisher</label>
              <input
                type="text"
                value={form.publisher}
                onChange={(e) => setForm((f) => ({ ...f, publisher: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">ISBN</label>
              <input
                type="text"
                value={form.isbn}
                onChange={(e) => setForm((f) => ({ ...f, isbn: e.target.value }))}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
          </div>

          {/* Mobile-Reliable File Pickers (direct full-area overlay input for Android/iOS) */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="relative overflow-hidden rounded-2xl border border-dashed border-cyan-400/50 bg-obsidian-950/70 p-4 hover:border-cyan-400 transition-colors active:scale-[0.99]">
              <input
                type="file"
                accept=".pdf,application/pdf,application/x-pdf"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  setPdfFile(picked);
                  if (picked) setFormError('');
                }}
                aria-label="Upload eBook PDF"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
              <div className="flex items-center gap-3 pointer-events-none">
                {pdfFile ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                ) : (
                  <FileText className="w-6 h-6 text-cyan-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {isEditing ? 'Replace eBook PDF (Optional)' : 'Upload eBook PDF *'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {pdfFile
                      ? `${pdfFile.name || 'PDF selected'} (${(pdfFile.size / 1024 / 1024).toFixed(2)} MB)`
                      : 'Tap here to choose .pdf file'}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-dashed border-violet-400/50 bg-obsidian-950/70 p-4 hover:border-violet-400 transition-colors active:scale-[0.99]">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  setCoverFile(picked);
                  if (picked) setFormError('');
                }}
                aria-label="Upload Cover Image"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
              <div className="flex items-center gap-3 pointer-events-none">
                {coverFile ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-violet-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {isEditing ? 'Replace Cover Image (Optional)' : 'Upload Cover Image'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {coverFile ? coverFile.name || 'Image selected' : 'Tap here for JPG, PNG, or WebP'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Flags */}
          <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold">
            {[
              { key: 'is_published', label: 'Publish Immediately' },
              { key: 'is_featured', label: 'Featured' },
              { key: 'is_trending', label: 'Trending' },
              { key: 'is_bestseller', label: 'Bestseller' },
            ].map((flag) => (
              <label key={flag.key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form[flag.key]}
                  onChange={(e) => setForm((f) => ({ ...f, [flag.key]: e.target.checked }))}
                  className="w-4 h-4 accent-cyan-400"
                />
                <span>{flag.label}</span>
              </label>
            ))}
          </div>

          {formError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {submitting && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-cyan-300">
                <span>
                  {uploadProgress >= 100 ? 'Saving to cloud storage...' : 'Uploading assets securely...'}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-cyan-400 transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-5 py-3 rounded-xl bg-white/10 text-sm font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-display font-bold text-sm inline-flex items-center gap-2 disabled:opacity-60 active:scale-95"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
              <span>{submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Upload & Publish'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
