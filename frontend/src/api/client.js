const CUSTOMER_TOKEN_KEY = 'bookora_customer_token';
const ADMIN_TOKEN_KEY = 'bookora_admin_token';

export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function apiUrl(path) {
  if (!path) return API_BASE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${clean}`;
}

export function assetUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return apiUrl(path);
}

export function getCustomerToken() {
  return localStorage.getItem(CUSTOMER_TOKEN_KEY);
}

export function setCustomerToken(token) {
  if (token) localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
  else localStorage.removeItem(CUSTOMER_TOKEN_KEY);
}

export function getAdminToken() {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token) {
  if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
  else localStorage.removeItem(ADMIN_TOKEN_KEY);
}

async function request(path, { method = 'GET', body, token, headers = {} } = {}) {
  const isFormData = body instanceof FormData;
  const reqHeaders = { ...headers };
  if (!isFormData && body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(apiUrl(path), {
    method,
    headers: reqHeaders,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.details = data.details;
    throw err;
  }
  return data;
}

export const api = {
  get: (path, opts) => request(path, { ...opts, method: 'GET', token: opts?.token ?? getCustomerToken() }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body, token: opts?.token ?? getCustomerToken() }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body, token: opts?.token ?? getCustomerToken() }),
  patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body, token: opts?.token ?? getCustomerToken() }),
  delete: (path, opts) => request(path, { ...opts, method: 'DELETE', token: opts?.token ?? getCustomerToken() }),
};

export const adminApi = {
  get: (path, opts) => request(path, { ...opts, method: 'GET', token: getAdminToken() }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body, token: getAdminToken() }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body, token: getAdminToken() }),
  patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body, token: getAdminToken() }),
  delete: (path, opts) => request(path, { ...opts, method: 'DELETE', token: getAdminToken() }),
  uploadWithProgress: (path, { method = 'POST', formData, onProgress } = {}) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, apiUrl(path), true);
      xhr.timeout = 300000;
      const token = getAdminToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.message || `Upload failed (${xhr.status})`));
          }
        } catch {
          if ([502, 503, 504].includes(xhr.status)) {
            reject(new Error('Server is waking up or busy — please tap Upload & Publish again in a few seconds.'));
          } else {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        }
      };

      xhr.ontimeout = () => reject(new Error('Upload timed out on slow mobile network. Please try a stronger connection and retry.'));
      xhr.onerror = () =>
        reject(
          new Error(
            'Network error while uploading files. If your PDF is over 50 MB, compress it below 50 MB; otherwise check your connection and retry.'
          )
        );
      xhr.send(formData);
    }),
};

export async function downloadProtectedPdf(bookId, filename) {
  const token = getCustomerToken();
  const res = await fetch(apiUrl(`/api/books/${bookId}/download`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Unable to download PDF.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(filename || 'ebooks-edition').replace(/[^a-zA-Z0-9._ -]/g, '_')}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function formatInr(amount) {
  const num = Number(amount || 0);
  if (num === 0) return 'Free';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function loadRazorpayCheckoutScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
