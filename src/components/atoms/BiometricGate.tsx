/**
 * BiometricGate — sits around the whole app inside the native Android/iOS
 * build. When the user has opted in to App Lock (and a session exists),
 * the app stays behind a lock screen until the device's own biometry or
 * screen lock (fingerprint / face / PIN / pattern) unlocks it.
 *
 * Behaviour:
 * - Locks on every cold start of the app while enabled.
 * - Re-locks when the app returns from the background after 60s.
 * - Auto-disables itself if the device loses biometry/credential support.
 * - Inert on the web/PWA (renders children directly).
 */
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Fingerprint, ShieldCheck, X } from 'lucide-react';
import {
  biometricEnabled,
  biometryAvailable,
  clearSession,
  disableBiometricFlag,
  hasSession,
  isBiometryError,
  isNativeApp,
  promptBiometricUnlock,
} from '@/src/lib/biometric';

const BACKGROUND_RELOCK_MS = 60_000;

function shouldLockNow(): boolean {
  return isNativeApp() && biometricEnabled() && hasSession();
}

export default function BiometricGate({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [locked, setLocked] = React.useState(shouldLockNow);
  const [attempting, setAttempting] = React.useState(false);
  const [error, setError] = React.useState('');
  const hiddenAt = React.useRef(0);
  const attemptingRef = React.useRef(false);

  const tryUnlock = React.useCallback(async () => {
    if (attemptingRef.current) return;
    attemptingRef.current = true;
    setAttempting(true);
    setError('');
    try {
      await promptBiometricUnlock();
      setLocked(false);
    } catch (err) {
      if (isBiometryError(err)) {
        const code = String(err.code || '');
        if (code.includes('notAvailable') || code.includes('notEnrolled') || code.includes('lockout')) {
          // Device can no longer unlock biometrically — fall back to full login.
          disableBiometricFlag();
          clearSession();
          setLocked(false);
          navigate('/login', { replace: true });
          return;
        }
        if (!code.includes('Cancel')) {
          setError(err.message || 'Unlock failed. Try again.');
        } else {
          setError('Unlock cancelled.');
        }
      } else {
        setError('Unlock failed. Try again.');
      }
    } finally {
      attemptingRef.current = false;
      setAttempting(false);
    }
  }, [navigate]);

  // Cold-start lock + background re-lock.
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!locked) return;
      if (!(await biometryAvailable())) {
        if (!cancelled) {
          // Nothing to authenticate with — don't trap the user.
          setLocked(false);
        }
        return;
      }
      if (!cancelled) void tryUnlock(); // auto-prompt once per lock
    })();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current && Date.now() - hiddenAt.current > BACKGROUND_RELOCK_MS && shouldLockNow()) {
        hiddenAt.current = 0;
        setLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  if (!locked) return <>{children}</>;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#004AAD] to-[#003380] flex flex-col items-center justify-center p-8 text-white">
      <div className="w-16 h-16 rounded-3xl bg-white/10 flex items-center justify-center mb-5">
        <ShieldCheck className="w-8 h-8" />
      </div>
      <h1 className="text-lg font-bold tracking-wide">MoDaaktar is locked</h1>
      <p className="text-white/70 text-sm mt-2 text-center max-w-xs">
        Unlock with your fingerprint, face, or phone PIN/pattern to continue.
      </p>

      <button
        type="button"
        onClick={() => void tryUnlock()}
        disabled={attempting}
        className="mt-8 flex items-center gap-3 px-8 py-4 rounded-2xl bg-white text-[#004AAD] font-bold text-sm shadow-lg active:scale-95 transition-transform disabled:opacity-60"
      >
        <Fingerprint className="w-5 h-5" />
        {attempting ? 'Waiting for device…' : 'Unlock'}
      </button>

      {error && <p className="mt-4 text-white/80 text-xs">{error}</p>}

      <button
        type="button"
        onClick={() => {
          clearSession();
          setLocked(false);
          navigate('/login', { replace: true });
        }}
        className="mt-10 flex items-center gap-2 text-white/70 text-xs font-semibold hover:text-white transition-colors"
      >
        <X className="w-3.5 h-3.5" />
        Sign in with phone number instead
      </button>
    </div>
  );
}
