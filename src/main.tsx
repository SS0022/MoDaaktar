import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// One-time migration: the GPS location label was renamed from
// 'Current GPS Location' to 'Your Current Location'; upgrade any
// value persisted by an older build so stale labels never resurface.
if (localStorage.getItem('user_location_name') === 'Current GPS Location') {
  localStorage.setItem('user_location_name', 'Your Current Location');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
