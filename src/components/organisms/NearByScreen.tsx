import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { MapPin, ChevronRight, Search, LayoutGrid, UserCircle, Activity, X } from 'lucide-react';
import { CaregiverCard } from '@/src/components/molecules/CaregiverCard';
import { cn } from '@/src/lib/utils';
import { motion, AnimatePresence } from 'motion/react';

export default function NearByScreen() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [locationName, setLocationName] = useState('Detecting...');
  const [selectedLocation, setSelectedLocation] = useState<{ value: string, type: string } | null>(null);

  useEffect(() => {
    const savedValue = localStorage.getItem('user_location_value');
    const savedType = localStorage.getItem('user_location_type');
    const savedName = localStorage.getItem('user_location_name');
    const savedLng = localStorage.getItem('user_location_lng') || undefined;

    if (savedValue && savedType && savedName) {
      setSelectedLocation({ value: savedValue, type: savedType });
      setLocationName(savedName);
      fetchNearby(savedValue, savedType, savedLng);
    } else {
      // Try geolocation
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const { latitude, longitude } = pos.coords;
            fetchNearby(`${latitude}`, 'lat', `${longitude}`);
            setLocationName('Current Location');
          },
          () => {
            // Fallback to general list if no location
            fetchNearby('', '', '');
            setLocationName('All Odisha');
          }
        );
      } else {
        fetchNearby('', '', '');
        setLocationName('All Odisha');
      }
    }
  }, []);

  const fetchNearby = async (value: string, type: string, lng?: string) => {
    try {
      setLoading(true);
      const queryParams = type === 'lat' ? `lat=${encodeURIComponent(value)}&lng=${encodeURIComponent(lng || '')}` : value ? `${type}=${encodeURIComponent(value)}` : '';
      const careRes = await fetch(`/api/caregivers?${queryParams}`);
      const careJson = await careRes.json();
      
      if (careJson.status === 'success') {
        const mapped = careJson.data.map((c: any) => ({
          id: c.id.toString(),
          name: c.display_name || 'Healthcare Professional',
          phone: c.mobile,
          whatsapp: c.mobile,
          type: c.type_name || 'Provider',
          category: c.caregiver_type_id?.toString(),
          address: c.address || 'Local Office',
          distance: c.distance_km ? `${c.distance_km.toFixed(1)} km away` : 'Regional Network',
          availability: 'Verified • Professional',
          isVerified: !!c.is_verified,
          isOnline: c.last_seen && new Date(c.last_seen).getTime() > Date.now() - 5 * 60000,
          display_image: c.display_image,
          specialties: []
        }));
        setCaregivers(mapped);
      }
    } catch (err) {
      console.error("Nearby fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 py-6 px-4 min-h-screen bg-slate-50/30">
      <div className="flex flex-col gap-1">
        <h2 className="text-3xl font-black text-slate-900 tracking-tighter italic">Near By</h2>
        <div className="flex items-center gap-2 text-primary">
          <MapPin className="w-3.5 h-3.5" />
          <span className="text-[10px] font-black uppercase tracking-widest">{locationName}</span>
        </div>
      </div>

      <div className="flex flex-col gap-4 pb-24">
        {loading ? (
          Array(4).fill(0).map((_, i) => (
            <div key={i} className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 flex gap-4 animate-pulse">
              <div className="w-20 h-20 rounded-2xl bg-slate-100" />
              <div className="flex-1 py-1">
                <div className="h-4 bg-slate-100 rounded-md w-3/4 mb-2" />
                <div className="h-3 bg-slate-100 rounded-md w-1/2" />
              </div>
            </div>
          ))
        ) : caregivers.length > 0 ? (
          caregivers.map((caregiver) => (
            <CaregiverCard key={caregiver.id} caregiver={caregiver} />
          ))
        ) : (
          <div className="bg-white rounded-[32px] p-12 border border-dashed border-slate-200 text-center flex flex-col items-center gap-4">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center">
              <MapPin className="w-8 h-8 text-slate-200" />
            </div>
            <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest leading-relaxed max-w-[200px]">
              No verified providers detected in your immediate vicinity.
            </p>
            <Link to="/listing" className="text-primary font-black text-[10px] uppercase tracking-widest mt-2 border-b border-primary/20 pb-1">
              Search All Odisha
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
