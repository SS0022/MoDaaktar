import { ArrowLeft, Search, MapPin, ChevronDown } from 'lucide-react';
import { CaregiverCard, mapCaregiverForCard } from '@/src/components/molecules/CaregiverCard';
import { LocationPickerSheet, SelectedLocation } from '@/src/components/molecules/LocationPickerSheet';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import Pagination, { ITEMS_PER_PAGE } from '@/src/components/molecules/Pagination';
import { cn } from '@/src/lib/utils';
import { useLang } from '@/src/i18n';
import { useBackOnline } from '@/src/hooks/useOnlineStatus';

// Example searches for the animated placeholder — teaches users the search syntax
const PLACEHOLDER_EXAMPLES = [
  'hospital near me',
  'hospital open 24/7',
  'doctor near me',
  'diagnostic center near me',
  'ambulance near me',
  'cardiologist near me',
];

// Rotating typewriter placeholder shown when the search field is empty
function TypewriterPlaceholder({ active }: { active: boolean }) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!active) return;
    let i = 0, pos = 0, deleting = false, timer: number;
    const tick = () => {
      const term = PLACEHOLDER_EXAMPLES[i % PLACEHOLDER_EXAMPLES.length];
      if (!deleting) {
        pos++;
        setText(term.slice(0, pos));
        if (pos >= term.length) { deleting = true; timer = window.setTimeout(tick, 1700); return; }
        timer = window.setTimeout(tick, 70);
      } else {
        pos--;
        setText(term.slice(0, pos));
        if (pos <= 0) { deleting = false; i++; timer = window.setTimeout(tick, 350); return; }
        timer = window.setTimeout(tick, 26);
      }
    };
    timer = window.setTimeout(tick, 600);
    return () => clearTimeout(timer);
  }, [active]);
  if (!active) return null;
  return (
    <span className="absolute left-10 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 pointer-events-none truncate pr-4 max-w-[calc(100%-3rem)]">
      {text}<span className="text-primary animate-pulse">|</span>
    </span>
  );
}

export default function ListingScreen() {
  const { t } = useLang();
  const { categoryId } = useParams();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const [loading, setLoading] = useState(true);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [caregiverTypes, setCaregiverTypes] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('relevant');
  const [searchFocused, setSearchFocused] = useState(false);
  const [locationName, setLocationName] = useState(localStorage.getItem('user_location_name') || 'All Odisha');
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const sortByRef = useRef(sortBy);
  sortByRef.current = sortBy;
  const nearMeGeoTriedRef = useRef(false);

  useEffect(() => () => {
    fetchAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    fetch('/api/caregiver-types')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success') setCaregiverTypes(json.data || []);
      })
      .catch(() => { });
  }, []);

  const fetchListings = (
    overrideLoc?: { value: string; type: string; name: string; lng?: string }
  ) => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    const params = new URLSearchParams(routerLocation.search);
    const q = params.get('q') || '';
    const searchType = params.get('type') || '';
    let locValue = overrideLoc
      ? overrideLoc.value
      : (params.get('location') ?? localStorage.getItem('user_location_value') ?? '');
    let locType = overrideLoc
      ? overrideLoc.type
      : (params.get('loc_type') ?? localStorage.getItem('user_location_type') ?? '');
    let locLng = overrideLoc?.lng ?? localStorage.getItem('user_location_lng') ?? '';

    // "near me" in the query always means the user's CURRENT location —
    // override any selected area with the saved GPS coordinates.
    const wantsNearMe = /\bnear\s*me\b|\bnear\s*by\s*me\b|\baround\s*me\b|\bnearby\b/i.test(q);
    if (wantsNearMe) {
      const savedType = localStorage.getItem('user_location_type');
      const savedVal = localStorage.getItem('user_location_value');
      const savedLng = localStorage.getItem('user_location_lng');
      if (savedType === 'lat' && savedVal && savedLng) {
        locValue = savedVal; locType = 'lat'; locLng = savedLng;
        setLocationName('Your Current Location');
      } else if (!nearMeGeoTriedRef.current && 'geolocation' in navigator) {
        // No coordinates yet — ask the browser once, save, then re-run
        nearMeGeoTriedRef.current = true;
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            localStorage.setItem('user_location_value', String(pos.coords.latitude));
            localStorage.setItem('user_location_type', 'lat');
            localStorage.setItem('user_location_lng', String(pos.coords.longitude));
            localStorage.setItem('user_location_name', 'Your Current Location');
            fetchListings();
          },
          () => { /* denied/unavailable — fall through unfiltered */ },
          { timeout: 8000, enableHighAccuracy: true }
        );
      }
    }

    if (overrideLoc) {
      setLocationName(overrideLoc.name);
    } else if (params.get('location')) {
      setLocationName(params.get('location') || 'Selected Location');
    } else {
      setLocationName(localStorage.getItem('user_location_name') || 'All Odisha');
    }

    setSearchQuery(q);
    setLoading(true);

    let url = `/api/search/unified?q=${encodeURIComponent(q)}`;
    const activeCategory = searchType || categoryId || '';
    if (activeCategory) url += `&category_id=${encodeURIComponent(activeCategory)}`;
    url += `&sort=${encodeURIComponent(sortByRef.current)}`;

    // For GPS ('lat') filtering, only send both lat and lng together; never send one
    // without the other. When either is missing, fetch unfiltered.
    if (locType === 'lat') {
      if (locValue && locLng) {
        url += `&lat=${encodeURIComponent(locValue)}&lng=${encodeURIComponent(locLng)}`;
      }
    } else if (locValue && locType && locType !== 'all') {
      url += `&${locType}=${encodeURIComponent(locValue)}`;
    }

    const isLocationFiltered = locType === 'lat'
      ? Boolean(locValue && locLng)
      : Boolean(locValue && locType && locType !== 'all');

    const isAtUserLocation = (c: any) => {
      if (!isLocationFiltered) return false;
      if (locType === 'pincode') {
        return locValue === String(c.location_pincode ?? '');
      }
      if (locType === 'city') {
        return locValue.toLowerCase() === String(c.location_city ?? '').toLowerCase();
      }
      if (locType === 'district') {
        return locValue.toLowerCase() === String(c.location_district ?? '').toLowerCase();
      }
      return false;
    };

    fetch(url, { signal: controller.signal })
      .then(res => res.json())
      .then(json => {
        if (controller.signal.aborted) return;
        if (json.status === 'success' && Array.isArray(json.data)) {
          const mapped = json.data.map((c: any) =>
            mapCaregiverForCard(
              c,
              isAtUserLocation(c) ? t('At your location') : t('Odisha Network'),
              t
            )
          );
          setCaregivers(mapped);
        } else {
          setCaregivers([]);
        }
      })
      .catch(err => {
        if (err?.name !== 'AbortError') console.error(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  };

  useEffect(() => {
    fetchListings();
    setCurrentPage(1);
  }, [categoryId, routerLocation.search, sortBy]);

  // Auto re-sync when internet comes back after being offline
  useBackOnline(() => fetchListings());

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams(routerLocation.search);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    else params.delete('q');
    navigate(`${routerLocation.pathname}${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleSelectLocation = (loc: SelectedLocation) => {
    setIsLocationModalOpen(false);
    const params = new URLSearchParams(routerLocation.search);
    let override: { value: string; type: string; name: string; lng?: string };

    if (loc.type === 'all' || !loc.value) {
      localStorage.setItem('user_location_value', '');
      localStorage.setItem('user_location_type', 'all');
      localStorage.setItem('user_location_name', 'All Odisha');
      localStorage.removeItem('user_location_lng');
      params.delete('location');
      params.delete('loc_type');
      override = { value: '', type: 'all', name: 'All Odisha' };
    } else {
      localStorage.setItem('user_location_value', loc.value);
      localStorage.setItem('user_location_type', loc.type);
      localStorage.setItem('user_location_name', loc.name);
      if (loc.lng) localStorage.setItem('user_location_lng', loc.lng);
      else localStorage.removeItem('user_location_lng');

      if (loc.type !== 'lat') {
        params.set('location', loc.value);
        params.set('loc_type', loc.type);
      } else {
        params.delete('location');
        params.delete('loc_type');
      }
      override = { value: loc.value, type: loc.type, name: loc.name, lng: loc.lng };
    }

    // Always reset to page 1 when the location filter changes.
    setCurrentPage(1);

    // The URL effect is the single fetch trigger; only fetch directly when the
    // navigation would be a no-op (URL unchanged), e.g. GPS or default location.
    const nextUrl = `${routerLocation.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    if (nextUrl === `${routerLocation.pathname}${routerLocation.search}`) {
      fetchListings(override);
    } else {
      navigate(nextUrl);
    }
  };

  const activeCategoryName =
    caregiverTypes.find((t2) => String(t2.id) === String(categoryId))?.name || t('All Providers');

  const paginatedCaregivers = caregivers.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  // Group results by caregiver category, preserving relevance order
  const groupedResults = (() => {
    const groups: { typeName: string; items: any[] }[] = [];
    for (const cg of paginatedCaregivers) {
      const typeName = cg.type || t('Provider');
      const last = groups[groups.length - 1];
      if (last && last.typeName === typeName) last.items.push(cg);
      else groups.push({ typeName, items: [cg] });
    }
    return groups;
  })();

  return (
    <div className="flex flex-col py-4 px-4 bg-slate-50 min-h-screen pb-24 space-y-4">
      {/* Sticky search + category filters (pins below the app header) */}
      <div className="sticky top-[60px] z-40 -mx-4 px-4 pt-1 pb-2 bg-slate-50/95 backdrop-blur-sm">
        {/* Search Bar */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="w-11 h-11 bg-white border border-slate-200/70 rounded-xl shadow-xs flex items-center justify-center active:scale-95 transition-all shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-slate-700" />
          </button>

          <form onSubmit={handleSearch} className="flex-1 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            {!searchFocused && !searchQuery && (
              <TypewriterPlaceholder active />
            )}
            <input
              type="text"
              placeholder=""
              className="w-full h-11 bg-white border border-slate-200/70 rounded-xl pl-10 pr-4 shadow-xs focus:outline-none focus:border-primary transition-all text-xs font-semibold text-slate-800"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </form>
        </div>

        {/* Category Filter Chips */}
        {caregiverTypes.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar mt-4">
            <button
              type="button"
              onClick={() => navigate(`/listing${routerLocation.search}`)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors shrink-0",
                !categoryId
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-slate-600 border-slate-200 hover:border-primary/40"
              )}
            >
              {t('All')}
            </button>
            {caregiverTypes.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => navigate(`/listing/${ct.id}${routerLocation.search}`)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors shrink-0",
                  String(categoryId) === String(ct.id)
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-slate-600 border-slate-200 hover:border-primary/40"
                )}
              >
                {ct.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results Header + Location Switcher + Sort */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-bold text-slate-900 truncate">{activeCategoryName}</h2>
          <p className="text-xs text-slate-500">
            {loading ? t('Loading...') : `${caregivers.length} ${caregivers.length === 1 ? t('result') : t('results')}`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label className="relative inline-flex items-center">
            <span className="sr-only">{t('Sort results')}</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="appearance-none h-9 pl-2.5 pr-7 rounded-xl bg-white border border-slate-200/80 text-slate-700 text-[11px] font-bold focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="relevant">{t('Relevant')}</option>
              <option value="nearest">{t('Nearest first')}</option>
              <option value="rating_asc">{t('Rating low-high')}</option>
              <option value="rating_desc">{t('Rating high-low')}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
          </label>

          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200/80 text-primary text-xs font-bold hover:bg-slate-50 active:scale-95 transition-all"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-[110px]">{t(locationName)}</span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* Hint when results are based on the user's current location */}
      {localStorage.getItem('user_location_type') === 'lat' && (
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 -mt-2">
          <MapPin className="w-3 h-3 text-primary shrink-0" />
          {t('Looking for any other location? Choose location above.')}
        </p>
      )}

      {/* Caregiver Cards */}
      <div className="space-y-3">
        {loading ? (
          Array(4).fill(0).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl p-4 border border-slate-200/70 flex gap-3.5 animate-pulse">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 shrink-0" />
              <div className="flex-1 py-1 space-y-2">
                <div className="h-4 bg-slate-100 rounded w-2/3" />
                <div className="h-3 bg-slate-100 rounded w-1/2" />
              </div>
            </div>
          ))
        ) : paginatedCaregivers.length > 0 ? (
          <>
            {groupedResults.map((group, gi) => (
              <div key={`${group.typeName}-${gi}`} className="space-y-3">
                {groupedResults.length > 1 && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{group.typeName}</span>
                    <span className="h-px flex-1 bg-slate-200" />
                    <span className="text-[10px] font-bold text-slate-400">{group.items.length}</span>
                  </div>
                )}
                {group.items.map((cg) => (
                  <CaregiverCard key={cg.id} caregiver={cg} />
                ))}
              </div>
            ))}
            {caregivers.length > ITEMS_PER_PAGE && (
              <Pagination
                currentPage={currentPage}
                totalItems={caregivers.length}
                onPageChange={setCurrentPage}
              />
            )}
          </>
        ) : (
          <div className="bg-white rounded-2xl p-10 border border-dashed border-slate-200 text-center space-y-3">
            <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-500">
              {t('No providers matched your filters in')} {locationName}.
            </p>
            <button
              type="button"
              onClick={() => handleSelectLocation({ value: '', type: 'all', name: 'All Odisha' })}
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold"
            >
              {t('Show All Odisha')}
            </button>
          </div>
        )}
      </div>

      <LocationPickerSheet
        open={isLocationModalOpen}
        currentLocationName={locationName}
        onClose={() => setIsLocationModalOpen(false)}
        onSelectLocation={handleSelectLocation}
      />
    </div>
  );
}
