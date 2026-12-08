import { useEffect } from 'react';

// One request per page load: in React StrictMode the effect fires twice in
// development, and the browser would otherwise be asked to resolve twice.
let requestedThisLoad = false;

/**
 * Requests the device's live location as soon as the site is accessed, on
 * every page load. While the browser permission for the site is in the
 * "ask" state this surfaces the native permission dialog immediately on
 * entry instead of waiting for the user to tap a GPS control on a screen.
 *
 * On success the fresh coordinates are persisted:
 *  - user_live_lat / user_live_lng / user_live_location_ts always updated;
 *  - the shared user_location_* keys are refreshed when the active location
 *    is already GPS-based, or adopted on first visit when nothing is saved.
 * A manually chosen pincode/city ("all" included) is never clobbered.
 */
export function useLiveLocationPrompt() {
  useEffect(() => {
    if (requestedThisLoad || !('geolocation' in navigator)) return;
    requestedThisLoad = true;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        try {
          const lat = String(pos.coords.latitude);
          const lng = String(pos.coords.longitude);
          localStorage.setItem('user_live_lat', lat);
          localStorage.setItem('user_live_lng', lng);
          localStorage.setItem('user_live_location_ts', String(Date.now()));

          const savedType = localStorage.getItem('user_location_type');
          if (savedType === 'lat') {
            // Active location is GPS-based: keep it live.
            localStorage.setItem('user_location_value', lat);
            localStorage.setItem('user_location_lng', lng);
          } else if (!localStorage.getItem('user_location_value') && savedType !== 'all') {
            // First visit (or cleared storage): adopt GPS as the active location.
            localStorage.setItem('user_location_value', lat);
            localStorage.setItem('user_location_type', 'lat');
            localStorage.setItem('user_location_name', 'Your Current Location');
            localStorage.setItem('user_location_lng', lng);
          }
        } catch {
          // Storage unavailable (private mode etc.) — nothing to persist.
        }
      },
      () => {
        // Denied or unavailable: screens keep their own fallbacks
        // (LocationPickerSheet, HomeScreen, NearByScreen).
      },
      { timeout: 10000, enableHighAccuracy: true, maximumAge: 0 }
    );
  }, []);
}
