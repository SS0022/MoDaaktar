// API base URL for deployments where the backend runs on a separate origin
// (e.g. static frontend on Hostinger, Express API on Render).
// Set VITE_API_BASE at build time, e.g. https://modaaktar-api.onrender.com
export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined || '').replace(/\/+$/, '');

/** Resolve an API-relative path ("/api/...", "/uploads/...") against the API origin. */
export function apiUrl(path: string): string {
  if (!API_BASE) return path;
  if (/^https?:\/\//i.test(path) || !path.startsWith('/')) return path;
  if (path.startsWith('/api/') || path.startsWith('/uploads/') || path === '/api' || path === '/uploads') {
    return API_BASE + path;
  }
  return path;
}

// Route same-origin /api and /uploads requests to the API origin and include
// credentials (admin session cookie) on cross-origin calls.
const originalFetch = window.fetch.bind(window);
window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const resolved = apiUrl(raw);
  const crossOrigin = resolved !== raw;
  const merged = crossOrigin && !init?.credentials ? { ...init, credentials: 'include' as RequestCredentials } : init;
  return originalFetch(resolved, merged);
}) as typeof window.fetch;

// Images rendered straight from DB paths ("src={row.photo}") bypass fetch:
// retry once against the API origin when the local file 404s.
if (API_BASE) {
  document.addEventListener('error', (event) => {
    const img = event.target as HTMLImageElement | null;
    if (!img || img.tagName !== 'IMG') return;
    const src = img.getAttribute('src') || '';
    const resolved = apiUrl(src);
    if (!src.startsWith('/') || src === resolved || img.dataset.apiRetried) return;
    img.dataset.apiRetried = '1';
    img.src = resolved;
  }, true);
}
