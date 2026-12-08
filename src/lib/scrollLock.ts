/**
 * Reference-counted body scroll lock.
 *
 * Several overlays (location sheet, reviews sheet, notifications drawer,
 * AppLayout's own sheet) need to freeze page scrolling while open. Restoring
 * `document.body.style.overflow` independently from each of them breaks when
 * overlays overlap or close out of order: the last cleanup to run can leave
 * `overflow: hidden` stuck on <body>, permanently disabling scrolling.
 *
 * With counting, the lock is applied when the first consumer opens and only
 * released when the last one closes, in any order.
 */

let lockCount = 0;
let prevOverflow: string | null = null;

export function lockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  if (lockCount === 0) {
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount++;
}

export function unlockBodyScroll(): void {
  if (typeof document === 'undefined' || lockCount === 0) return;
  lockCount--;
  if (lockCount === 0 && prevOverflow !== null) {
    document.body.style.overflow = prevOverflow;
    prevOverflow = null;
  }
}
