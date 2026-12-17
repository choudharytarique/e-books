import { apiUrl, formatInr } from '../api/client';

export function getBookShareUrl(book) {
  if (!book) return window.location.origin;
  const slugOrId = book.slug || book.id;
  return `${window.location.origin}/books/${encodeURIComponent(slugOrId)}`;
}

export function getBookPdfShareUrl(book) {
  if (!book) return window.location.origin;
  return apiUrl(`/api/books/${book.id}/preview`);
}

async function copyTextFallback(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

export async function shareBookLink(book, showToast, { pdfPreview = false } = {}) {
  if (!book) return;
  const url = pdfPreview ? getBookPdfShareUrl(book) : getBookShareUrl(book);
  const priceLabel = book.is_free || Number(book.effective_price_inr) === 0 ? 'Free' : formatInr(book.effective_price_inr ?? book.price_inr);
  const title = book.title || 'E-BOOKS';
  const text = pdfPreview
    ? `Read sample PDF of "${title}" on E-BOOKS`
    : `Check out "${title}" (${priceLabel}) on E-BOOKS`;

  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }

  try {
    await copyTextFallback(url);
    showToast?.(
      pdfPreview ? 'PDF preview link copied! Share it anywhere.' : 'eBook link copied! Share it anywhere.',
      'success'
    );
  } catch {
    showToast?.(`Share link: ${url}`, 'info');
  }
}
