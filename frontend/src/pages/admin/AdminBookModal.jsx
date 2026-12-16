import { useState } from 'react';
import { FileText, Image as ImageIcon, Loader2, UploadCloud, X } from 'lucide-react';
import { adminApi } from '../../api/client';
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isEditing && !pdfFile) {
      return showToast('Please select a PDF file to upload.', 'error');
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
      showToast(res.message || 'eBook saved!', 'success');
      onSaved();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-obsidian-900 border border-white/10 p-5 sm:p-7 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-xl">
            {isEditing ? `Edit eBook: ${book.title}` : 'Upload & Publish New eBook'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Book Title *</label>
              <input
                type="text"
                required
                minLength={2}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Subtitle</label>
              <input
                type="text"
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Author *</label>
              <select
                required
                value={form.author_id}
                onChange={(e) => setForm((f) => ({ ...f, author_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              >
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
                required
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
              >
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
              required
              minLength={10}
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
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

          {/* Android & Desktop File Pickers (Multipart Upload) */}
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block rounded-2xl border border-dashed border-cyan-400/40 bg-obsidian-950/60 p-4 cursor-pointer hover:border-cyan-400 transition-colors">
              <div className="flex items-center gap-3">
                <FileText className="w-6 h-6 text-cyan-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {isEditing ? 'Replace eBook PDF (Optional)' : 'Upload eBook PDF *'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {pdfFile ? `${pdfFile.name} (${(pdfFile.size / 1024 / 1024).toFixed(2)} MB)` : 'Tap to choose .pdf file'}
                  </div>
                </div>
              </div>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>

            <label className="block rounded-2xl border border-dashed border-violet-400/40 bg-obsidian-950/60 p-4 cursor-pointer hover:border-violet-400 transition-colors">
              <div className="flex items-center gap-3">
                <ImageIcon className="w-6 h-6 text-violet-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {isEditing ? 'Replace Cover Image (Optional)' : 'Upload Cover Image'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {coverFile ? coverFile.name : 'JPG, PNG, or WebP'}
                  </div>
                </div>
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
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

          {submitting && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-cyan-300">
                <span>Uploading assets securely...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-cyan-400 transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-white/10 text-sm font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-display font-bold text-sm inline-flex items-center gap-2 disabled:opacity-60"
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
