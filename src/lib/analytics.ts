// Analytics helpers: batch impression reporting with per-session dedupe.
// One POST per caregiver id per browser session, so re-renders, pagination
// and tab switches never inflate the impression counts.

const STORAGE_KEY = 'md_impressions_sent';

function alreadySent(): Set<string> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function markSent(ids: string[]) {
  try {
    const sent = alreadySent();
    ids.forEach(i => sent.add(i));
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...sent]));
  } catch {
    // storage unavailable — accept possible double counts
  }
}

/**
 * Report card impressions for the given caregivers (id may be number or string).
 * Deduped per browser session; silently ignores network/storage failures.
 */
export function reportImpressions(caregiverIds: (string | number | undefined)[]) {
  const ids = [...new Set(caregiverIds.filter(i => i !== undefined && i !== null).map(String))];
  if (!ids.length) return;
  const pending = ids.filter(i => !alreadySent().has(i));
  if (!pending.length) return;

  const beneficiaryId = localStorage.getItem('beneficiary_id');
  fetch('/api/analytics/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      events: pending.map(i => ({
        caregiver_id: Number(i),
        event_type: 'impression',
        beneficiary_id: beneficiaryId ? Number(beneficiaryId) : null,
      })),
    }),
  })
    .then(res => {
      if (res.ok) markSent(pending);
    })
    .catch(() => { /* fire-and-forget */ });
}
