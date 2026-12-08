import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Star, Heart, HeartCrack, CalendarClock, CheckCircle2, MapPin, X } from 'lucide-react';
import { cn, percent } from '@/src/lib/utils';
import { Link } from 'react-router-dom';
import { useLang } from '@/src/i18n';
import { reportImpressions } from '@/src/lib/analytics';
import { lockBodyScroll, unlockBodyScroll } from '@/src/lib/scrollLock';

// Star with full / half / empty fill, used on cards and in the ratings sheet
export function RatingStar({ fill, className = 'w-3.5 h-3.5' }: { fill: 'full' | 'half' | 'empty'; className?: string }) {
  return (
    <span className={cn('relative inline-block shrink-0', className)}>
      <Star className={cn('absolute inset-0 w-full h-full', fill === 'full' && 'fill-amber-400 text-amber-500', fill !== 'full' && 'text-slate-300')} />
      {fill === 'half' && (
        <span className="absolute inset-0 overflow-hidden w-1/2">
          <Star className="w-full h-full fill-amber-400 text-amber-500" />
        </span>
      )}
    </span>
  );
}

export function starFillFor(avg: number): ('full' | 'half' | 'empty')[] {
  return [1, 2, 3, 4, 5].map(i =>
    avg >= i - 0.25 ? 'full' : avg >= i - 0.75 ? 'half' : 'empty'
  );
}

// Heart color by rating level (the same rule the card pill uses):
// 1 = broken (rose), 2 = red, 3 = orange, 4-5 = green. Shared by the
// reviews sheet so one color always means the same rating level.
export function heartColorForRating(rating: number): { fill: string; text: string; bar: string } {
  const r = Math.max(1, Math.round(rating));
  if (r <= 1) return { fill: 'fill-rose-600', text: 'text-rose-600', bar: 'bg-rose-500' };
  if (r === 2) return { fill: 'fill-red-500', text: 'text-red-500', bar: 'bg-red-500' };
  if (r === 3) return { fill: 'fill-orange-500', text: 'text-orange-500', bar: 'bg-orange-500' };
  return { fill: 'fill-emerald-500', text: 'text-emerald-500', bar: 'bg-emerald-500' };
}

export function emptyHeartColor(): { fill: string; text: string; bar: string } {
  return { fill: 'fill-slate-300', text: 'text-slate-300', bar: 'bg-slate-300' };
}

// Green heart rating icon (theme success color) — used in the ratings sheet
export function RatingHeart({ fill, color = { fill: 'fill-success', text: 'text-success' }, className = 'w-3.5 h-3.5' }: {
  fill: 'full' | 'half' | 'empty';
  color?: { fill: string; text: string };
  className?: string;
}) {
  return (
    <span className={cn('relative inline-block shrink-0', className)}>
      <Heart
        className={cn(
          'absolute inset-0 w-full h-full',
          fill === 'full' ? cn(color.fill, color.text) : 'text-slate-300'
        )}
      />
      {fill === 'half' && (
        <span className="absolute inset-0 overflow-hidden w-1/2">
          <Heart className={cn('w-full h-full', color.fill, color.text)} />
        </span>
      )}
    </span>
  );
}

export interface Caregiver {
  id: string;
  name: string;
  type: string;
  category: string;
  distance: string;
  specialties: string[];
  availability: string;
  isVerified: boolean;
  isOnline?: boolean;
  isFeatured?: boolean;
  phone: string;
  whatsapp: string;
  address: string;
  display_photo?: string;
  display_banner?: string;
  profession?: string;
  experience_years?: string | null;
  is_individual?: boolean;
  avg_rating?: number;
  rating_count?: number;
  coords?: [number, number];
  location_count?: number;
}

interface CaregiverCardProps {
  caregiver: Caregiver;
  key?: string | number;
}

// Maps a raw API caregiver row (/api/caregivers or /api/search/unified)
// to the shape CaregiverCard expects. `distanceLabel` is the fallback
// distance text when no computed distance exists.
export function mapCaregiverForCard(c: any, distanceLabel: string, t: (s: string) => string): Caregiver {
  const isIndividual = /individual/i.test(String(c.type_name || ''));
  const specs = String(c.specializations || '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);
  const services = String(c.services || '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);
  const hasDistance = c.distance_km !== undefined && c.distance_km !== null;
  return {
    id: c.id.toString(),
    name: c.display_name || t('Healthcare Professional'),
    phone: c.mobile,
    whatsapp: c.whatsapp || c.mobile,
    address: c.address || 'Odisha',
    // Individuals never show the generic "Individual Caregiver" label;
    // their profession (Doctor, Nurse, ...) takes its place.
    type: isIndividual ? (c.profession || t('Healthcare Professional')) : (c.type_name || t('Provider')),
    category: c.caregiver_type_id?.toString() || '1',
    distance: hasDistance
      ? `${Number(c.distance_km).toFixed(1)} ${t('km away')}`
      : distanceLabel,
    availability: c.availability_summary || t('By Appointment'),
    isVerified: !!c.is_verified,
    isOnline: c.last_seen && new Date(c.last_seen).getTime() > Date.now() - 5 * 60000,
    display_photo: c.display_photo,
    display_banner: c.display_banner,
    profession: c.profession || null,
    experience_years: c.experience_years || null,
    is_individual: isIndividual,
    avg_rating: Number(c.avg_rating || 0),
    rating_count: Number(c.rating_count || 0),
    location_count: Number(c.location_count || 0),
    specialties: specs.length > 0 ? specs : services
  };
}

export function CaregiverCard({ caregiver }: CaregiverCardProps) {
  const { t } = useLang();
  const [bannerError, setBannerError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [ratingsOpen, setRatingsOpen] = useState(false);
  const isIndividual = caregiver.is_individual ?? (!caregiver.display_banner && Boolean(caregiver.display_photo));

  const initials = caregiver.name
    .split(' ')
    .filter(Boolean)
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'MD';

  const hasRating = Number(caregiver.rating_count || 0) > 0;

  // Rating heart rule (by average rating): no reviews = gray; 1 = broken;
  // 2 = red; 3 = orange; 4-5 = green (top rated — card gets a pulse).
  const ratingLevel: 'gray' | 'broken' | 'red' | 'orange' | 'green' = !hasRating
    ? 'gray'
    : (() => {
        const r = Math.max(1, Math.round(Number(caregiver.avg_rating || 0)));
        return r <= 1 ? 'broken' : r === 2 ? 'red' : r === 3 ? 'orange' : 'green';
      })();

  const isBusiness = !isIndividual;
  const showBanner = isBusiness && Boolean(caregiver.display_banner) && !bannerError;
  const showAvatar = isIndividual;

  // Analytics: count an impression only when the card actually enters the
  // visible viewport (main fold). Cards below the fold that the user never
  // scrolls to are never counted. Fires once per card mount; the session
  // dedupe in reportImpressions prevents re-counts on re-mounts/pagination.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      // Fallback: no observer support — count it so data isn't lost
      reportImpressions([caregiver.id]);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.5)) {
          reportImpressions([caregiver.id]);
          io.disconnect();
        }
      },
      { threshold: [0.5] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [caregiver.id]);

  // Individuals: "Experience + distance from current location"
  const expYears = caregiver.experience_years ? String(caregiver.experience_years).replace(/[^0-9]/g, '') : '';
  const individualSubtitle = [
    expYears ? `${expYears}+ ${t('yrs exp')}` : '',
    caregiver.distance
  ].filter(Boolean).join(' · ');

  return (
    <div
      ref={rootRef}
      className={cn(
        "bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden transition-all active:scale-[0.99] h-full",
        caregiver.isFeatured && "border-primary/30 bg-primary/[0.02]"
      )}
      id={`caregiver-card-${caregiver.id}`}
    >
      <Link to={`/profile/${caregiver.id}`} className="block group h-full flex flex-col">
        {/* Business Showcase Banner (business types only) */}
        {showBanner && (
          <div className="relative h-28 lg:h-36 bg-slate-100">
            <img
              src={caregiver.display_banner}
              alt={caregiver.name}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
              onError={() => setBannerError(true)}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/55 via-slate-900/10 to-transparent" />
            {caregiver.isOnline && (
              <span
                title="Active recently"
                className="absolute top-2.5 right-2.5 w-3.5 h-3.5 rounded-full bg-success border-2 border-white/90 shadow-sm"
              />
            )}
            <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
              <h3 className="font-heading text-sm lg:text-base font-bold text-white truncate drop-shadow-sm group-hover:text-white">
                {caregiver.name}
              </h3>
              {caregiver.isVerified ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success text-white text-2xs font-bold shrink-0 shadow-sm">
                  <CheckCircle2 className="w-3 h-3" /> {t('Verified')}
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/90 text-amber-700 text-2xs font-bold shrink-0 shadow-sm">
                  {t('Not Verified')}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="p-4 lg:p-5 flex-1">
          <div className="flex items-start gap-3.5">
            {/* Avatar / Photo (individual caregivers only) */}
            {showAvatar && (
              <div className="relative shrink-0">
                <div className="w-14 h-14 lg:w-16 lg:h-16 bg-slate-100 rounded-2xl flex items-center justify-center font-bold text-primary text-sm lg:text-base border border-slate-200/80 overflow-hidden">
                  {caregiver.display_photo && !avatarError ? (
                    <img
                      src={caregiver.display_photo}
                      alt={caregiver.name}
                      className="w-full h-full object-cover"
                      onError={() => setAvatarError(true)}
                    />
                  ) : (
                    initials
                  )}
                </div>
                {caregiver.isOnline && (
                  <span
                    title="Active recently"
                    className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-success border-2 border-white"
                  />
                )}
              </div>
            )}

            {/* Main Info */}
            <div className="flex-1 min-w-0">
              {!showBanner && (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm lg:text-base font-bold text-slate-900 truncate group-hover:text-primary transition-colors">
                      {caregiver.name}
                    </h3>
                    <p className="text-xs lg:text-sm font-medium text-slate-500 truncate mt-0.5">
                      {isIndividual ? individualSubtitle : `${caregiver.type} · ${caregiver.distance}`}
                    </p>
                  </div>

                  {caregiver.isVerified ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success text-2xs font-bold shrink-0">
                      <CheckCircle2 className="w-3 h-3" /> {t('Verified')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/70 text-amber-700 text-2xs font-bold shrink-0">
                      {t('Not Verified')}
                    </span>
                  )}
                </div>
              )}

              {showBanner && (
                <p className="text-xs lg:text-sm font-medium text-slate-500 truncate">
                  {caregiver.type} · <MapPin className="w-3 h-3 inline-block -mt-0.5" /> {caregiver.distance}
                </p>
              )}

            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-2.5">
            {hasRating ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setRatingsOpen(true); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    setRatingsOpen(true);
                  }
                }}
                title={t('Ratings & Reviews')}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-amber-50 border border-amber-200/50 text-amber-800 text-2xs font-bold active:scale-95 transition-transform cursor-pointer"
              >
                {ratingLevel === 'broken' ? (
                  <HeartCrack className="w-3 h-3 fill-rose-600 text-rose-600 shrink-0" />
                ) : (
                  <Heart
                    className={cn(
                      'w-3 h-3 shrink-0',
                      ratingLevel === 'gray' && 'fill-slate-300 text-slate-300',
                      ratingLevel === 'red' && 'fill-red-500 text-red-500',
                      ratingLevel === 'orange' && 'fill-orange-500 text-orange-500',
                      ratingLevel === 'green' && 'fill-emerald-500 text-emerald-500 heart-pulse'
                    )}
                  />
                )}
                {Number(caregiver.avg_rating).toFixed(1)} ({caregiver.rating_count})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-amber-50 border border-amber-200/50 text-amber-800 text-2xs font-bold">
                <Heart className="w-3 h-3 fill-slate-300 text-slate-300 shrink-0" />
                {t('New')}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-slate-100 border border-slate-200/50 text-slate-600 text-2xs font-semibold truncate max-w-full">
              <CalendarClock className="w-3 h-3 text-primary shrink-0" />
              <span className="truncate">{caregiver.availability}</span>
            </span>
            {(caregiver.location_count ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-slate-100 border border-slate-200/50 text-slate-600 text-2xs font-bold">
                <MapPin className="w-3 h-3 text-primary shrink-0" />
                {caregiver.location_count} {caregiver.location_count === 1 ? t('location') : t('locations')}
              </span>
            )}
          </div>

          {/* Specialization chips */}
          {caregiver.specialties.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {caregiver.specialties.slice(0, 3).map((spec) => (
                <span key={spec} className="px-1.5 py-0.5 rounded-md bg-primary/[0.06] text-primary text-2xs font-bold">
                  {spec}
                </span>
              ))}
              {caregiver.specialties.length > 3 && (
                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-2xs font-bold">
                  +{caregiver.specialties.length - 3}
                </span>
              )}
            </div>
          )}
        </div>
      </Link>

      {/* Rating details sheet (sibling of the Link so taps don't navigate) */}
      {ratingsOpen && (
        <RatingsSheet
          caregiverId={caregiver.id}
          caregiverName={caregiver.name}
          avgRating={Number(caregiver.avg_rating || 0)}
          ratingCount={Number(caregiver.rating_count || 0)}
          onClose={() => setRatingsOpen(false)}
        />
      )}
      {/* Call / WhatsApp / Schedule actions intentionally live on the details page only */}
    </div>
  );
}

// Bottom sheet showing a caregiver's approved ratings and reviews
function RatingsSheet({ caregiverId, caregiverName, avgRating, ratingCount, onClose }: {
  caregiverId: string; caregiverName: string; avgRating: number; ratingCount: number; onClose: () => void;
}) {
  const { t } = useLang();
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<any[]>([]);
  const [avg, setAvg] = useState(avgRating);
  const [total, setTotal] = useState(ratingCount);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/caregivers/${caregiverId}/ratings`)
      .then(r => r.json())
      .then(j => {
        if (cancelled || j.status !== 'success' || !j.data) return;
        setReviews(j.data.reviews || []);
        setAvg(Number(j.data.avg_rating || avgRating));
        setTotal(Number(j.data.total_ratings || ratingCount));
      })
      .catch(() => { })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [caregiverId]);

  // Close on Escape and lock body scroll while the sheet is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    lockBodyScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockBodyScroll();
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Ratings & Reviews')}
      className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[80vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-heading text-base font-bold text-slate-900 truncate">{t('Ratings & Reviews')}</h3>
            <p className="text-xs text-primary font-semibold truncate">{caregiverName}</p>
          </div>
          <button
            type="button"
            aria-label={t('Close')}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }}
            className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary */}
        <div className="bg-emerald-50 border border-emerald-200/70 rounded-2xl p-4 flex items-center gap-4">
          <div className="text-center shrink-0">
            <p className="font-heading text-3xl font-black text-slate-900">{total > 0 ? avg.toFixed(1) : '—'}</p>
            <div className="flex items-center gap-0.5 mt-1">
              {total > 0 && Math.max(1, Math.round(avg)) <= 1 ? (
                // Average of ~1: a broken heart instead of a single filled heart
                <HeartCrack className="w-3.5 h-3.5 fill-rose-600 text-rose-600" />
              ) : (
                starFillFor(avg).map((f, i) => (
                  // Each heart carries its position's level color (1 = rose,
                  // 2 = red, 3 = orange, 4-5 = green), matching the breakdown.
                  <RatingHeart key={i} fill={f} color={total > 0 ? heartColorForRating(i + 1) : emptyHeartColor()} className="w-3.5 h-3.5" />
                ))
              )}
            </div>
            <p className="text-2xs font-bold text-slate-500 mt-1">
              {total > 0 ? `${total} ${total === 1 ? t('rating') : t('ratings')}` : t('No ratings yet')}
            </p>
          </div>
          <div className="flex-1 min-w-0">
            {[5, 4, 3, 2, 1].map(starVal => {
              const n = reviews.filter(r => Number(r.rating) === starVal).length;
              const pct = percent(n, total);
              const c = heartColorForRating(starVal);
              return (
                <div key={starVal} className="flex items-center gap-1.5 mb-1 last:mb-0">
                  <span className="text-2xs font-bold text-slate-500 w-2">{starVal}</span>
                  {starVal === 1 ? (
                    <HeartCrack className="w-2.5 h-2.5 fill-rose-600 text-rose-600 shrink-0" />
                  ) : (
                    <Heart className={cn('w-2.5 h-2.5 shrink-0', c.fill, c.text)} />
                  )}
                  <div className="flex-1 h-1.5 bg-white rounded-full overflow-hidden border border-emerald-200/60">
                    <div className={cn('h-full rounded-full', c.bar)} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-2xs font-bold text-slate-400 w-5 text-right">{n}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Review list */}
        {loading ? (
          <div className="space-y-2">
            {[...Array(3)].map((_, i) => <div key={i} className="h-16 bg-slate-100 rounded-xl animate-pulse" />)}
          </div>
        ) : reviews.length === 0 ? (
          <p className="text-xs font-semibold text-slate-500 text-center py-4">{t('No ratings yet')}</p>
        ) : (
          <div className="space-y-2.5">
            {reviews.map((rev: any) => (
              <div key={rev.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 truncate">
                    {rev.beneficiary_name?.trim() || t('Patient')}
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-2xs font-semibold text-slate-400">
                      {new Date(rev.updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    {(() => {
                      const rc = heartColorForRating(Number(rev.rating));
                      return (
                        <span className={cn('inline-flex items-center gap-0.5 text-xs font-bold', rc.text)}>
                          {Number(rev.rating) === 1 ? (
                            <HeartCrack className="w-3 h-3 fill-rose-600 text-rose-600" />
                          ) : (
                            <Heart className={cn('w-3 h-3', rc.fill, rc.text)} />
                          )}
                          {rev.rating}
                        </span>
                      );
                    })()}
                  </span>
                </div>
                {rev.review?.trim() && (
                  <p className="text-2xs font-medium text-slate-600 leading-relaxed">{rev.review}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
