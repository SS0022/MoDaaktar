import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarCheck, Phone, MessageCircle, XCircle, Search, Clock, MapPin } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/src/components/atoms/Components';
import { useLang } from '@/src/i18n';
import { useBackOnline } from '@/src/hooks/useOnlineStatus';
import { formatDate as formatDateShared } from '@/src/lib/utils';

interface BookingRow {
  id: number;
  caregiver_id: number;
  caregiver_name: string | null;
  caregiver_mobile: string | null;
  caregiver_whatsapp: string | null;
  beneficiary_name: string | null;
  beneficiary_mobile: string | null;
  booking_day: string;
  booking_date: string | null;
  time_slot: string;
  notes: string | null;
  status: string;
  created_at: string;
}

const LAST_MOBILE_KEY = 'last_booking_mobile';

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '';
  // Delegate to the shared utility so booking dates match the rest of the app ("06 Dec, 2026")
  return formatDateShared(dateStr);
}

function StatusChip({ status }: { status: string }) {
  const { t } = useLang();
  const map: Record<string, string> = {
    confirmed: 'bg-success/10 text-success border-success/20',
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
  };
  const label: Record<string, string> = {
    confirmed: t('Confirmed'),
    pending: t('Waiting'),
    cancelled: t('Cancelled'),
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-wide ${map[status] || map.pending}`}>
      {label[status] || status}
    </span>
  );
}

export default function MyBookings() {
  const navigate = useNavigate();
  const { t } = useLang();
  const [mobile, setMobile] = useState(() => localStorage.getItem(LAST_MOBILE_KEY) || '');
  const [submittedMobile, setSubmittedMobile] = useState(() => localStorage.getItem(LAST_MOBILE_KEY) || '');
  const [loading, setLoading] = useState(!!localStorage.getItem(LAST_MOBILE_KEY));
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [error, setError] = useState('');
  const [confirmingCancel, setConfirmingCancel] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const digits = mobile.replace(/\D/g, '');

  const loadBookings = async (num: string) => {
    setLoading(true);
    setError('');
    try {
      // SECURITY: the bookings API requires either an admin session or the
      // signed-in user's own token — anonymous mobile lookups are rejected.
      const beneficiaryId = localStorage.getItem('beneficiary_id');
      const authToken = localStorage.getItem('auth_token');
      if (!beneficiaryId || !authToken) {
        setError(t('Please sign in with your account to view your bookings.'));
        setLoading(false);
        return;
      }
      const res = await fetch(`/api/bookings?beneficiary_id=${encodeURIComponent(beneficiaryId)}`, {
        headers: { 'X-Auth-Token': authToken }
      });
      const json = await res.json();
      if (json.status === 'success') {
        setBookings(json.data || []);
        localStorage.setItem(LAST_MOBILE_KEY, num);
      } else {
        setError(json.message || t('Could not load bookings.'));
      }
    } catch {
      setError(t('Network error. Please check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem(LAST_MOBILE_KEY);
    if (saved) loadBookings(saved);
  }, []);

  // Auto re-sync bookings when internet comes back after being offline
  useBackOnline(() => {
    const saved = localStorage.getItem(LAST_MOBILE_KEY);
    if (saved) loadBookings(saved);
  });

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (digits.length !== 10) {
      setError(t('Please enter a valid 10-digit mobile number.'));
      return;
    }
    setSubmittedMobile(digits);
    loadBookings(digits);
  };

  const handleCancel = async (bookingId: number) => {
    setCancelling(true);
    try {
      const authToken = localStorage.getItem('auth_token') || '';
      const res = await fetch(`/api/bookings/${bookingId}/cancel`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'X-Auth-Token': authToken } : {})
        },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (json.status === 'success') {
        setBookings(prev => prev.map(b => (b.id === bookingId ? { ...b, status: 'cancelled' } : b)));
        setToast({ message: t('Booking cancelled.'), type: 'success' });
      } else {
        setToast({ message: json.message || t('Could not cancel booking.'), type: 'error' });
      }
    } catch {
      setToast({ message: t('Network error while cancelling.'), type: 'error' });
    } finally {
      setCancelling(false);
      setConfirmingCancel(null);
    }
  };

  const waNumber = (num: string | null) => {
    const d = String(num || '').replace(/\D/g, '');
    return d.length === 10 ? `91${d}` : d;
  };

  return (
    <div className="bg-slate-50 pb-4">
      {/* Header */}
      <div className="bg-primary px-4 pt-4 pb-14">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="w-11 h-11 bg-white/95 rounded-xl shadow-sm active:scale-95 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-slate-900" />
          </button>
          <div>
            <h1 className="font-heading text-lg font-bold text-white leading-tight">{t('My Bookings')}</h1>
            <p className="text-[11px] text-white/80 font-semibold">{t('All your appointments in one place')}</p>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 -mt-10 space-y-4">
        {/* Mobile lookup — shown when no remembered number or user taps change */}
        {!submittedMobile && (
          <form
            onSubmit={handleLookup}
            className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                <Search className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="font-heading text-sm font-bold text-slate-900">{t('Find your bookings')}</h2>
                <p className="text-[11px] text-slate-500 font-semibold">{t('Enter the mobile number you booked with')}</p>
              </div>
            </div>
            <input
              type="tel"
              inputMode="numeric"
              aria-label={t('10-digit mobile number')}
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder={t('10-digit mobile number')}
              maxLength={10}
              className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm font-bold text-slate-800 tracking-wide focus:outline-none focus:border-primary"
            />
            <Button fullWidth type="submit" className="h-12 text-xs font-bold rounded-xl">
              {t('Show My Bookings')}
            </Button>
          </form>
        )}

        {submittedMobile && (
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                <CalendarCheck className="w-4 h-4 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">{t('Bookings for')}</p>
                <p className="text-sm font-bold text-slate-900">+91 {submittedMobile}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setSubmittedMobile(''); setBookings([]); }}
              className="min-h-[44px] text-xs font-bold text-primary px-4 rounded-xl bg-primary/10 active:scale-95"
            >
              {t('Change')}
            </button>
          </div>
        )}

        {error && (
          <div className="bg-emergency/5 border border-emergency/20 rounded-2xl px-4 py-3 text-xs font-semibold text-emergency">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <div className="h-28 bg-white rounded-2xl border border-slate-200/70 animate-pulse" />
            <div className="h-28 bg-white rounded-2xl border border-slate-200/70 animate-pulse" />
          </div>
        ) : submittedMobile && bookings.length === 0 && !error ? (
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-8 text-center space-y-3">
            <div className="w-16 h-16 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto">
              <CalendarCheck className="w-8 h-8 text-slate-300" />
            </div>
            <h3 className="font-heading text-sm font-bold text-slate-900">{t('No bookings found')}</h3>
            <p className="text-xs text-slate-500 font-medium">
              {t('You have not booked any appointment with this number yet. Find a caregiver and tap Book.')}
            </p>
            <Button onClick={() => navigate('/home')} className="h-11 text-xs font-bold rounded-xl">
              {t('Browse Caregivers')}
            </Button>
          </div>
        ) : (
          bookings.map((b) => (
            <div key={b.id} className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-heading text-sm font-bold text-slate-900 truncate">
                    {b.caregiver_name || t('Caregiver')}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-semibold flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {t('Booking #')}{b.id}
                  </p>
                </div>
                <StatusChip status={b.status} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-primary/10 text-primary text-[11px] font-bold">
                  <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                  {b.booking_day}{formatDate(b.booking_date) ? ` · ${formatDate(b.booking_date)}` : ''}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-[11px] font-bold">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  {b.time_slot}
                </span>
              </div>

              {b.notes && (
                <p className="text-[11px] text-slate-500 font-medium bg-slate-50 rounded-xl px-3 py-2">{b.notes}</p>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100">
                <a
                  href={`tel:${b.caregiver_mobile || ''}`}
                  className="h-10 bg-success text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <Phone className="w-3.5 h-3.5" /> {t('Call')}
                </a>
                <a
                  href={`https://wa.me/${waNumber(b.caregiver_whatsapp || b.caregiver_mobile)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 border border-success/40 text-success bg-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> {t('WhatsApp')}
                </a>
                {b.status !== 'cancelled' ? (
                  confirmingCancel === b.id ? (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={() => handleCancel(b.id)}
                        className="flex-1 h-10 bg-emergency text-white rounded-xl text-[11px] font-bold active:scale-95 disabled:opacity-60"
                      >
                        {cancelling ? '...' : t('Yes')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingCancel(null)}
                        className="flex-1 h-10 bg-slate-100 text-slate-600 rounded-xl text-[11px] font-bold active:scale-95"
                      >
                        {t('No')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingCancel(b.id)}
                      className="h-10 border border-emergency/30 text-emergency bg-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                    >
                      <XCircle className="w-3.5 h-3.5" /> {t('Cancel')}
                    </button>
                  )
                ) : (
                  <span className="h-10 rounded-xl text-[11px] font-bold flex items-center justify-center text-slate-300">
                    {t('Cancelled')}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {toast && (
        <div className="fixed bottom-24 left-0 right-0 flex justify-center px-4 z-[70]">
          <div
            className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg ${toast.type === 'success' ? 'bg-success text-white' : 'bg-emergency text-white'}`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
