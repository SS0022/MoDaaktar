import {
  Search, MapPin, ChevronRight, Stethoscope, Hospital, Truck,
  UserCircle, Building2, Activity, Droplets, ShieldCheck, Users,
  HeartPulse, Syringe, Pill, Microscope, LayoutGrid, ChevronDown
} from 'lucide-react';
import { CaregiverCard, mapCaregiverForCard } from '@/src/components/molecules/CaregiverCard';
import { LocationPickerSheet, SelectedLocation } from '@/src/components/molecules/LocationPickerSheet';
import { Link, useNavigate } from 'react-router-dom';
import React, { useState, useEffect, useRef } from 'react';
import { cn } from '@/src/lib/utils';
import { useLang } from '@/src/i18n';
import { useBackOnline } from '@/src/hooks/useOnlineStatus';

const ICON_MAP: Record<string, any> = {
  Stethoscope, Hospital, Truck, UserCircle, Building2,
  Activity, Droplets, ShieldCheck, Users, HeartPulse,
  Syringe, Pill, Microscope, LayoutGrid
};

function resolveCategoryIcon(cat: any) {
  if (cat.icon && ICON_MAP[cat.icon]) return ICON_MAP[cat.icon];
  const name = String(cat.name || '').toLowerCase();
  if (name.includes('hospital') || name.includes('clinic')) return Building2;
  if (name.includes('diagnostic')) return Microscope;
  if (name.includes('drug') || name.includes('pharmacy')) return Pill;
  if (name.includes('ambulance') || name.includes('mortuary')) return Truck;
  if (name.includes('individual') || name.includes('doctor')) return UserCircle;
  return Stethoscope;
}

function CategoryCardItem({
  cat,
  selectedLocation,
}: {
  key?: string | number;
  cat: any;
  selectedLocation: { value: string; type: string } | null;
}) {
  const IconComp = resolveCategoryIcon(cat);
  const { t } = useLang();
  const nearbyCount = Number(cat.nearby_count || 0);
  const totalCount = Number(cat.total_count ?? nearbyCount);
  const hasBgImage = Boolean(cat.bg_image);
  const [bgTone, setBgTone] = useState<'dark' | 'light'>('dark');
  const [bgImgError, setBgImgError] = useState(false);

  const detectImageTone = (img: HTMLImageElement) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 16, 16);
      const { data } = ctx.getImageData(0, 0, 16, 16);
      let luminanceSum = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        luminanceSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avgLuminance = luminanceSum / Math.max(1, pixels);
      setBgTone(avgLuminance > 155 ? 'light' : 'dark');
    } catch {
      setBgTone('dark');
    }
  };

  const showBgImage = hasBgImage && !bgImgError;
  const isDarkBg = showBgImage && bgTone === 'dark';
  const isLightBg = showBgImage && bgTone === 'light';

  return (
    <Link
      to={`/listing/${cat.id}${selectedLocation ? `?location=${encodeURIComponent(selectedLocation.value)}&loc_type=${selectedLocation.type}` : ''}`}
      className={cn(
        "relative overflow-hidden rounded-2xl border shadow-xs p-4 min-h-[124px] flex flex-col justify-between gap-3 active:scale-[0.97] transition-all group",
        showBgImage
          ? isDarkBg
            ? "border-slate-900/15 text-white"
            : "border-slate-300/80 text-slate-900"
          : "bg-gradient-to-br from-white via-slate-50 to-primary/[0.06] border-slate-200/80 hover:border-primary/40 text-slate-900"
      )}
    >
      {showBgImage && (
        <>
          <img
            src={cat.bg_image}
            alt=""
            onError={() => setBgImgError(true)}
            onLoad={(e) => detectImageTone(e.currentTarget)}
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 z-0"
          />
          <div
            className={cn(
              "absolute inset-0 z-[1] transition-colors",
              isDarkBg
                ? "bg-gradient-to-t from-slate-950/80 via-slate-900/40 to-slate-900/20"
                : "bg-gradient-to-t from-white/88 via-white/45 to-white/20"
            )}
          />
        </>
      )}

      {/* Right-Corner Overlay Watermark Icon (always above bg image) */}
      <IconComp
        className={cn(
          "absolute -right-2.5 -bottom-2.5 w-20 h-20 pointer-events-none z-10 group-hover:scale-110 transition-transform duration-300",
          isDarkBg
            ? "text-white/20 drop-shadow-sm"
            : isLightBg
              ? "text-slate-900/15"
              : "text-primary/[0.08]"
        )}
        strokeWidth={1.6}
      />

      <div className="relative z-20 flex items-start justify-between gap-2">
        <IconComp
          className={cn(
            "w-8 h-8 shrink-0 transition-transform group-hover:scale-110",
            isDarkBg ? "text-white drop-shadow" : "text-primary drop-shadow-xs"
          )}
          strokeWidth={1.9}
        />
        {selectedLocation ? (
          <span
            className={cn(
              "px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0",
              nearbyCount > 0
                ? (isDarkBg ? "bg-success text-white shadow-xs" : "bg-success/15 text-success")
                : (isDarkBg ? "bg-white/20 backdrop-blur-xs text-white" : "bg-slate-200/70 text-slate-500")
            )}
          >
            {nearbyCount} {t('nearby')}
          </span>
        ) : (
          <span
            className={cn(
              "px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0",
              isDarkBg
                ? "bg-white/20 backdrop-blur-xs text-white"
                : isLightBg
                  ? "bg-slate-900/10 backdrop-blur-xs text-slate-900"
                  : "bg-slate-200/70 text-slate-700"
            )}
          >
            {totalCount} {t('listed')}
          </span>
        )}
      </div>

      <div
        className={cn(
          "relative z-20 text-xs font-bold leading-snug line-clamp-2",
          isDarkBg ? "text-white drop-shadow-xs" : "text-slate-900"
        )}
      >
        {cat.name}
      </div>
    </Link>
  );
}

export default function HomeScreen() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [locationName, setLocationName] = useState('Detecting location...');
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<{ value: string; type: string } | null>(null);
  const dashboardAbortRef = useRef<AbortController | null>(null);
  const searchBoxRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => () => {
    dashboardAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (searchQuery.length < 2) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(searchQuery)}`, {
          signal: controller.signal
        });
        const json = await res.json();
        if (json.status === 'success') {
          setSuggestions(json.data || []);
          setShowSuggestions(true);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error("Suggestion fetch error:", err);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // Close the suggestion dropdown when clicking outside the search box
  useEffect(() => {
    if (!showSuggestions) return;
    const handleDocMouseDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleDocMouseDown);
    return () => document.removeEventListener('mousedown', handleDocMouseDown);
  }, [showSuggestions]);

  const mapCaregiverRow = (c: any, locLabel: string) => mapCaregiverForCard(c, locLabel, t);

  const fetchDashboardData = async (value: string, type: string, lng?: string) => {
    dashboardAbortRef.current?.abort();
    const controller = new AbortController();
    dashboardAbortRef.current = controller;

    // For GPS ('lat') filtering, never send lat without a truthy lng (and vice versa);
    // when either is missing, fetch unfiltered without claiming distance filtering.
    const hasLocation = type === 'lat'
      ? Boolean(value && lng)
      : Boolean(value && type && type !== 'all');
    const queryParams = !hasLocation
      ? ''
      : type === 'lat'
        ? `lat=${encodeURIComponent(value)}&lng=${encodeURIComponent(lng as string)}`
        : `${type}=${encodeURIComponent(value)}`;

    try {
      setLoading(true);
      const [catRes, careRes] = await Promise.all([
        fetch(`/api/beneficiary/categories-near-me${queryParams ? `?${queryParams}` : ''}`, { signal: controller.signal }),
        fetch(`/api/caregivers${queryParams ? `?${queryParams}` : ''}`, { signal: controller.signal })
      ]);
      const [catJson, careJson] = await Promise.all([catRes.json(), careRes.json()]);

      if (controller.signal.aborted) return;

      if (catJson.status === 'success') {
        setCategories(catJson.data || []);
      }

      if (careJson.status === 'success' && Array.isArray(careJson.data)) {
        const mapped = careJson.data.map((c: any) =>
          mapCaregiverRow(c, hasLocation ? t('Near selected area') : t('Odisha Network'))
        );
        setCaregivers(mapped);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error("Dashboard fetch error:", err);
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  const updateLocation = (loc: SelectedLocation) => {
    setIsLocationModalOpen(false);
    if (loc.type === 'all' || !loc.value) {
      setSelectedLocation(null);
      setLocationName('All Odisha');
      localStorage.setItem('user_location_value', '');
      localStorage.setItem('user_location_type', 'all');
      localStorage.setItem('user_location_name', 'All Odisha');
      localStorage.removeItem('user_location_lng');
      fetchDashboardData('', 'all');
      return;
    }

    setSelectedLocation({ value: loc.value, type: loc.type });
    setLocationName(loc.name);
    localStorage.setItem('user_location_value', loc.value);
    localStorage.setItem('user_location_type', loc.type);
    localStorage.setItem('user_location_name', loc.name);
    if (loc.lng) localStorage.setItem('user_location_lng', loc.lng);
    else localStorage.removeItem('user_location_lng');

    fetchDashboardData(loc.value, loc.type, loc.lng);
  };

  useEffect(() => {
    const userType = localStorage.getItem('user_type');
    const userId = localStorage.getItem(userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id');

    if (!userId || !userType) {
      navigate('/login');
      return;
    }

    const savedValue = localStorage.getItem('user_location_value') || '';
    const savedType = localStorage.getItem('user_location_type') || '';
    const savedName = localStorage.getItem('user_location_name') || '';
    const savedLng = localStorage.getItem('user_location_lng') || undefined;

    if (savedType === 'all' && savedName) {
      setSelectedLocation(null);
      setLocationName(savedName);
      fetchDashboardData('', 'all');
    } else if (savedValue && savedType && savedName) {
      setSelectedLocation({ value: savedValue, type: savedType });
      setLocationName(savedName);
      fetchDashboardData(savedValue, savedType, savedLng);
    }

    const profileEndpoint = userType === 'BENEFICIARY' ? `/api/beneficiaries/${userId}` : `/api/caregivers/${userId}`;
    fetch(profileEndpoint)
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success') {
          const data = json.data;
          // Business (md_caregivers) rows keep their name in business_name and their
          // location on data.locations[0] instead of top-level pincode/city fields.
          const name = data.business_name
            || data.profile?.business_name
            || data.first_name
            || data.profile?.first_name;
          if (name) setUserName(name);

          // Re-read the persisted location: the user may have picked one since mount,
          // in which case we must not clobber it with the profile's location.
          const latestValue = localStorage.getItem('user_location_value') || '';
          const latestType = localStorage.getItem('user_location_type') || '';

          if (!latestValue && latestType !== 'all') {
            // Locations live in data.locations (or embedded in availability rows
            // for older payloads), not on the top-level caregiver row.
            const locSource: any[] = Array.isArray(data.locations) && data.locations.length > 0
              ? data.locations
              : (Array.isArray(data.availability) ? data.availability : []);
            const profilePincode = data.pincode || data.profile?.pincode || locSource[0]?.pincode;
            const profileCity = data.city || data.profile?.city || locSource[0]?.city;

            if (profilePincode) {
              updateLocation({
                value: profilePincode,
                type: 'pincode',
                name: profileCity ? `${profileCity} (${profilePincode})` : String(profilePincode)
              });
            } else if (profileCity) {
              updateLocation({ value: profileCity, type: 'city', name: profileCity });
            } else if ('geolocation' in navigator) {
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  updateLocation({
                    value: `${pos.coords.latitude}`,
                    lng: `${pos.coords.longitude}`,
                    type: 'lat',
                    name: 'Your Current Location'
                  });
                },
                () => {
                  updateLocation({ value: '', type: 'all', name: 'All Odisha' });
                },
                { timeout: 8000, enableHighAccuracy: true }
              );
            } else {
              updateLocation({ value: '', type: 'all', name: 'All Odisha' });
            }
          }
        } else {
          const latestValue = localStorage.getItem('user_location_value') || '';
          const latestType = localStorage.getItem('user_location_type') || '';
          if (!latestValue && latestType !== 'all') {
            updateLocation({ value: '', type: 'all', name: 'All Odisha' });
          }
        }
      })
      .catch(() => {
        const latestValue = localStorage.getItem('user_location_value') || '';
        const latestType = localStorage.getItem('user_location_type') || '';
        if (!latestValue && latestType !== 'all') {
          updateLocation({ value: '', type: 'all', name: 'All Odisha' });
        }
      });
  }, [navigate]);

  // Auto re-sync when internet comes back after being offline
  useBackOnline(() => {
    const savedValue = localStorage.getItem('user_location_value') || '';
    const savedType = localStorage.getItem('user_location_type') || 'all';
    const savedLng = localStorage.getItem('user_location_lng') || undefined;
    fetchDashboardData(savedValue, savedType, savedLng);
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      const locParams = selectedLocation
        ? `&location=${encodeURIComponent(selectedLocation.value)}&loc_type=${selectedLocation.type}`
        : '';
      navigate(`/listing?q=${encodeURIComponent(searchQuery)}${locParams}`);
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (s: any) => {
    if (['pincode', 'city', 'district'].includes(s.type)) {
      updateLocation({ value: s.name, name: s.name, type: s.type });
      setSearchQuery('');
      navigate(`/listing?location=${encodeURIComponent(s.name)}&loc_type=${s.type}`);
    } else if (s.type === 'address') {
      setSearchQuery(s.name);
      navigate(`/listing?location=${encodeURIComponent(s.name)}&loc_type=address`);
    } else {
      setSearchQuery(s.name);
      const locParams = selectedLocation
        ? `&location=${encodeURIComponent(selectedLocation.value)}&loc_type=${selectedLocation.type}`
        : '';
      navigate(`/listing?q=${encodeURIComponent(s.name)}${locParams}`);
    }
    setShowSuggestions(false);
  };

  return (
    <div className="flex flex-col gap-5 p-4 bg-slate-50 min-h-screen pb-24">
      {/* Android-style Hero Card */}
      <section className="bg-primary text-white rounded-2xl p-5 shadow-md shadow-primary/15 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold tracking-tight">
              {t('Hello')}, {userName || t('Guest')}
            </h2>
            <p className="text-xs text-white/80 font-medium mt-0.5">
              {t('Find verified doctors, clinics, labs, and emergency care near you.')}
            </p>
          </div>
        </div>

        {/* Search Input */}
        <form ref={searchBoxRef} onSubmit={handleSearch} className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
            placeholder={t('Search doctors, clinics, specialities...')}
            className="w-full h-11 bg-white text-slate-800 rounded-xl pl-10 pr-4 text-xs font-semibold placeholder:text-slate-400 focus:outline-none shadow-xs"
          />

          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-12 bg-white border border-slate-200 rounded-xl shadow-xl z-40 max-h-72 overflow-y-auto">
              {(() => {
                const order = ['Categories & Specialities', 'Providers', 'Locations'];
                const groups = order
                  .map(label => ({
                    label,
                    items: suggestions.filter((s) => (s.group || 'Categories & Specialities') === label)
                  }))
                  .filter(g => g.items.length > 0);
                return groups.map((g) => (
                  <div key={g.label}>
                    <div className="px-3.5 pt-2 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-400 bg-slate-50 sticky top-0">
                      {t(g.label)}
                    </div>
                    {g.items.map((s, idx) => (
                      <button
                        key={`${s.type}-${s.name}-${idx}`}
                        type="button"
                        onClick={() => selectSuggestion(s)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-slate-800 truncate">{s.name}</span>
                          {s.type === 'provider' && s.category && (
                            <span className="block text-[10px] font-medium text-slate-400 truncate">{s.category}</span>
                          )}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-primary shrink-0 ml-2">{s.type === 'provider' ? s.category || s.type : s.type}</span>
                      </button>
                    ))}
                  </div>
                ));
              })()}
            </div>
          )}
        </form>

        {/* Interactive Location Switcher Chip */}
        <button
          type="button"
          onClick={() => setIsLocationModalOpen(true)}
          aria-label="Change location"
          className="inline-flex items-center gap-2 px-3.5 min-h-[44px] rounded-full bg-white/15 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors active:scale-95"
        >
          <MapPin className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-[210px]">{t(locationName)}</span>
          <ChevronDown className="w-4 h-4 opacity-80 shrink-0" />
        </button>
      </section>

      {/* Caregivers Categories Grid (displays all active categories from Admin Panel) */}
      <section className="space-y-3">
        <div className="px-0.5">
          <h3 className="font-heading text-sm font-bold text-slate-900">{t('Caregivers Categories')}</h3>
          <p className="text-[11px] text-slate-500">{t('Tap a category to explore available providers')}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {loading && categories.length === 0 ? (
            Array(6).fill(0).map((_, i) => (
              <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200/70 animate-pulse" />
            ))
          ) : (
            categories.map((cat) => (
              <CategoryCardItem key={cat.id} cat={cat} selectedLocation={selectedLocation} />
            ))
          )}
        </div>
      </section>

      {/* Top 5 Caregivers in Selected Area */}
      <section className="space-y-3">
        <div className="px-0.5">
          <h3 className="font-heading text-sm font-bold text-slate-900">
            {selectedLocation
              ? `${t('Top Caregivers in this area')} (${locationName.replace(/\s*\((\d{6})\)$/, '-$1')})`
              : t('Top Caregivers in Odisha')}
          </h3>
          <p className="text-[11px] text-slate-500">
            {caregivers.length} {caregivers.length === 1 ? t('caregiver') : t('caregivers')} {t('found')}
          </p>
        </div>

        <div className="space-y-3">
          {loading ? (
            Array(3).fill(0).map((_, i) => (
              <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200/70 animate-pulse" />
            ))
          ) : caregivers.length > 0 ? (
            <>
              {[...caregivers]
                .sort((a, b) => (Number(b.avg_rating || 0) - Number(a.avg_rating || 0)) || (Number(b.isVerified) - Number(a.isVerified)))
                .slice(0, 5)
                .map((cg) => (
                  <CaregiverCard key={cg.id} caregiver={cg} />
                ))}

              <Link
                to="/nearby"
                className="w-full h-12 bg-white border border-primary/25 text-primary rounded-2xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs hover:bg-primary/5 active:scale-[0.98] transition-all"
              >
                <MapPin className="w-4 h-4" />
                {t('See All Nearby Caregivers')}
                <ChevronRight className="w-4 h-4" />
              </Link>
            </>
          ) : (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-3">
              <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-500">
                {t('No caregivers found in')} {locationName}. {t('Try switching to All Odisha or another area.')}
              </p>
              <button
                type="button"
                onClick={() => updateLocation({ value: '', type: 'all', name: 'All Odisha' })}
                className="px-4 min-h-[44px] rounded-xl bg-primary text-white text-xs font-bold"
              >
                {t('Show All Odisha Caregivers')}
              </button>
            </div>
          )}
        </div>
      </section>

      <LocationPickerSheet
        open={isLocationModalOpen}
        currentLocationName={locationName}
        onClose={() => setIsLocationModalOpen(false)}
        onSelectLocation={updateLocation}
      />
    </div>
  );
}
