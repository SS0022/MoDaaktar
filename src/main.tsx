import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './lib/api';

// One-time migration: the GPS location label was renamed from
// 'Current GPS Location' to 'Your Current Location'; upgrade any
// value persisted by an older build so stale labels never resurface.
if (localStorage.getItem('user_location_name') === 'Current GPS Location') {
  localStorage.setItem('user_location_name', 'Your Current Location');
}

// Dev hygiene: if a production build was ever served from this origin
// (`npm start`, `vite preview`), its PWA service worker stays registered and
// keeps serving the precached old bundle — making every code change look
// like it "didn't apply". In dev, unregister any such worker and drop its
// caches so the Vite dev server's live modules always win.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then((regs) => regs.forEach((r) => r.unregister()))
    .catch(() => { });
  if ('caches' in window) {
    caches.keys()
      .then((keys) => keys.forEach((k) => caches.delete(k)))
      .catch(() => { });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
