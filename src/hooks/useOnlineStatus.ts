import { useEffect, useRef, useState } from 'react';

// Verified connectivity: navigator.onLine alone can't tell "Wi-Fi connected but
// no internet". We combine the browser events with a lightweight ping to the
// backend health endpoint. While offline we poll every few seconds and, the
// moment connectivity is restored, dispatch a global 'md:back-online' event so
// the visible screen can silently re-sync its data.

export const BACK_ONLINE_EVENT = 'md:back-online';

async function pingBackend(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch('/api/health', { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export function useOnlineStatus() {
  const [online, setOnline] = useState<boolean>(() => navigator.onLine);
  const onlineRef = useRef<boolean>(navigator.onLine);

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;

    const apply = (value: boolean) => {
      if (onlineRef.current === value) return;
      onlineRef.current = value;
      setOnline(value);
      // Rising edge: internet just came back — tell screens to re-sync
      if (value) window.dispatchEvent(new Event(BACK_ONLINE_EVENT));
    };

    const verify = async () => {
      if (cancelled) return;
      if (!navigator.onLine) {
        apply(false);
        schedulePoll();
        return;
      }
      const ok = await pingBackend();
      if (cancelled) return;
      apply(ok);
      schedulePoll();
    };

    // Poll while offline to auto-detect recovery; light keep-alive while online
    const schedulePoll = () => {
      clearTimeout(pollTimer);
      pollTimer = setTimeout(verify, onlineRef.current ? 30000 : 4000);
    };

    const onOffline = () => { apply(false); schedulePoll(); };
    const onOnlineEvt = () => { verify(); };

    verify();
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnlineEvt);
    return () => {
      cancelled = true;
      clearTimeout(pollTimer);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnlineEvt);
    };
  }, []);

  return online;
}

/**
 * Runs `handler` whenever connectivity is restored after being offline.
 * The handler ref is kept fresh so it always calls the latest closure.
 */
export function useBackOnline(handler: () => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => {
    const fn = () => handlerRef.current();
    window.addEventListener(BACK_ONLINE_EVENT, fn);
    return () => window.removeEventListener(BACK_ONLINE_EVENT, fn);
  }, []);
}
