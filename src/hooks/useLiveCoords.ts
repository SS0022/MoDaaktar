import { useEffect, useState } from 'react';

export interface LiveCoords { lat: number; lng: number }

function readPersistedLive(): LiveCoords | null {
  try {
    const lat = Number(localStorage.getItem('user_live_lat'));
    const lng = Number(localStorage.getItem('user_live_lng'));
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return { lat, lng };
    }
  } catch { /* storage unavailable */ }
  return null;
}

/**
 * The user's CURRENT location for distance display.
 *
 * Starts from the freshest persisted GPS fix (user_live_*, saved on every
 * page load by useLiveLocationPrompt), then asks the browser for a fresh
 * fix and updates — so a long-running session re-measures from where the
 * user is now, not where they were at page load.
 */
export function useLiveCoords(): LiveCoords | null {
  const [coords, setCoords] = useState<LiveCoords | null>(readPersistedLive);
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        try {
          localStorage.setItem('user_live_lat', String(pos.coords.latitude));
          localStorage.setItem('user_live_lng', String(pos.coords.longitude));
          localStorage.setItem('user_live_location_ts', String(Date.now()));
        } catch { /* storage unavailable */ }
      },
      () => { /* denied/unavailable — keep the persisted fix, if any */ },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, []);
  return coords;
}

/**
 * Query-string fragment ("&dist_lat=..&dist_lng=..") carrying the freshest
 * known live coordinates, for APIs that compute distance separately from
 * the area filter. Empty string when no fix is known.
 */
export function liveDistanceParams(): string {
  try {
    const lat = localStorage.getItem('user_live_lat');
    const lng = localStorage.getItem('user_live_lng');
    if (lat && lng && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      return `&dist_lat=${encodeURIComponent(lat)}&dist_lng=${encodeURIComponent(lng)}`;
    }
  } catch { /* storage unavailable */ }
  return '';
}
