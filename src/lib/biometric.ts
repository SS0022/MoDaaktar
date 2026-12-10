/**
 * Biometric app-lock helpers.
 *
 * Uses the device's own credential system (fingerprint / face / PIN /
 * pattern) via Android BiometricPrompt. The opt-in flag lives in
 * localStorage, so the lock only ever gates the app on the installed
 * Android/iOS app — the web PWA stays unlock-free.
 */
import { BiometricAuth, BiometryError } from '@aparajita/capacitor-biometric-auth';
import { Capacitor } from '@capacitor/core';

export const BIOMETRIC_FLAG = 'biometric_enabled';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** True while a beneficiary/caregiver session exists on the device. */
export function hasSession(): boolean {
  const userType = localStorage.getItem('user_type');
  if (!userType) return false;
  const idKey = userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id';
  return !!localStorage.getItem(idKey);
}

export function biometricEnabled(): boolean {
  return localStorage.getItem(BIOMETRIC_FLAG) === '1';
}

export function enableBiometricFlag(): void {
  localStorage.setItem(BIOMETRIC_FLAG, '1');
}

export function disableBiometricFlag(): void {
  localStorage.removeItem(BIOMETRIC_FLAG);
}

export async function biometryAvailable(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const result = await BiometricAuth.checkBiometry();
    return result.isAvailable;
  } catch {
    return false;
  }
}

/**
 * Show the system unlock prompt (biometry first, device PIN/pattern as
 * fallback). Resolves on success, throws BiometryError on failure/cancel.
 */
export async function promptBiometricUnlock(): Promise<void> {
  await BiometricAuth.authenticate({
    reason: 'Unlock MoDaaktar to continue',
    androidTitle: 'MoDaaktar',
    androidSubtitle: 'App locked',
    allowDeviceCredential: true,
  });
}

export function isBiometryError(error: unknown): error is BiometryError {
  return error instanceof BiometryError;
}

/** Wipe the stored session (used for "log in instead" from the lock screen). */
export function clearSession(): void {
  localStorage.removeItem('user_type');
  localStorage.removeItem('beneficiary_id');
  localStorage.removeItem('caregiver_id');
}
