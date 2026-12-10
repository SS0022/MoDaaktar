/**
 * Settings row to opt in / out of the biometric App Lock. Only rendered on
 * the native app when the device actually supports biometry or a secure
 * screen lock; invisible everywhere else.
 */
import * as React from 'react';
import { Fingerprint } from 'lucide-react';
import {
  biometricEnabled,
  biometryAvailable,
  disableBiometricFlag,
  enableBiometricFlag,
  promptBiometricUnlock,
} from '@/src/lib/biometric';

export default function BiometricSettingRow() {
  const [available, setAvailable] = React.useState<boolean | null>(null);
  const [enabled, setEnabled] = React.useState(biometricEnabled());
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    biometryAvailable().then((ok) => {
      if (!cancelled) setAvailable(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (available === null) {
    return (
      <div className="h-16 bg-white rounded-2xl border border-slate-100 animate-pulse" />
    );
  }
  if (!available) return null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!enabled) {
        // Prove identity once before turning the lock on.
        await promptBiometricUnlock();
        enableBiometricFlag();
        setEnabled(true);
      } else {
        disableBiometricFlag();
        setEnabled(false);
      }
    } catch {
      // Cancelled/failed prompt — leave the toggle as it was.
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 bg-white rounded-2xl border border-slate-100 p-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-blue-50 text-primary flex items-center justify-center shrink-0">
          <Fingerprint className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-800">App Lock</p>
          <p className="text-2xs text-slate-500 leading-snug">
            Require fingerprint, face, or phone PIN/pattern each time the app opens.
          </p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        disabled={busy}
        onClick={() => void toggle()}
        className={`relative w-11 h-6 rounded-full shrink-0 transition-colors disabled:opacity-60 ${enabled ? 'bg-primary' : 'bg-slate-200'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : ''}`}
        />
      </button>
    </div>
  );
}
