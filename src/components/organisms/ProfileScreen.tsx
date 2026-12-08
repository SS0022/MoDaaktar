import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft, Phone, MapPin, CheckCircle2, Clock,
  Navigation, Share2, Zap, CalendarCheck, X, Building2, Stethoscope, ChevronRight,
  Heart, HeartCrack
} from 'lucide-react';
import { heartColorForRating, emptyHeartColor } from '@/src/components/molecules/CaregiverCard';
import { Badge, Button, WhatsAppButton, WhatsAppIcon } from '@/src/components/atoms/Components';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';
import { cn } from '@/src/lib/utils';
import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect, useId, FormEvent } from 'react';
import { Share } from '@capacitor/share';
import { useLang } from '@/src/i18n';
import { useBackOnline } from '@/src/hooks/useOnlineStatus';
import { lockBodyScroll, unlockBodyScroll } from '@/src/lib/scrollLock';

const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_FULL_NAMES: Record<string, string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday',
  fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
};

// 12-hour time formatting for schedule slots ("09:00-17:00" -> "9:00 AM - 5:00 PM")
function to12h(raw: string): string {
  const t = raw.trim();
  const m = t.match(/^(\d{1,2})(?::(\d{2}))?/);
  if (!m) return t;
  let h = parseInt(m[1], 10);
  const min = m[2] || '00';
  if (Number.isNaN(h)) return t;
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${min} ${ap}`;
}

function parseSlots(raw: any): string[] {
  if (!raw) return [];
  let arr: any = raw;
  if (typeof raw === 'string') {
    try {
      arr = JSON.parse(raw);
    } catch {
      arr = raw.split(',').map((s: string) => s.trim()).filter(Boolean);
    }
  }
  if (!Array.isArray(arr)) return [];
  return arr
    .map((ts: any) => (typeof ts === 'string' ? ts : ts?.start && ts?.end ? `${ts.start}-${ts.end}` : ''))
    .filter(Boolean);
}

function formatSlot12(slot: string): string {
  return slot
    .split('-')
    .map(part => to12h(part))
    .join(' – ');
}

// ---------- Booking helpers ----------

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Upcoming bookable days: today + the next 6 days
function upcomingDates(count = 7): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    out.push(ymd(d));
  }
  return out;
}

function dateLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Short weekday key ('mon'..'sun') for a YYYY-MM-DD date
function weekdayKey(dateStr: string): string {
  const jsDay = new Date(dateStr + 'T00:00:00').getDay();
  return WEEKDAY_ORDER[jsDay === 0 ? 6 : jsDay - 1].toLowerCase();
}

// End time of a "9:00 AM – 1:00 PM" slot as minutes since midnight
function slotEndMinutes(slot12: string): number {
  const parts = slot12.split('–').map(s => s.trim());
  const end = parts[parts.length - 1] || '';
  const m = end.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return 24 * 60;
  let h = parseInt(m[1], 10) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return h * 60 + parseInt(m[2], 10);
}

// Bookable slots for a location on a date; today's elapsed slots are removed.
// 24/7 locations use the free-form time picker (any upcoming time is valid).
function slotsForDate(loc: any, dateStr: string): { slots: string[]; is24x7: boolean } {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isToday = dateStr === ymd(now);
  if (loc.schedules.some((s: any) => s.is24x7)) {
    return { slots: [], is24x7: true };
  }
  const day = weekdayKey(dateStr);
  const sig = new Set<string>();
  for (const s of loc.schedules) {
    if (s.is24x7) continue;
    if ((s.days || []).includes(day)) {
      for (const sl of s.slots12 || []) sig.add(sl);
    }
  }
  let slots = Array.from(sig);
  if (isToday) {
    slots = slots.filter(sl => slotEndMinutes(sl) > nowMin);
  }
  return { slots, is24x7: false };
}

// Compress consecutive weekdays into ranges: ["mon","tue","wed","fri"] -> ["Monday – Wednesday","Friday"]
function compressDays(days: string[]): string[] {
  const norm = (days || []).map((d: any) => String(d).trim().slice(0, 3).toLowerCase());
  const present = WEEKDAY_ORDER.map(d => d.toLowerCase()).filter(d => norm.includes(d));
  const runs: string[][] = [];
  let run: string[] = [];
  for (const d of present) {
    const idx = WEEKDAY_ORDER.findIndex(w => w.toLowerCase() === d);
    const last = run[run.length - 1];
    const lastIdx = last ? WEEKDAY_ORDER.findIndex(w => w.toLowerCase() === last) : -99;
    if (run.length === 0 || idx === lastIdx + 1) run.push(d);
    else { runs.push(run); run = [d]; }
  }
  if (run.length) runs.push(run);
  return runs.map(r => (r.length === 1
    ? DAY_FULL_NAMES[r[0]]
    : `${DAY_FULL_NAMES[r[0]]} – ${DAY_FULL_NAMES[r[r.length - 1]]}`));
}

// Group days that share the identical slot set: [{ label: 'Monday – Friday', slots: ['9:00 AM – 5:00 PM'] }]
function buildDayGroups(schedules: any[]): { label: string; slots: string[] }[] {
  const daySlots = new Map<string, string>();
  for (const sch of schedules || []) {
    if (sch.is24x7) continue;
    for (const d of sch.days || []) {
      daySlots.set(String(d).trim().slice(0, 3).toLowerCase(), (sch.slots12 || []).join('|'));
    }
  }
  const groups = new Map<string, string[]>();
  for (const [d, sig] of daySlots) {
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig)!.push(d);
  }
  return Array.from(groups.entries())
    .map(([sig, days]) => ({ label: compressDays(days).join(', '), slots: sig ? sig.split('|') : [] }))
    .sort((a, b) => {
      const ia = WEEKDAY_ORDER.findIndex(w => a.label.toLowerCase().includes(w.toLowerCase()));
      const ib = WEEKDAY_ORDER.findIndex(w => b.label.toLowerCase().includes(w.toLowerCase()));
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
}

function splitList(value: any): string[] {
  return String(value || '')
    .split(/\r?\n|,|;/)
    .map((s: string) => s.trim())
    .filter(Boolean);
}

export default function ProfileScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLang();
  const [loading, setLoading] = useState(true);
  const [caregiver, setCaregiver] = useState<any>(null);
  // Bumped to force a full re-fetch when internet is restored after offline
  const [reloadTick, setReloadTick] = useState(0);
  useBackOnline(() => setReloadTick(t => t + 1));

  // User's coordinates for per-location distance ("You are X km away")
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    const savedType = localStorage.getItem('user_location_type');
    const savedValue = localStorage.getItem('user_location_value');
    const savedLng = localStorage.getItem('user_location_lng');
    if (savedType === 'lat' && savedValue && savedLng) {
      const lat = Number(savedValue);
      const lng = Number(savedLng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        setUserCoords({ lat, lng });
        return;
      }
    }
    // No saved coordinates — ask the browser silently once
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => { /* permission denied / unavailable — no distance shown */ },
        { timeout: 8000, enableHighAccuracy: true }
      );
    }
  }, []);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [bannerError, setBannerError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  // Ratings state
  const [avgRating, setAvgRating] = useState(0);
  const [totalRatings, setTotalRatings] = useState(0);
  const [reviews, setReviews] = useState<any[]>([]);
  const [selectedStar, setSelectedStar] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  // Rating eligibility: only users who called / booked this caregiver may rate
  const [canRate, setCanRate] = useState(false);
  const [userRatingPending, setUserRatingPending] = useState(false);
  const [isOwnProfileView, setIsOwnProfileView] = useState(false);

  // Booking modal state (WhatsApp-booking form)
  const [bookingModal, setBookingModal] = useState<{ open: boolean }>({ open: false });
  const [bookingLocIdx, setBookingLocIdx] = useState(0);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingSlot, setBookingSlot] = useState('');   // 12-hour slot label or formatted time
  const [bookingTime, setBookingTime] = useState('');   // raw time input for 24/7 locations
  const [bookingName, setBookingName] = useState('');
  const [bookingMobile, setBookingMobile] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<any>(null);

  // Fullscreen photo viewer (WhatsApp profile-pic style)
  const [photoViewer, setPhotoViewer] = useState<string | null>(null);

  // Reviews: more than 5 are collapsed behind a "Show all" toggle
  const [showAllReviews, setShowAllReviews] = useState(false);

  // Freeze background scrolling while any overlay is open; Escape closes the
  // topmost one (photo viewer > confirmation > booking form).
  const anyOverlayOpen = bookingModal.open || Boolean(photoViewer) || Boolean(confirmedBooking);
  useEffect(() => {
    if (!anyOverlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (photoViewer) setPhotoViewer(null);
      else if (confirmedBooking) setConfirmedBooking(null);
      else setBookingModal({ open: false });
    };
    window.addEventListener('keydown', onKey);
    lockBodyScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockBodyScroll();
    };
  }, [anyOverlayOpen, photoViewer, confirmedBooking]);

  const userType = localStorage.getItem('user_type');
  const beneficiaryId = localStorage.getItem('beneficiary_id');
  const caregiverId = localStorage.getItem('caregiver_id');
  const isOwner = caregiverId === id;
  const isBeneficiary = userType === 'BENEFICIARY' && Boolean(beneficiaryId);

  const handleShare = async () => {
    if (!caregiver) return;
    try {
      await Share.share({
        title: caregiver.name,
        text: `Consulting ${caregiver.name} (${caregiver.type}) via MoDaaktar.`,
        url: window.location.href,
        dialogTitle: t('Share Provider Profile'),
      });
    } catch {
      if (navigator.share) {
        navigator.share({
          title: caregiver.name,
          text: caregiver.type,
          url: window.location.href,
        }).catch(() => { });
      }
    }
  };

  const fetchRatings = async () => {
    if (!id) return;
    try {
      const qs = beneficiaryId ? `?beneficiary_id=${encodeURIComponent(beneficiaryId)}` : '';
      const res = await fetch(`/api/caregivers/${id}/ratings${qs}`);
      const json = await res.json();
      if (json.status === 'success' && json.data) {
        setAvgRating(Number(json.data.avg_rating || 0));
        setTotalRatings(Number(json.data.total_ratings || 0));
        setReviews(json.data.reviews || []);
        setCanRate(Boolean(json.data.can_rate));
        setIsOwnProfileView(Boolean(json.data.is_self));
        setUserRatingPending(json.data.user_rating ? json.data.user_rating.is_approved === false : false);
        if (json.data.user_rating) {
          setSelectedStar(Number(json.data.user_rating.rating || 0));
          setReviewText(json.data.user_rating.review || '');
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    // Reset per-profile state so a previous caregiver's data never leaks
    setSelectedStar(0);
    setReviewText('');
    setBannerError(false);
    setAvatarError(false);
    fetch(`/api/caregivers/${id}`)
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success') {
          const data = json.data;
          const profile = data.profile || {};
          const typeName = data.type_name || 'Provider';
          const isIndividual = /individual/i.test(typeName);

          // Availability rows carry location + schedule + highlight together.
          const availability = Array.isArray(data.availability) ? data.availability : [];

          // Regional USP / highlight: shown directly, without a label.
          const usp = availability
            .map((a: any) => (a.special_attraction || '').trim())
            .find(Boolean) || null;

          // Group availability rows into locations (single or multiple).
          const locMap = new Map<string, any>();
          for (const a of availability) {
            const key = String(a.location_id || a.address || a.city || 'loc');
            if (!locMap.has(key)) {
              locMap.set(key, {
                locationId: Number(a.location_id) || null,
                addressParts: [a.address, a.city, a.district, a.pincode].filter(Boolean),
                city: (a.city || '').trim() || null,
                lat: a.latitude || null,
                lng: a.longitude || null,
                schedules: [],
                bookingPhone: (a.booking_phone || '').trim() || null,
                bookingWhatsapp: (a.booking_whatsapp || '').trim() || null,
                bookingCondition: (a.booking_condition || '').trim() || null,
                bookingFormUrl: (a.booking_form_url || '').trim() || null,
              });
            } else {
              const l = locMap.get(key);
              l.bookingPhone = l.bookingPhone || (a.booking_phone || '').trim() || null;
              l.bookingWhatsapp = l.bookingWhatsapp || (a.booking_whatsapp || '').trim() || null;
              l.bookingCondition = l.bookingCondition || (a.booking_condition || '').trim() || null;
              l.bookingFormUrl = l.bookingFormUrl || (a.booking_form_url || '').trim() || null;
            }
            const loc = locMap.get(key);
            const slots = a.is_24_7 === 1 ? [] : parseSlots(a.time_slots);
            // Keep raw day keys so slots can be grouped day-wise at render time
            let rawDays: string[] = [];
            if (a.is_24_7 !== 1) {
              let parsed: any = a.weekdays;
              if (typeof a.weekdays === 'string') {
                try {
                  parsed = JSON.parse(a.weekdays);
                } catch {
                  // Plain CSV like "Mon" or "Mon,Tue" is not valid JSON
                  parsed = String(a.weekdays || '').split(',');
                }
              }
              rawDays = (Array.isArray(parsed) ? parsed : String(a.weekdays || '').split(','))
                .map((d: any) => String(d).trim().slice(0, 3).toLowerCase())
                .filter((d: string) => WEEKDAY_ORDER.some(w => w.toLowerCase() === d));
            }
            loc.schedules.push({
              days: rawDays,
              slots12: slots.map((s: string) => formatSlot12(s)),
              is24x7: a.is_24_7 === 1,
            });
          }
          const locations = Array.from(locMap.values()).map(loc => ({
            ...loc,
            address: loc.addressParts.join(', ') || null,
          }));

          // Accreditations & certifications (business types only, if filled)
          const accreditations = isIndividual
            ? []
            : [
                ...splitList(profile.national_accreditation),
                ...splitList(profile.global_accreditation),
                ...splitList(profile.iso_standards),
              ];

          const facilities = (Array.isArray(data.facilities_detailed) ? data.facilities_detailed : [])
            .map((f: any) => f.name)
            .filter(Boolean);

          const diagnosticServices = (Array.isArray(data.diagnostic_services_detailed) ? data.diagnostic_services_detailed : [])
            .map((s: any) => ({ name: s.name, type: s.type_name }))
            .filter((s: any) => s.name);

          const specialties = Array.isArray(data.specialities_detailed)
            ? data.specialities_detailed.map((s: any) => s.name).filter(Boolean)
            : [];

          const expYears = isIndividual && profile.experience_years
            ? String(profile.experience_years).replace(/[^0-9]/g, '')
            : '';

          // Business profiles are institutions — a leading salutation
          // ("Dr. Apollo Hospitals") reads wrong, so strip it for display.
          // Individual caregivers keep their salutation.
          const rawName =
            data.business_name ||
            [profile.salutation_name, profile.first_name, profile.last_name].filter(Boolean).join(' ') ||
            'Healthcare Provider';
          const displayName = isIndividual
            ? rawName
            : rawName.replace(/^(dr|mr|mrs|ms|miss|prof|professor|er|adv)\.?\s+/i, '') || rawName;

          setCaregiver({
            id: data.id.toString(),
            name: displayName,
            type: typeName,
            isIndividual,
            usp,
            banner: isIndividual ? null : (profile.banner_photo || profile.logo || null),
            photo: isIndividual ? (profile.profile_photo || null) : null,
            profession: isIndividual ? (profile.profession || null) : null,
            experienceYears: expYears,
            specialities: specialties,
            accreditations,
            facilities: isIndividual ? [] : facilities,
            diagnosticServices: isIndividual ? [] : diagnosticServices,
            doctors: isIndividual ? [] : (Array.isArray(data.associated_doctors_detailed) ? data.associated_doctors_detailed : []),
            vehicles: isIndividual ? [] : (Array.isArray(data.vehicles) ? data.vehicles : []),
            locations,
            isVerified: data.is_verified === 1,
            // Contact details are never displayed for individual caregivers.
            phone: isIndividual ? null : data.mobile,
            whatsapp: isIndividual ? null : (profile.whatsapp || data.mobile),
          });

          // Analytics: record a page view once per profile load (per browser session per caregiver)
          try {
            const pvKey = `md_pv_${id}`;
            if (sessionStorage.getItem(pvKey) !== '1') {
              sessionStorage.setItem(pvKey, '1');
              logContactEvent('page_view');
            }
          } catch { /* storage unavailable */ }
        }
      })
      .catch(err => console.error(err))
      .finally(() => setLoading(false));

    fetchRatings();

    // Prefill booking form instantly from cached identity (any account type),
    // then refine with the canonical beneficiary record when available.
    const cachedName = localStorage.getItem('user_name');
    const cachedMobile = localStorage.getItem('user_mobile') || localStorage.getItem('last_booking_mobile');
    if (cachedName) setBookingName(cachedName);
    if (cachedMobile) setBookingMobile(cachedMobile);

    if (isBeneficiary && beneficiaryId) {
      fetch(`/api/beneficiaries/${beneficiaryId}`)
        .then(r => r.json())
        .then(j => {
          if (j.status === 'success' && j.data) {
            const fullName = `${j.data.first_name || ''} ${j.data.last_name || ''}`.trim();
            if (fullName) setBookingName(fullName);
            if (j.data.mobile) setBookingMobile(j.data.mobile);
          }
        })
        .catch(() => { });
    }
  }, [id, reloadTick]);

  const handleRatingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isBeneficiary || !beneficiaryId) {
      setToast({ message: t('Please sign in as a Beneficiary to rate this provider.'), type: 'info' });
      return;
    }
    if (selectedStar < 1 || selectedStar > 5) {
      setToast({ message: t('Tap 1 to 5 hearts to submit your rating.'), type: 'error' });
      return;
    }

    setRatingSubmitting(true);
    try {
      const res = await fetch(`/api/caregivers/${id}/ratings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beneficiary_id: Number(beneficiaryId),
          rating: selectedStar,
          review: reviewText.trim(),
        }),
      });
      const json = await res.json();
      if (json.status === 'success') {
        if (json.data?.pending_approval) {
          setUserRatingPending(true);
          setToast({ message: t('Thank you! Your rating was saved and is pending admin approval.'), type: 'success' });
        } else {
          setToast({ message: t('Thank you! Your rating has been saved.'), type: 'success' });
        }
        await fetchRatings();
      } else {
        if (json.eligible === false) setCanRate(false);
        setToast({ message: json.message || t('Could not save rating.'), type: 'error' });
      }
    } catch {
      setToast({ message: t('Network error while saving rating.'), type: 'error' });
    } finally {
      setRatingSubmitting(false);
    }
  };

  const handleBookingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!bookingDate || !bookingSlot) return;
    setBookingSubmitting(true);
    try {
      const bookingLoc = caregiver?.locations?.[bookingLocIdx];
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caregiver_id: Number(id),
          beneficiary_id: beneficiaryId ? Number(beneficiaryId) : null,
          beneficiary_name: bookingName.trim(),
          beneficiary_mobile: bookingMobile.trim(),
          booking_day: dateLabel(bookingDate),
          booking_date: bookingDate,
          time_slot: bookingSlot,
          notes: bookingNotes.trim(),
        }),
      });
      const json = await res.json();
      if (json.status === 'success') {
        const bookedDigits = bookingMobile.replace(/\D/g, '');
        if (bookedDigits) localStorage.setItem('last_booking_mobile', bookedDigits.slice(-10));
        // Hand the booking over to the provider on WhatsApp
        const digits = String(bookingLoc?.bookingWhatsapp || '').replace(/\D/g, '');
        const waNumber = digits.length === 10 ? `91${digits}` : digits;
        if (waNumber) {
          const locAddress = bookingLoc?.addressParts?.filter(Boolean).join(', ') || '';
          const message = [
            `Hello, I would like to book an appointment.`,
            `Provider: ${caregiver?.name || ''}`,
            locAddress ? `Location: ${locAddress}` : '',
            `Date: ${dateLabel(bookingDate)} (${bookingDate})`,
            `Time: ${bookingSlot}`,
            `Name: ${bookingName.trim()}`,
            `Mobile: ${bookingMobile.trim()}`,
            bookingNotes.trim() ? `Notes: ${bookingNotes.trim()}` : '',
          ].filter(Boolean).join('\n');
          window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`, '_blank');
          logContactEvent('whatsapp_booking', bookingLoc, digits, json.data?.id || json.id);
        }
        setConfirmedBooking(json.data || {
          booking_day: dateLabel(bookingDate),
          booking_date: bookingDate,
          time_slot: bookingSlot,
        });
        setToast({ message: `${t('Booked')} ${dateLabel(bookingDate)} (${bookingSlot}) ${t('successfully.')}`, type: 'success' });
        setBookingModal({ open: false });
        setBookingNotes('');
      } else {
        setToast({ message: json.message || t('Booking failed.'), type: 'error' });
      }
    } catch {
      setToast({ message: t('Network error while booking slot.'), type: 'error' });
    } finally {
      setBookingSubmitting(false);
    }
  };

  // WhatsApp booking is only offered when the provider enabled a booking WhatsApp number
  const whatsappBookingEnabled = Boolean(caregiver?.locations?.some((l: any) => l.bookingWhatsapp));
  const openBooking = (locIdx: number) => {
    logContactEvent('booking_click', caregiver?.locations?.[locIdx]);
    setBookingLocIdx(locIdx);
    setBookingDate('');
    setBookingSlot('');
    setBookingTime('');
    setBookingModal({ open: true });
  };

  // Fire-and-forget analytics: every WhatsApp send / call dial is recorded for admin analytics
  const logContactEvent = (
    eventType: 'whatsapp_booking' | 'whatsapp_chat' | 'phone_call' | 'page_view' | 'map_click' | 'booking_click',
    loc?: any,
    phone?: string | null,
    bookingId?: number
  ) => {
    if (!id) return;
    fetch(`/api/caregivers/${id}/contact-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: eventType,
        location_id: loc?.locationId || null,
        beneficiary_id: beneficiaryId ? Number(beneficiaryId) : null,
        phone_number: phone || null,
        booking_id: bookingId || null,
      }),
    }).catch(() => { });
  };

  // Great-circle distance between two coordinates, in km (haversine)
  const distanceKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const R = 6371;
    const rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad;
    const dLng = (b.lng - a.lng) * rad;
    const s = Math.sin(dLat / 2) ** 2
      + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  };

  // Sticky app-style top bar: pins cleanly below the AppLayout header.
  const topBar = (title?: string, withActions = false) => (
    <div className="sticky top-[78px] lg:top-[82px] z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/70">
      <div className="flex items-center gap-2 px-2 h-14">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/home'))}
          aria-label="Go back"
          className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-slate-100 active:scale-95 transition-all shrink-0"
        >
          <ArrowLeft className="w-5 h-5 text-slate-900" />
        </button>
        <h1 className="flex-1 min-w-0 truncate font-heading text-sm font-bold text-slate-900">
          {title || t('Provider Details')}
        </h1>
        {withActions && (
          <div className="flex items-center gap-1 shrink-0">
            {isOwner && (
              <button
                type="button"
                onClick={() => navigate('/caregiver/profile')}
                aria-label="Edit Professional Profile"
                className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-slate-100 active:scale-95 transition-all"
              >
                <PencilIcon />
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share Profile"
              className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-slate-100 active:scale-95 transition-all"
            >
              <Share2 className="w-4 h-4 text-slate-900" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="bg-slate-50 min-h-screen">
        {topBar()}
        <div className="p-4 md:p-6 lg:p-8 space-y-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-8">
          <div className="space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200/70 p-4 lg:p-5 flex items-start gap-4">
              <div className="w-16 h-16 rounded-2xl bg-slate-200 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2.5 pt-1">
                <div className="h-4 w-2/3 bg-slate-200 rounded animate-pulse" />
                <div className="h-3 w-1/2 bg-slate-100 rounded animate-pulse" />
                <div className="h-3 w-1/3 bg-slate-100 rounded animate-pulse" />
              </div>
            </div>
            <div className="h-11 bg-slate-200 rounded-2xl animate-pulse" />
          </div>
          <div className="space-y-4">
            <div className="h-28 bg-white rounded-2xl border border-slate-200/70 animate-pulse" />
            <div className="h-64 bg-white rounded-2xl border border-slate-200/70 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!caregiver) {
    return (
      <div className="bg-slate-50 min-h-screen">
        {topBar()}
        <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
          <h2 className="font-heading text-xl font-bold mb-2 text-slate-900">{t('Provider Not Found')}</h2>
          <p className="text-xs text-slate-500 mb-6">{t('The requested provider profile could not be loaded.')}</p>
          <Button onClick={() => navigate('/home')}>{t('Return to Home')}</Button>
        </div>
      </div>
    );
  }

  const routeUrl = (loc: any) => {
    if (loc.lat && loc.lng) {
      return `https://www.google.com/maps/dir/?api=1&destination=${loc.lat},${loc.lng}`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((loc.address || caregiver.name) + ' Odisha')}`;
  };

  const sectionHeader = (icon: React.ReactNode, label: string) => (
    <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
      {icon}
      <h2 className="font-heading text-sm font-bold text-slate-900">{label}</h2>
    </div>
  );

  const chipRow = (items: string[], highlight = false) => (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <Badge
          key={item}
          variant="neutral"
          className={cn(
            "text-2xs font-bold",
            highlight
              ? "bg-primary/[0.06] border-primary/20 text-primary"
              : "bg-slate-50 border-slate-200 text-slate-600"
          )}
        >
          {item}
        </Badge>
      ))}
    </div>
  );


  // Hero fact chips — derived from data already on the page
  const locCount = caregiver.locations.length;
  const has24x7 = caregiver.locations.some((l: any) => l.schedules.some((s: any) => s.is24x7));
  const hasSlots = caregiver.locations.some((l: any) => l.schedules.some((s: any) => !s.is24x7 && s.slots12.length > 0));

  // Heart rate-widget tile colors, following the rating-level palette
  // (1 = rose, 2 = red, 3 = orange, 4-5 = green).
  const heartTileFor = (rating: number) => {
    const r = Math.max(1, Math.round(rating));
    if (r <= 1) return { ...heartColorForRating(r), tileBg: 'bg-rose-50', tileBorder: 'border-rose-300' };
    if (r === 2) return { ...heartColorForRating(r), tileBg: 'bg-red-50', tileBorder: 'border-red-300' };
    if (r === 3) return { ...heartColorForRating(r), tileBg: 'bg-orange-50', tileBorder: 'border-orange-300' };
    return { ...heartColorForRating(r), tileBg: 'bg-emerald-50', tileBorder: 'border-emerald-300' };
  };

  // City for the identity subtitle (first location that has one)
  const cityLabel = caregiver.locations.map((l: any) => l.city).find(Boolean) || null;

  // Scheduled-days chip label ("Mon–Sat", "Mon–Sat, Sun") from the union of all days
  const SHORT_DAY: Record<string, string> = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };
  const unionDays = Array.from(new Set(
    caregiver.locations.flatMap((l: any) => l.schedules.filter((s: any) => !s.is24x7).flatMap((s: any) => s.days || []))
  )) as string[];
  const dayChipLabel = unionDays.length
    ? compressDays(unionDays).map(r => r.split(' – ').map(d => SHORT_DAY[d] || d).join('–')).join(', ')
    : '';

  // Shared identity fragments (mobile Variation-2 hero + desktop summary card)
  const avatarEl = caregiver.isIndividual ? (
    <div className="w-16 h-16 lg:w-20 lg:h-20 bg-slate-100 rounded-2xl border-2 border-white shadow-md flex items-center justify-center overflow-hidden shrink-0">
      {caregiver.photo && !avatarError ? (
        <img
          src={caregiver.photo}
          alt={caregiver.name}
          className="w-full h-full object-cover cursor-zoom-in"
          onClick={() => setPhotoViewer(caregiver.photo)}
          onError={() => setAvatarError(true)}
        />
      ) : (
        <span className="font-heading text-lg font-bold text-primary">
          {caregiver.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  ) : null;

  const badgesEl = (
    <>
      {caregiver.isVerified && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success text-2xs font-bold">
          <CheckCircle2 className="w-3 h-3" /> {t('Verified')}
        </span>
      )}
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/50 text-amber-800 text-2xs font-bold">
        {(() => {
          const c = totalRatings > 0 ? heartColorForRating(avgRating) : emptyHeartColor();
          return <Heart className={cn('w-3 h-3', c.fill, c.text)} />;
        })()}
        {totalRatings > 0 ? `${avgRating.toFixed(1)} (${totalRatings})` : t('New')}
      </span>
    </>
  );

  const subtitleEl = (
    <p className="text-xs font-semibold text-slate-500">
      {caregiver.isIndividual
        ? [caregiver.profession, caregiver.experienceYears ? `${caregiver.experienceYears}+ ${t('yrs exp')}` : null, cityLabel].filter(Boolean).join(' • ') || caregiver.type
        : [caregiver.type, cityLabel].filter(Boolean).join(' • ')}
    </p>
  );

  const factChipsEl = (
    <div className="flex flex-wrap gap-1.5">
      {locCount > 0 && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-slate-600 text-2xs font-bold">
          <CalendarCheck className="w-3 h-3 text-primary" />
          {locCount} {locCount === 1 ? t('location') : t('locations')}
        </span>
      )}
      {has24x7 ? (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-success/10 text-success text-2xs font-bold">
          <Clock className="w-3 h-3" /> {t('Open 24/7')}
        </span>
      ) : dayChipLabel ? (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-slate-600 text-2xs font-bold">
          <Clock className="w-3 h-3 text-primary" /> {dayChipLabel} {t('slots')}
        </span>
      ) : null}
      {whatsappBookingEnabled && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-slate-600 text-2xs font-bold">
          <WhatsAppIcon className="w-3 h-3 text-[#128C7E]" /> {t('WhatsApp booking')}
        </span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col bg-slate-50 min-h-screen pb-6">
      {/* Sticky app-style header: back always visible */}
      {topBar(caregiver.name, true)}

      {/* Business Showcase Banner (business types) */}
      {caregiver.banner && !bannerError && (
        <div className="relative h-44 sm:h-56 lg:h-72 lg:mx-8 lg:mt-6 lg:rounded-3xl overflow-hidden bg-slate-200 shadow-xs">
          <img
            src={caregiver.banner}
            alt={caregiver.name}
            className="w-full h-full object-cover cursor-zoom-in"
            onClick={() => setPhotoViewer(caregiver.banner)}
            onError={() => setBannerError(true)}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/40 to-transparent" />
        </div>
      )}

      {/* Mobile identity hero (Variation 2): full-bleed block — name → badges → subtitle → fact chips */}
      <section className="lg:hidden bg-white border-b border-slate-200/70 px-4 py-4">
        <div className="flex items-center gap-3">
          {avatarEl}
          <div className="flex-1 min-w-0">
            <h1 className="font-heading text-[17px] font-extrabold text-slate-900 leading-tight">{caregiver.name}</h1>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">{badgesEl}</div>
          </div>
        </div>
        <div className="mt-1.5">{subtitleEl}</div>
        <div className="mt-2.5">{factChipsEl}</div>
        {caregiver.accreditations.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            {chipRow(caregiver.accreditations, true)}
          </div>
        )}
      </section>

      <div className="p-4 md:p-6 lg:p-8 space-y-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-8 lg:items-start lg:space-y-0">
        {/* Regional USP / Highlight (desktop: full-width row above the columns) */}
        {caregiver.usp && (
          <section className="hidden lg:block bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 lg:col-span-2 lg:row-start-2">
            <div className="font-heading text-base font-bold text-slate-900 leading-snug markdown-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{caregiver.usp}</ReactMarkdown>
            </div>
          </section>
        )}

        {/* Summary rail (desktop): identity + quick CTAs, pinned below header & topBar while details scroll. */}
        <div className="space-y-4 lg:sticky lg:top-[150px] lg:self-start lg:row-start-1">
        {/* Identity (desktop summary card) */}
        <section className="hidden lg:block bg-white rounded-3xl border border-slate-200/70 shadow-xs p-5">
          <div className="flex items-start gap-4">
            {avatarEl}
            <div className="flex-1 min-w-0">
              <h1 className="font-heading text-xl lg:text-2xl font-bold text-slate-900 leading-snug">{caregiver.name}</h1>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">{badgesEl}</div>
              <div className="mt-1">{subtitleEl}</div>
              <div className="mt-3">{factChipsEl}</div>
            </div>
          </div>

          {/* Accreditation & Certifications */}
          {caregiver.accreditations.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
              {chipRow(caregiver.accreditations, true)}
            </div>
          )}
        </section>

        {/* Desktop quick CTAs inside the sticky summary rail (matches mobile quick-action bar). */}
        {(whatsappBookingEnabled || !caregiver.isIndividual) && (
          <div className="hidden lg:flex flex-col gap-2.5">
            {!caregiver.isIndividual && (
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`tel:${caregiver.phone}`}
                  onClick={() => logContactEvent('phone_call', undefined, caregiver.phone)}
                  className="flex items-center justify-center gap-1.5 bg-success text-white h-11 rounded-2xl font-bold text-xs shadow-sm shadow-success/20 active:scale-95 transition-all"
                >
                  <Phone className="w-3.5 h-3.5" /> {t('Call')}
                </a>
                <WhatsAppButton
                  phone={caregiver.whatsapp || caregiver.phone || ''}
                  className="h-11 px-4 text-xs rounded-2xl"
                  onClick={() => logContactEvent('whatsapp_chat', undefined, caregiver.whatsapp || caregiver.phone)}
                />
              </div>
            )}
            {whatsappBookingEnabled && (
              <button
                type="button"
                onClick={() => openBooking(caregiver.locations.length > 1 ? -1 : 0)}
                className="flex items-center justify-center gap-2 w-full h-11 bg-primary text-white rounded-2xl font-bold text-xs shadow-sm shadow-primary/20 active:scale-95 transition-all"
              >
                <CalendarCheck className="w-4 h-4" /> {t('Book via WhatsApp')}
              </button>
            )}
          </div>
        )}
        </div>

        {/* Regional USP / Highlight (mobile: right after identity) */}
        {caregiver.usp && (
          <section className="lg:hidden bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4">
            <div className="font-heading text-base font-bold text-slate-900 leading-snug markdown-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{caregiver.usp}</ReactMarkdown>
            </div>
          </section>
        )}

        {/* Scrolling detail column (desktop) */}
        <div className="space-y-4 lg:space-y-5 min-w-0 lg:col-start-2 lg:row-start-1">
        {/* Specialities */}
        {caregiver.specialities.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 lg:p-5 space-y-3">
            {sectionHeader(<Stethoscope className="w-4 h-4 text-primary" />, t('Specialities'))}
            {chipRow(caregiver.specialities)}
          </section>
        )}

        {/* Diagnostic Services */}
        {caregiver.diagnosticServices.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 lg:p-5 space-y-3">
            {sectionHeader(<Zap className="w-4 h-4 text-primary" />, t('Diagnostic Services'))}
            <div className="flex flex-wrap gap-1.5">
              {caregiver.diagnosticServices.map((s: any, i: number) => (
                <Badge key={`${s.name}-${i}`} variant="neutral" className="bg-slate-50 border-slate-200 text-slate-600 text-2xs font-bold">
                  {s.name}{s.type ? ` · ${s.type}` : ''}
                </Badge>
              ))}
            </div>
          </section>
        )}

        {/* Hospital Facilities */}
        {caregiver.facilities.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 lg:p-5 space-y-3">
            {sectionHeader(<Building2 className="w-4 h-4 text-primary" />, t('Facilities'))}
            {chipRow(caregiver.facilities)}
          </section>
        )}

        {/* Associated Doctors */}
        {caregiver.doctors.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 lg:p-5 space-y-3">
            {sectionHeader(<Stethoscope className="w-4 h-4 text-primary" />, t('Our Doctors'))}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {caregiver.doctors.map((doc: any) => {
                const docName = [doc.salutation_name, doc.first_name, doc.last_name].filter(Boolean).join(' ');
                return (
                  <button
                    key={doc.doctor_id || doc.id}
                    type="button"
                    onClick={() => doc.doctor_id && navigate(`/profile/${doc.doctor_id}`)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200/70 bg-slate-50 hover:border-primary/40 text-left transition-all"
                  >
                    <div className="w-11 h-11 rounded-full overflow-hidden bg-slate-100 flex-shrink-0">
                      {doc.profile_photo ? (
                        <img src={doc.profile_photo} alt={docName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="w-full h-full flex items-center justify-center font-bold text-primary text-xs">
                          {docName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{docName}</p>
                      <p className="text-2xs font-semibold text-slate-500 truncate">
                        {doc.specializations || doc.profession || 'Doctor'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Ambulances / Mortuary Vans */}
        {caregiver.vehicles.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 lg:p-5 space-y-3">
            {sectionHeader(<Navigation className="w-4 h-4 text-primary" />, t('Our Vehicles'))}
            <div className="space-y-2.5">
              {caregiver.vehicles.map((v: any, i: number) => (
                <div key={v.id || i} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200/70 bg-slate-50">
                  <div className="w-20 h-16 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
                    {v.vehicle_image ? (
                      <img src={v.vehicle_image} alt={v.vehicle_number || 'Vehicle'} className="w-full h-full object-cover" />
                    ) : (
                      <span className="w-full h-full flex items-center justify-center text-slate-300">
                        <Navigation className="w-5 h-5" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {v.vehicle_number || t('Vehicle')}
                    </p>
                    <p className="text-2xs font-semibold text-slate-500 truncate">
                      {[v.type, v.model].filter(Boolean).join(' · ') || '—'}
                      {v.city ? ` · ${v.city}` : ''}
                    </p>
                    {v.contact_number && (
                      <a href={`tel:${v.contact_number}`} className="inline-flex items-center min-h-[44px] py-1 text-2xs font-bold text-primary hover:underline">
                        {t('Booking Contact')}: {v.contact_number}
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Booking: locations, hours, contacts, conditions — the conversion step, visually promoted */}
        <section className="bg-white rounded-3xl border-2 border-primary/60 shadow-[0_6px_20px_rgba(11,77,143,0.10)] p-3 sm:p-4 space-y-3">
          {sectionHeader(<CalendarCheck className="w-4 h-4 text-primary" />, t('Booking'))}
          {caregiver.locations.length > 0 ? (
            caregiver.locations.map((loc: any, li: number) => {
              const is24x7Loc = loc.schedules.some((s: any) => s.is24x7);
              const dayGroups = buildDayGroups(loc.schedules);
              const km = (loc.lat && loc.lng && userCoords)
                ? distanceKm(userCoords, { lat: Number(loc.lat), lng: Number(loc.lng) })
                : null;
              return (
              <div key={li} className="bg-slate-50/80 border border-slate-200/70 rounded-2xl p-3 space-y-2.5">
                {/* Address Block (Full Width on Mobile so text doesn't squish) */}
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    {loc.address && (
                      <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed">
                        {loc.address}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {km !== null ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                          <Navigation className="w-3 h-3 shrink-0" />
                          {km.toFixed(1)} {t('km away')}
                        </span>
                      ) : <span />}
                      <a
                        href={routeUrl(loc)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => logContactEvent('map_click', loc)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 bg-white border border-primary/25 text-primary rounded-xl font-bold text-xs shadow-2xs hover:bg-primary/5 active:scale-95 transition-all"
                      >
                        <Navigation className="w-3.5 h-3.5" /> {t('Route Map')}
                      </a>
                    </div>
                  </div>
                </div>

                {/* Opening hours: clean stacked day + pill slots on mobile, inline on sm+ */}
                <div className="rounded-xl border border-slate-200/70 bg-white divide-y divide-slate-100 overflow-hidden">
                  {is24x7Loc ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-800">
                        <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                        {t('Every Day')}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-success/10 text-success font-bold text-[11px] uppercase tracking-wide">
                        {t('Open 24/7')}
                      </span>
                    </div>
                  ) : dayGroups.length > 0 ? (
                    dayGroups.map((g, gi) => (
                      <div key={gi} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 px-3 py-2.5 text-xs">
                        <div className="flex items-center gap-2 shrink-0">
                          <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="font-bold text-slate-800">{g.label}</span>
                        </div>
                        <div className="flex flex-wrap sm:justify-end gap-1.5 pl-5.5 sm:pl-0">
                          {g.slots.length > 0 ? (
                            g.slots.map((slot: string, si: number) => (
                              <span
                                key={si}
                                className="inline-flex items-center px-2.5 py-1 rounded-lg bg-primary/8 text-primary text-[11px] font-semibold whitespace-nowrap"
                              >
                                {slot}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 font-semibold">{t('Closed')}</span>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="px-3 py-2.5 text-xs text-slate-500">{t('Schedule not published yet')}</div>
                  )}
                </div>

                {/* Booking contacts: phone + WhatsApp as tappable hyperlinks */}
                {(loc.bookingPhone || loc.bookingWhatsapp) && (
                  <div className="flex flex-wrap gap-2">
                    {loc.bookingPhone && (
                      <a
                        href={`tel:+91${String(loc.bookingPhone).replace(/\D/g, '')}`}
                        onClick={() => logContactEvent('phone_call', loc, loc.bookingPhone)}
                        className="inline-flex items-center gap-1.5 h-11 px-3.5 bg-success/10 text-success rounded-xl text-xs font-bold active:scale-95 transition-all"
                      >
                        <Phone className="w-3.5 h-3.5" /> {loc.bookingPhone}
                      </a>
                    )}
                    {loc.bookingWhatsapp && (
                      <a
                        href={`https://wa.me/91${String(loc.bookingWhatsapp).replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => logContactEvent('whatsapp_chat', loc, loc.bookingWhatsapp)}
                        className="inline-flex items-center gap-1.5 h-11 px-3.5 bg-[#25D366]/10 text-[#128C7E] rounded-xl text-xs font-bold active:scale-95 transition-all"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" /> {loc.bookingWhatsapp}
                      </a>
                    )}
                  </div>
                )}

                {/* Booking condition (optional, per location) */}
                {loc.bookingCondition && (
                  <div className="bg-amber-50 border border-amber-200/70 rounded-lg p-2.5 text-2xs font-semibold text-amber-800 leading-relaxed">
                    {loc.bookingCondition}
                  </div>
                )}

                {/* Book via WhatsApp — only when the provider enabled WhatsApp booking */}
                {loc.bookingWhatsapp && (
                  <button
                    type="button"
                    onClick={() => openBooking(li)}
                    className="flex items-center justify-center gap-2 w-full h-11 bg-primary text-white rounded-2xl font-bold text-xs shadow-sm shadow-primary/20 active:scale-95 transition-all"
                  >
                    <CalendarCheck className="w-4 h-4" /> {t('Book via WhatsApp')}
                  </button>
                )}
              </div>
              );
            })
          ) : (
            <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-6 text-center">
              <p className="text-xs font-semibold text-slate-500">{t('Schedule not published yet. Request a visit or call directly.')}</p>
            </div>
          )}
        </section>

        {/* Ratings & Reviews */}
        <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 lg:p-5 space-y-3.5">
          <div className="border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {(() => {
                  const c = totalRatings > 0 ? heartColorForRating(avgRating) : emptyHeartColor();
                  return <Heart className={cn('w-4 h-4', c.fill, c.text)} />;
                })()}
                <h2 className="font-heading text-sm font-bold text-slate-900">{t('Ratings & Reviews')}</h2>
              </div>
              <span className="text-xs font-bold text-slate-700">
                {totalRatings > 0 ? `${avgRating.toFixed(1)} / 5 (${totalRatings})` : t('No ratings yet')}
              </span>
            </div>
          </div>

          {isBeneficiary && canRate && (
            <form onSubmit={handleRatingSubmit} className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-slate-800">{t('Rate this caregiver')}</p>
              {userRatingPending && (
                <p className="text-2xs font-semibold text-amber-700 bg-amber-50 border border-amber-200/70 rounded-lg px-2.5 py-1.5">
                  {t('Your rating is pending admin approval.')}
                </p>
              )}
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((heart) => {
                  // Filled heart tiles take the level color of the rating
                  // being given: 1 = rose, 2 = red, 3 = orange, 4-5 = green.
                  const c = heart <= selectedStar ? heartTileFor(selectedStar) : null;
                  return (
                    <button
                      key={heart}
                      type="button"
                      onClick={() => setSelectedStar(heart)}
                      aria-label={`Rate ${heart} heart${heart > 1 ? 's' : ''}`}
                      className={cn(
                        "w-11 h-11 rounded-xl border flex items-center justify-center active:scale-90 transition-all",
                        c ? cn(c.tileBg, c.tileBorder) : "bg-white border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <GradientHeart
                        level={selectedStar}
                        empty={heart > selectedStar}
                        className="w-6 h-6"
                      />
                    </button>
                  );
                })}
              </div>
              <textarea
                rows={2}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder={t('Share your experience (optional)...')}
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs font-medium text-slate-800 resize-none focus:outline-none focus:border-primary"
              />
              <Button
                type="submit"
                loading={ratingSubmitting}
                disabled={selectedStar < 1}
                className="h-11 px-5 text-xs font-bold rounded-xl"
              >
                {t('Save Rating')}
              </Button>
            </form>
          )}

          {isBeneficiary && isOwnProfileView && (
            <p className="text-2xs font-semibold text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2.5">
              {t('You cannot rate your own profile.')}
            </p>
          )}

          {isBeneficiary && !canRate && !isOwnProfileView && (
            <p className="text-2xs font-semibold text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2.5">
              {t('Only users who have called or booked this caregiver can give a rating.')}
            </p>
          )}

          {reviews.length > 0 && (
            <div className="space-y-2.5">
              {reviews.slice(0, showAllReviews ? reviews.length : 5).map((rev) => (
                <div key={rev.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      {rev.beneficiary_name?.trim() || t('Patient')}
                    </span>
                    {(() => {
                      const c = heartColorForRating(Number(rev.rating));
                      return (
                        <span className={cn('inline-flex items-center gap-0.5 text-xs font-bold', c.text)}>
                          {Number(rev.rating) === 1 ? (
                            <HeartCrack className="w-3 h-3 fill-rose-600 text-rose-600" />
                          ) : (
                            <Heart className={cn('w-3 h-3', c.fill, c.text)} />
                          )}
                          {rev.rating}
                        </span>
                      );
                    })()}
                  </div>
                  {rev.review && <p className="text-xs text-slate-600 leading-relaxed">{rev.review}</p>}
                </div>
              ))}
              {reviews.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllReviews(v => !v)}
                  className="w-full py-2 text-xs font-bold text-primary hover:underline"
                >
                  {showAllReviews ? t('Show less') : `${t('Show all reviews')} (${reviews.length})`}
                </button>
              )}
            </div>
          )}
        </section>
        </div>
      </div>

      {/* Booking Modal Sheet — WhatsApp booking form */}
      {bookingModal.open && caregiver && (() => {
        const bookingLoc = caregiver.locations[bookingLocIdx] || caregiver.locations[0];
        const dates = upcomingDates(7);
        const selected = bookingDate ? slotsForDate(bookingLoc, bookingDate) : null;
        const todayYmd = ymd(new Date());
        const now = new Date();
        const minTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const closedAll = selected ? (!selected.is24x7 && selected.slots.length === 0) : false;
        const dayNames = dates.map(d => {
          const jsDay = new Date(d + 'T00:00:00').getDay();
          return WEEKDAY_ORDER[jsDay === 0 ? 6 : jsDay - 1].toLowerCase();
        });
        // Multiple locations: ask the user which address to book at first
        const needsPick = caregiver.locations.length > 1 && bookingLocIdx < 0;
        if (needsPick) {
          return (
            <div
              className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setBookingModal({ open: false })}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md max-h-[85vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 lg:p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-heading text-base font-bold text-slate-900">{t('Book Appointment')}</h3>
                    <p className="text-xs text-primary font-semibold">{caregiver.name}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close modal"
                    onClick={() => setBookingModal({ open: false })}
                    className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs font-bold text-slate-700">{t('Where do you want to book?')}</p>
                {caregiver.locations.map((loc: any, i: number) => {
                  const loc24x7 = loc.schedules?.some((s: any) => s.is24x7);
                  const km = (loc.lat && loc.lng && userCoords)
                    ? distanceKm(userCoords, { lat: Number(loc.lat), lng: Number(loc.lng) })
                    : null;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setBookingLocIdx(i);
                        setBookingDate('');
                        setBookingSlot('');
                        setBookingTime('');
                      }}
                      className="w-full text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-primary/50 hover:bg-white transition-colors space-y-1"
                    >
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <p className="flex-1 text-xs font-semibold text-slate-800 leading-relaxed">
                          {loc.address || `${t('Location')} ${i + 1}`}
                        </p>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pl-6">
                        {km !== null && (
                          <span className="text-2xs font-bold text-primary">{t('You are')} {km.toFixed(1)} {t('km away')}</span>
                        )}
                        {loc24x7 && (
                          <span className="px-2 py-0.5 rounded-full bg-success/10 text-success font-bold text-2xs uppercase tracking-wide">
                            {t('Open 24/7')}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        }
        return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('Book Appointment')}
          className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setBookingModal({ open: false })}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900">{t('Book Appointment')}</h3>
                <p className="text-xs text-primary font-semibold">{caregiver.name}</p>
                {bookingLoc?.bookingCondition && (
                  <p className="text-2xs font-semibold text-amber-700 bg-amber-50 border border-amber-200/70 rounded-lg px-2 py-1 mt-1.5">
                    {bookingLoc.bookingCondition}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setBookingModal({ open: false })}
                className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBookingSubmit} className="space-y-3">
              <div>
                <label className="block text-2xs font-bold text-slate-600 mb-1">{t('Your Name *')}</label>
                <input
                  type="text"
                  required
                  value={bookingName}
                  onChange={(e) => setBookingName(e.target.value)}
                  placeholder={t('Enter patient name')}
                  className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-sm font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-2xs font-bold text-slate-600 mb-1">{t('Mobile Number *')}</label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  autoComplete="tel"
                  value={bookingMobile}
                  onChange={(e) => setBookingMobile(e.target.value)}
                  placeholder={t('10-digit mobile number')}
                  className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-sm font-semibold text-slate-800"
                />
              </div>

              {/* Select date — upcoming days only */}
              <div>
                <label className="block text-2xs font-bold text-slate-600 mb-1.5">{t('Select Date *')}</label>
                <div className="flex gap-1.5 overflow-x-auto h-scroll no-scrollbar pb-1">
                  {dates.map((d, di) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => { setBookingDate(d); setBookingSlot(''); setBookingTime(''); }}
                      className={cn(
                        'shrink-0 px-3.5 h-10 rounded-xl border text-xs font-bold transition-all active:scale-95',
                        bookingDate === d
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white border-slate-200 text-slate-600'
                      )}
                    >
                      {t(dateLabel(d))}
                    </button>
                  ))}
                </div>
              </div>

              {/* Select time — slot chips for scheduled locations; free-form time
                  picker only for 24/7 locations (today's past times are blocked) */}
              {bookingDate && selected && (
                <div>
                  <label className="block text-2xs font-bold text-slate-600 mb-1.5">{t('Select Time *')}</label>
                  {selected.is24x7 ? (
                    <input
                      type="time"
                      required
                      min={bookingDate === todayYmd ? minTime : undefined}
                      value={bookingTime}
                      onChange={(e) => {
                        setBookingTime(e.target.value);
                        if (e.target.value) setBookingSlot(to12h(e.target.value));
                        else setBookingSlot('');
                      }}
                      className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-sm font-semibold text-slate-800"
                    />
                  ) : closedAll ? (
                    <p className="text-2xs font-semibold text-amber-700 bg-amber-50 border border-amber-200/70 rounded-lg px-3 py-2">
                      {t('No slots left for this day. Please pick another date.')}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selected.slots.map((sl) => (
                        <button
                          key={sl}
                          type="button"
                          onClick={() => setBookingSlot(sl)}
                          className={cn(
                            'px-3.5 h-10 rounded-xl border text-xs font-bold transition-all active:scale-95',
                            bookingSlot === sl
                              ? 'bg-primary text-white border-primary'
                              : 'bg-white border-slate-200 text-slate-600'
                          )}
                        >
                          {sl}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-2xs font-bold text-slate-600 mb-1">{t('Reason / Notes (Optional)')}</label>
                <textarea
                  rows={2}
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder={t('Briefly describe your visit...')}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-semibold text-slate-800 resize-none"
                />
              </div>

              {bookingLoc?.bookingWhatsapp ? (
                <Button
                  fullWidth
                  type="submit"
                  loading={bookingSubmitting}
                  disabled={!bookingDate || !bookingSlot}
                  className="h-11 text-xs font-bold rounded-xl bg-[#25D366]"
                >
                  <WhatsAppIcon className="w-4 h-4" /> {t('Send Booking on WhatsApp')}
                </Button>
              ) : (
                <p className="text-2xs font-semibold text-slate-500 text-center">
                  {t('Booking is not available for this location right now.')}
                </p>
              )}
            </form>
          </div>
        </div>
        );
      })()}

      {/* Fullscreen photo viewer (WhatsApp profile-pic style) */}
      {photoViewer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('Provider photo')}
          className="fixed inset-0 z-[120] bg-black/95 flex items-center justify-center"
          onClick={() => setPhotoViewer(null)}
        >
          <img
            src={photoViewer}
            alt=""
            className="max-w-full max-h-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            aria-label="Close"
            onClick={() => setPhotoViewer(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Sticky Quick Actions — personal contact numbers are never shown for
          individual caregivers, so they only get booking. Booking requires a
          provider-enabled WhatsApp booking number. */}
      {(whatsappBookingEnabled || !caregiver.isIndividual) && (
      <div className="lg:hidden sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 mx-3 mb-2 flex justify-center px-3 py-2.5 bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-2xl shadow-lg">
        <div className="w-full max-w-md flex gap-2 justify-center">
          {whatsappBookingEnabled && (
            <button
              type="button"
              onClick={() => openBooking(caregiver.locations.length > 1 ? -1 : 0)}
              className="flex-[1.5] flex items-center justify-center gap-1.5 bg-primary text-white h-11 rounded-xl font-bold active:scale-95 transition-all text-xs"
            >
              <CalendarCheck className="w-4 h-4" /> {t('Book')}
            </button>
          )}
          {!caregiver.isIndividual && (
            <a
              href={`tel:${caregiver.phone}`}
              onClick={() => logContactEvent('phone_call', undefined, caregiver.phone)}
              aria-label={t('Call')}
              className="w-11 h-11 shrink-0 flex items-center justify-center bg-slate-100 text-primary rounded-xl active:scale-95 transition-all"
            >
              <Phone className="w-4 h-4" />
            </a>
          )}
          {!caregiver.isIndividual && (
            <a
              href={`https://wa.me/${(() => {
                const d = String(caregiver.whatsapp || caregiver.phone || '').replace(/\D/g, '');
                return d.length === 10 ? `91${d}` : d;
              })()}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => logContactEvent('whatsapp_chat', undefined, caregiver.whatsapp || caregiver.phone)}
              aria-label="WhatsApp"
              className="w-11 h-11 shrink-0 flex items-center justify-center bg-slate-100 text-primary rounded-xl active:scale-95 transition-all"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>
      )}

      {/* Booking Confirmation */}
      {confirmedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('Booking Confirmed!')}
          className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9 text-success" />
              </div>
              <h3 className="font-heading text-lg font-bold text-slate-900">{t('Booking Confirmed!')}</h3>
              <p className="text-xs font-semibold text-slate-500">
                {t('Booking #')}{confirmedBooking.id || ''} · {t('Keep your phone nearby')}
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl border border-slate-200/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-2xs font-bold text-slate-400 uppercase tracking-wide">{t('Provider')}</span>
                <span className="text-sm font-bold text-slate-900 truncate">
                  {confirmedBooking.caregiver_name || caregiver.name}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-2xs font-bold text-slate-400 uppercase tracking-wide">{t('When')}</span>
                <span className="text-sm font-bold text-slate-900">
                  {confirmedBooking.booking_day || dateLabel(bookingDate)} · {confirmedBooking.time_slot || bookingSlot}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-2xs font-bold text-slate-400 uppercase tracking-wide">{t('Patient')}</span>
                <span className="text-sm font-bold text-slate-900">
                  {confirmedBooking.beneficiary_name || bookingName.trim()} · {bookingMobile.trim()}
                </span>
              </div>
            </div>

            <p className="text-2xs font-semibold text-slate-500 text-center leading-relaxed">
              {t('You will get a call on this number. Find all your bookings anytime in')}
              <span className="text-primary font-bold">{` ${t('My Bookings')}`}</span>.
            </p>

            {!caregiver.isIndividual && (
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:${confirmedBooking.caregiver_mobile || caregiver.phone}`}
                  onClick={() => logContactEvent('phone_call', undefined, confirmedBooking.caregiver_mobile || caregiver.phone)}
                  className="h-12 bg-success text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <Phone className="w-4 h-4" /> {t('Call Now')}
                </a>
                <WhatsAppButton
                  phone={String(confirmedBooking.caregiver_whatsapp || confirmedBooking.caregiver_mobile || caregiver.phone || '')}
                  message={`Hello, I booked an appointment (${confirmedBooking.booking_day || dateLabel(bookingDate)}, ${confirmedBooking.time_slot || bookingSlot}) through MoDaaktar. My name is ${bookingName.trim()}.`}
                  className="h-12 text-xs"
                  onClick={() => logContactEvent('whatsapp_chat', undefined, confirmedBooking.caregiver_whatsapp || confirmedBooking.caregiver_mobile || caregiver.phone)}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate('/my-bookings')}
              className="w-full h-12 bg-primary text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <CalendarCheck className="w-3.5 h-3.5" /> {t('View My Bookings')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmedBooking(null)}
              className="w-full h-10 text-xs font-bold text-slate-500 active:scale-95"
            >
              {t('Done')}
            </button>
          </div>
        </div>
      )}

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function PencilIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-primary">
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

// Gradient stops per rating level, matching the rating palette
// (1 = rose, 2 = red, 3 = orange, 4-5 = green).
const HEART_GRADIENTS: Record<number, { from: string; to: string; rim: string }> = {
  1: { from: '#FDA4AF', to: '#E11D48', rim: '#BE123C' },
  2: { from: '#FCA5A5', to: '#DC2626', rim: '#B91C1C' },
  3: { from: '#FDBA74', to: '#EA580C', rim: '#C2410C' },
  4: { from: '#6EE7B7', to: '#059669', rim: '#047857' },
  5: { from: '#34D399', to: '#047857', rim: '#065F46' },
};
const EMPTY_HEART_GRADIENT = { from: '#F5F3FF', to: '#DDD6FE', rim: '#C4B5FD' };

// 3D-look heart: vertical light-to-dark gradient, darker rim, glossy
// highlight and a soft drop shadow. Used in the rate widget.
function GradientHeart({ level, empty = false, className }: { level: number; empty?: boolean; className?: string }) {
  const rawId = useId();
  const gradId = `heart-grad-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const g = empty ? EMPTY_HEART_GRADIENT : (HEART_GRADIENTS[level] || HEART_GRADIENTS[4]);
  return (
    <svg viewBox="0 0 24 24" className={cn('drop-shadow-[0_1px_1.5px_rgba(15,23,42,0.28)]', className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor={g.from} />
          <stop offset="100%" stopColor={g.to} />
        </linearGradient>
      </defs>
      <path
        d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
        fill={`url(#${gradId})`}
        stroke={g.rim}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <ellipse
        cx="8.6"
        cy="7.4"
        rx="2.7"
        ry="1.5"
        fill="#fff"
        opacity={empty ? 0.8 : 0.4}
        transform="rotate(-22 8.6 7.4)"
      />
    </svg>
  );
}
