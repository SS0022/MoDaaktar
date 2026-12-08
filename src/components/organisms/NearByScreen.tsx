import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ChevronDown, Search } from 'lucide-react';
import { CaregiverCard, mapCaregiverForCard } from '@/src/components/molecules/CaregiverCard';
import { LocationPickerSheet, SelectedLocation } from '@/src/components/molecules/LocationPickerSheet';
import { useLang } from '@/src/i18n';
import { useBackOnline } from '@/src/hooks/useOnlineStatus';
import { liveDistanceParams } from '@/src/hooks/useLiveCoords';

export default function NearByScreen() {
  const { t } = useLang();
  const [loading, setLoading] = useState(true);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [locationName, setLocationName] = useState('Detecting location...');
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const fetchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    fetchAbortRef.current?.abort();
  }, []);

  const fetchNearby = async (value: string, type: string, lng?: string) => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    // For GPS ('lat') filtering, never send lat without a truthy lng;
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

      const careRes = await fetch(`/api/caregivers${queryParams ? `?${queryParams}${liveDistanceParams()}` : liveDistanceParams().replace(/^&/, '?')}`, {
        signal: controller.signal
      });
      const careJson = await careRes.json();

      if (controller.signal.aborted) return;

      if (careJson.status === 'success' && Array.isArray(careJson.data)) {
        const mapped = careJson.data.map((c: any) =>
          mapCaregiverForCard(c, hasLocation ? t('Near selected area') : t('Odisha Network'), t)
        );
        // Individual caregivers first, then the rest (stable — keeps the
        // API's ordering within each group).
        setCaregivers([...mapped].sort(
          (a, b) => Number(b.is_individual === true) - Number(a.is_individual === true)
        ));
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error("Nearby fetch error:", err);
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  const handleSelectLocation = (loc: SelectedLocation) => {
    setIsLocationModalOpen(false);
    if (loc.type === 'all' || !loc.value) {
      setLocationName('All Odisha');
      localStorage.setItem('user_location_value', '');
      localStorage.setItem('user_location_type', 'all');
      localStorage.setItem('user_location_name', 'All Odisha');
      localStorage.removeItem('user_location_lng');
      fetchNearby('', 'all');
      return;
    }

    setLocationName(loc.name);
    localStorage.setItem('user_location_value', loc.value);
    localStorage.setItem('user_location_type', loc.type);
    localStorage.setItem('user_location_name', loc.name);
    if (loc.lng) localStorage.setItem('user_location_lng', loc.lng);
    else localStorage.removeItem('user_location_lng');
    fetchNearby(loc.value, loc.type, loc.lng);
  };

  useEffect(() => {
    const savedValue = localStorage.getItem('user_location_value') || '';
    const savedType = localStorage.getItem('user_location_type') || '';
    const savedName = localStorage.getItem('user_location_name') || '';
    const savedLng = localStorage.getItem('user_location_lng') || undefined;

    if (savedType === 'all' && savedName) {
      setLocationName(savedName);
      fetchNearby('', 'all');
    } else if (savedValue && savedType && savedName) {
      setLocationName(savedName);
      fetchNearby(savedValue, savedType, savedLng);
    } else if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocationName('Your Current Location');
          fetchNearby(`${pos.coords.latitude}`, 'lat', `${pos.coords.longitude}`);
        },
        () => {
          setLocationName('All Odisha');
          fetchNearby('', 'all');
        },
        { timeout: 8000, enableHighAccuracy: true }
      );
    } else {
      setLocationName('All Odisha');
      fetchNearby('', 'all');
    }
  }, []);

  // Auto re-sync when internet comes back after being offline
  // (uses the saved location; never re-prompts for GPS permission)
  useBackOnline(() => {
    const savedValue = localStorage.getItem('user_location_value') || '';
    const savedType = localStorage.getItem('user_location_type') || '';
    const savedLng = localStorage.getItem('user_location_lng') || undefined;
    if (savedType === 'all') {
      fetchNearby('', 'all');
    } else if (savedValue && savedType) {
      fetchNearby(savedValue, savedType, savedLng);
    } else {
      fetchNearby('', 'all');
    }
  });

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6 lg:p-8 bg-slate-50 pb-2 lg:gap-5">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-lg font-bold text-slate-900">{t('Providers Near You')}</h2>
          <p className="text-xs text-slate-500">
            {loading ? t('Searching...') : `${caregivers.length} ${caregivers.length === 1 ? t('provider') : t('providers')} ${t('available')}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsLocationModalOpen(true)}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-bold shrink-0 hover:bg-primary/15 active:scale-95 transition-all"
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate max-w-[130px]">{t(locationName)}</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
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
        ) : caregivers.length > 0 ? (
          caregivers.map((caregiver) => (
            <CaregiverCard key={caregiver.id} caregiver={caregiver} />
          ))
        ) : (
          <div className="sm:col-span-2 lg:col-span-3 bg-white rounded-2xl p-10 border border-dashed border-slate-200 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center">
              <MapPin className="w-6 h-6 text-slate-400" />
            </div>
            <p className="text-xs font-semibold text-slate-500 max-w-[240px] leading-relaxed">
              {t('No providers found for')} {locationName}. {t('Try changing your location or browsing all of Odisha.')}
            </p>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => handleSelectLocation({ value: '', type: 'all', name: 'All Odisha' })}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-bold"
              >
                {t('Show All Odisha')}
              </button>
              <Link
                to="/listing"
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5" /> {t('Search')}
              </Link>
            </div>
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
