import { Search, MapPin, ChevronRight, ChevronDown } from 'lucide-react';
import { CaregiverCard, mapCaregiverForCard } from '@/src/components/molecules/CaregiverCard';
import { LocationPickerSheet, SelectedLocation } from '@/src/components/molecules/LocationPickerSheet';
import { Link, useNavigate } from 'react-router-dom';
import React, { useState, useEffect, useRef } from 'react';
import { cn, resolveTypeIcon, caregiverTypeIcon } from '@/src/lib/utils';
import { useLang } from '@/src/i18n';
import { TypewriterPlaceholder } from '@/src/components/atoms/TypewriterPlaceholder';
import { useBackOnline } from '@/src/hooks/useOnlineStatus';
import { liveDistanceParams } from '@/src/hooks/useLiveCoords';

function resolveCategoryPalette(cat: any) {
  const name = String(cat?.name || '').toLowerCase();
  if (name.includes('hospital') || name.includes('clinic')) {
    return {
      bg: 'bg-teal-50 border-teal-200/80 hover:border-teal-300',
      iconBox: 'bg-teal-600 text-white',
      pillText: 'text-teal-700',
      watermark: 'text-teal-600/[0.08]',
    };
  }
  if (name.includes('diag') || name.includes('lab')) {
    return {
      bg: 'bg-orange-50 border-orange-200/80 hover:border-orange-300',
      iconBox: 'bg-orange-600 text-white',
      pillText: 'text-orange-700',
      watermark: 'text-orange-600/[0.08]',
    };
  }
  if (name.includes('drug') || name.includes('pharmacy') || name.includes('med')) {
    return {
      bg: 'bg-lime-50 border-lime-200/90 hover:border-lime-300',
      iconBox: 'bg-success text-white',
      pillText: 'text-[#5a8622]',
      watermark: 'text-success/[0.10]',
    };
  }
  if (name.includes('ambulance')) {
    return {
      bg: 'bg-rose-50 border-rose-200/80 hover:border-rose-300',
      iconBox: 'bg-emergency text-white',
      pillText: 'text-rose-600',
      watermark: 'text-emergency/[0.08]',
    };
  }
  if (name.includes('mortuary')) {
    return {
      bg: 'bg-slate-100 border-slate-300/70 hover:border-slate-400',
      iconBox: 'bg-slate-700 text-white',
      pillText: 'text-slate-700',
      watermark: 'text-slate-700/[0.08]',
    };
  }
  if (name.includes('individual') || name.includes('doctor') || name.includes('nurse') || name.includes('physio')) {
    return {
      bg: 'bg-sky-50 border-sky-200/80 hover:border-sky-300',
      iconBox: 'bg-primary text-white',
      pillText: 'text-primary',
      watermark: 'text-primary/[0.08]',
    };
  }
  const fallbacks = [
    { bg: 'bg-sky-50 border-sky-200/80 hover:border-sky-300', iconBox: 'bg-primary text-white', pillText: 'text-primary', watermark: 'text-primary/[0.08]' },
    { bg: 'bg-amber-50 border-amber-200/80 hover:border-amber-300', iconBox: 'bg-amber-600 text-white', pillText: 'text-amber-700', watermark: 'text-amber-600/[0.08]' },
    { bg: 'bg-indigo-50 border-indigo-200/80 hover:border-indigo-300', iconBox: 'bg-indigo-600 text-white', pillText: 'text-indigo-700', watermark: 'text-indigo-600/[0.08]' },
    { bg: 'bg-emerald-50 border-emerald-200/80 hover:border-emerald-300', iconBox: 'bg-emerald-600 text-white', pillText: 'text-emerald-700', watermark: 'text-emerald-600/[0.08]' },
  ];
  return fallbacks[Math.abs(Number(cat?.id || 0)) % fallbacks.length];
}

function CategoryCardItem({
  cat,
  selectedLocation,
}: {
  key?: string | number;
  cat: any;
  selectedLocation: { value: string; type: string } | null;
}) {
  const IconComp = resolveTypeIcon(cat) || caregiverTypeIcon(cat?.name);
  const palette = resolveCategoryPalette(cat);
  const { t } = useLang();
  const nearbyCount = Number(cat.nearby_count || 0);
  const totalCount = Number(cat.total_count ?? nearbyCount);
  const hasBgImage = Boolean(cat.bg_image);
  const [bgTone, setBgTone] = useState<'dark' | 'light'>('dark');
  const [bgImgError, setBgImgError] = useState(false);
  const [iconImgError, setIconImgError] = useState(false);
  const showIconImage = Boolean(cat?.icon_image) && !iconImgError;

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
          : cn(palette.bg, "text-slate-900")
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
              : palette.watermark
        )}
        strokeWidth={1.6}
      />

      <div className="relative z-20 flex items-start justify-between gap-2">
        {showIconImage ? (
          <div className={cn(
            "w-11 h-11 rounded-xl flex items-center justify-center shadow-xs shrink-0 overflow-hidden p-0.5 transition-transform group-hover:scale-105",
            showBgImage ? "bg-white/90 backdrop-blur-xs" : "bg-white border border-slate-200/70"
          )}>
            <img
              src={cat.icon_image}
              alt=""
              onError={() => setIconImgError(true)}
              className="w-full h-full object-contain"
            />
          </div>
        ) : showBgImage ? (
          <IconComp
            className={cn(
              "w-9 h-9 shrink-0 transition-transform group-hover:scale-110",
              isDarkBg ? "text-white drop-shadow" : "text-primary drop-shadow-xs"
            )}
            strokeWidth={1.9}
          />
        ) : (
          <div className={cn("w-11 h-11 rounded-xl flex items-center justify-center shadow-xs shrink-0 transition-transform group-hover:scale-105", palette.iconBox)}>
            <IconComp className="w-6 h-6" strokeWidth={2} />
          </div>
        )}
        {selectedLocation ? (
          <span
            className={cn(
              "px-2.5 py-0.5 rounded-full text-2xs font-bold shrink-0",
              nearbyCount > 0
                ? (isDarkBg ? "bg-success text-white shadow-xs" : "bg-white/90 text-success shadow-2xs")
                : (isDarkBg ? "bg-white/20 backdrop-blur-xs text-white" : cn("bg-white/90 shadow-2xs", palette.pillText))
            )}
          >
            {nearbyCount} {t('nearby')}
          </span>
        ) : (
          <span
            className={cn(
              "px-2.5 py-0.5 rounded-full text-2xs font-bold shrink-0",
              isDarkBg
                ? "bg-white/20 backdrop-blur-xs text-white"
                : isLightBg
                  ? "bg-slate-900/10 backdrop-blur-xs text-slate-900"
                  : cn("bg-white/90 shadow-2xs", palette.pillText)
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
  const [searchFocused, setSearchFocused] = useState(false);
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
        fetch(`/api/caregivers${queryParams ? `?${queryParams}${liveDistanceParams()}` : liveDistanceParams().replace(/^&/, '?')}`, { signal: controller.signal })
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
        // Individual caregivers first, then the rest (stable — keeps the
        // API's ordering within each group).
        setCaregivers([...mapped].sort(
          (a, b) => Number(b.is_individual === true) - Number(a.is_individual === true)
        ));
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

  // Top caregivers section: only 4-star-and-above providers, max 10.
  const topCaregivers = [...caregivers]
    .filter(cg => Number(cg.avg_rating || 0) >= 4)
    .sort((a, b) =>
      // Individual caregivers first, then by rating, then verified
      (Number(b.is_individual === true) - Number(a.is_individual === true)) ||
      (Number(b.avg_rating || 0) - Number(a.avg_rating || 0)) ||
      (Number(b.isVerified) - Number(a.isVerified))
    )
    .slice(0, 10);

  return (
    <div className="flex flex-col gap-5 p-4 md:p-6 lg:p-8 bg-slate-50 pb-2 lg:gap-6">
      {/* Website Hero on Desktop / Android-style Hero Card on Mobile */}
      <section className="bg-gradient-to-br from-primary via-primary to-[#0f62b5] text-white rounded-2xl lg:rounded-3xl p-5 md:p-6 lg:p-8 shadow-md shadow-primary/15 lg:flex lg:items-center lg:justify-between lg:gap-8 space-y-4 lg:space-y-0">
        <div className="lg:flex-1 lg:max-w-2xl space-y-4">
          <div>
            <h2 className="font-heading text-xl lg:text-2xl font-bold tracking-tight flex items-center gap-2">
              <span className="inline-block origin-[70%_70%] animate-wave" aria-hidden="true">👋</span>
              <span>Hi! {userName || t('Guest')}</span>
            </h2>
            <p className="text-xs lg:text-sm text-white/80 font-medium mt-1">
              {t('Find verified doctors, clinics, labs, and emergency care near you.')}
            </p>
          </div>

          {/* Search Input */}
          <form ref={searchBoxRef} onSubmit={handleSearch} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            {!searchFocused && !searchQuery && (
              <TypewriterPlaceholder active />
            )}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                setSearchFocused(true);
                if (suggestions.length > 0) setShowSuggestions(true);
              }}
              onBlur={() => setSearchFocused(false)}
              placeholder=""
              aria-label={t('Search doctors, clinics, specialities...')}
              className="w-full h-11 lg:h-12 bg-white text-slate-800 rounded-xl pl-10 pr-4 text-xs sm:text-sm font-semibold placeholder:text-slate-400 focus:outline-none shadow-xs"
            />

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-12 lg:top-13 bg-white border border-slate-200 rounded-xl shadow-xl z-40 max-h-72 overflow-y-auto">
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
                      <div className="px-3.5 pt-2 pb-1 text-3xs font-black uppercase tracking-widest text-slate-400 bg-slate-50 sticky top-0">
                        {t(g.label)}
                      </div>
                      {g.items.map((s, idx) => (
                        <button
                          key={`${s.type}-${s.name}-${idx}`}
                          type="button"
                          onClick={() => selectSuggestion(s)}
                          className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                        >
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-slate-800 truncate">{s.name}</span>
                            {s.type === 'provider' && s.category && (
                              <span className="block text-2xs font-medium text-slate-400 truncate">{s.category}</span>
                            )}
                          </span>
                          <span className="text-2xs font-bold uppercase text-primary shrink-0 ml-2">{s.type === 'provider' ? s.category || s.type : s.type}</span>
                        </button>
                      ))}
                    </div>
                  ));
                })()}
              </div>
            )}
          </form>
        </div>

        {/* Location Selector + Desktop Card */}
        <div className="lg:w-80 lg:shrink-0 lg:bg-white/10 lg:border lg:border-white/15 lg:rounded-2xl lg:p-4 space-y-3">
          <div className="hidden lg:block">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">{t('Selected Area')}</p>
            <p className="text-xs text-white/90 mt-0.5">{t('Switch city or pincode to see nearby providers')}</p>
          </div>
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            aria-label="Change location"
            className="inline-flex lg:w-full items-center justify-between gap-2 px-3.5 min-h-[44px] rounded-full lg:rounded-xl bg-white/15 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors active:scale-95"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[210px]">{t(locationName)}</span>
            </span>
            <ChevronDown className="w-4 h-4 opacity-80 shrink-0" />
          </button>
        </div>
      </section>

      {/* Caregivers Categories Grid (displays all active categories from Admin Panel) */}
      <section className="space-y-3">
        <div className="px-0.5">
          <h3 className="font-heading text-sm font-bold text-slate-900">{t('Caregiver Type')}</h3>
          <p className="text-2xs text-slate-500">{t('Tap a category to explore available providers')}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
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
          <p className="text-2xs text-slate-500">
            {topCaregivers.length} {topCaregivers.length === 1 ? t('caregiver') : t('caregivers')} {t('found')}
          </p>
        </div>

        <div className="space-y-3">
          {loading ? (
            Array(3).fill(0).map((_, i) => (
              <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200/70 animate-pulse" />
            ))
          ) : topCaregivers.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
                {topCaregivers.map((cg) => (
                  <CaregiverCard key={cg.id} caregiver={cg} />
                ))}
                <Link
                  to="/nearby"
                  className="w-full min-h-[52px] sm:min-h-[160px] bg-white border-2 border-dashed border-primary/25 text-primary rounded-2xl p-4 text-xs font-bold flex sm:flex-col items-center justify-center gap-2 shadow-xs hover:bg-primary/5 hover:border-primary/40 active:scale-[0.98] transition-all"
                >
                  <span className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4 sm:w-5 sm:h-5" />
                  </span>
                  <span className="inline-flex items-center gap-1 text-center">
                    {t('See All Nearby Caregivers')}
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </Link>
              </div>
            </>
          ) : caregivers.length > 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-6 text-center">
              <p className="text-xs font-semibold text-slate-500">
                {t('No 4+ star rated caregivers in')} {locationName} {t('yet')}.
              </p>
            </div>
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
