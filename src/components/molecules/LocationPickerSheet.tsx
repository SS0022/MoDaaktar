import { useEffect, useState } from 'react';
import { MapPin, Navigation, Search, X, Globe } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface SelectedLocation {
  value: string;
  type: 'lat' | 'pincode' | 'city' | 'district' | 'all' | string;
  name: string;
  lng?: string;
}

interface LocationPickerSheetProps {
  open: boolean;
  currentLocationName: string;
  onClose: () => void;
  onSelectLocation: (loc: SelectedLocation) => void;
}

export function LocationPickerSheet({
  open,
  currentLocationName,
  onClose,
  onSelectLocation,
}: LocationPickerSheetProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [geoError, setGeoError] = useState('');

  useEffect(() => {
    // Reset on both open and close so the GPS button can never stay stuck
    // on "Detecting..." from a previous session of the sheet.
    setDetecting(false);
    if (!open) {
      setQuery('');
      setSuggestions([]);
      setGeoError('');
    }
  }, [open]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal
        });
        const json = await res.json();
        if (json.status === 'success') {
          setSuggestions(
            (json.data || []).filter((item: any) => ['pincode', 'city', 'district'].includes(item.type))
          );
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setSuggestions([]);
        }
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const handleUseGPS = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('GPS location is not supported on this device.');
      return;
    }
    setDetecting(true);
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDetecting(false);
        onSelectLocation({
          value: `${pos.coords.latitude}`,
          lng: `${pos.coords.longitude}`,
          type: 'lat',
          name: 'Your Current Location',
        });
      },
      () => {
        setDetecting(false);
        setGeoError('Could not access GPS. Please enter your pincode or city below.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-[100]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Change Location"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed bottom-0 left-1/2 -translate-x-1/2 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 w-full max-w-md max-h-[85vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl z-[110] shadow-2xl border-t sm:border border-slate-200/70 p-5 pb-8 sm:pb-6 space-y-4"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-1 sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900">Change Location</h3>
                <p className="text-xs text-slate-500">Current: {currentLocationName}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close location picker"
                className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleUseGPS}
                disabled={detecting}
                className="h-11 px-3 rounded-xl bg-primary/10 text-primary text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-primary/15 active:scale-95 transition-all"
              >
                <Navigation className="w-3.5 h-3.5" />
                {detecting ? 'Detecting...' : 'Use Current GPS'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onSelectLocation({
                    value: '',
                    type: 'all',
                    name: 'All Odisha',
                  })
                }
                className="h-11 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 active:scale-95 transition-all"
              >
                <Globe className="w-3.5 h-3.5" />
                All Odisha
              </button>
            </div>

            {geoError && (
              <p className="text-xs font-semibold text-emergency bg-emergency/10 px-3 py-2 rounded-xl">
                {geoError}
              </p>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search pincode, city, or district"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type pincode, city, or district..."
                className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-primary"
              />
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {/^\d{6}$/.test(query.trim()) && (
                <button
                  type="button"
                  onClick={() =>
                    onSelectLocation({
                      value: query.trim(),
                      type: 'pincode',
                      name: `Pincode ${query.trim()}`,
                    })
                  }
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-primary/5 border border-primary/20 text-left hover:bg-primary/10 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-primary" />
                    <span className="text-xs font-bold text-slate-900">Use Pincode {query.trim()}</span>
                  </div>
                  <span className="text-[10px] font-bold text-primary uppercase">Select</span>
                </button>
              )}

              {suggestions.map((item, idx) => (
                <button
                  key={`${item.type}-${item.name}-${idx}`}
                  type="button"
                  onClick={() =>
                    onSelectLocation({
                      value: item.name,
                      type: item.type,
                      name: item.name,
                    })
                  }
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/60 text-left transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 truncate">{item.name}</span>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0 ml-2">
                    {item.type}
                  </span>
                </button>
              ))}

              {query.trim().length >= 2 && suggestions.length === 0 && !/^\d{6}$/.test(query.trim()) && (
                <p className="text-xs text-slate-400 text-center py-4">
                  No matching pincode, city, or district found.
                </p>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

