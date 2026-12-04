import { 
  Search, MapPin, ChevronRight, Star, Stethoscope, Hospital, Truck, 
  UserCircle, Building2, Activity, Droplets, ShieldCheck, Users, 
  HeartPulse, Syringe, Pill, Microscope, LayoutGrid, AlertTriangle, X
} from 'lucide-react';
import { MOCK_CAREGIVERS } from '@/src/constants';
import { CaregiverCard } from '@/src/components/molecules/CaregiverCard';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/src/lib/utils';
import React, { useState, useEffect } from 'react';

const ICON_MAP: Record<string, any> = {
  Stethoscope, Hospital, Truck, UserCircle, Building2, 
  Activity, Droplets, ShieldCheck, Users, HeartPulse, 
  Syringe, Pill, Microscope, LayoutGrid
};

export default function HomeScreen() {
  const navigate = useNavigate();
  const [locationName, setLocationName] = useState('Detecting Location...');
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Debounced suggestion fetch
  useEffect(() => {
    if (searchQuery.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(searchQuery)}`);
        const json = await res.json();
        if (json.status === 'success') {
          setSuggestions(json.data);
          setShowSuggestions(true);
        }
      } catch (err) {
        console.error("Suggestion fetch error:", err);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      const locParams = selectedLocation ? `&location=${encodeURIComponent(selectedLocation.value)}&loc_type=${selectedLocation.type}` : '';
      navigate(`/listing?q=${encodeURIComponent(searchQuery)}${locParams}`);
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (s: any) => {
    if (['pincode', 'city', 'district'].includes(s.type)) {
      updateLocation(s.name, s.name, s.type);
      setSearchQuery('');
      navigate(`/listing?location=${encodeURIComponent(s.name)}&loc_type=${s.type}`);
    } else if (s.type === 'address') {
      setSearchQuery(s.name);
      navigate(`/listing?location=${encodeURIComponent(s.name)}&loc_type=address`);
    } else {
      setSearchQuery(s.name);
      const locParams = selectedLocation ? `&location=${encodeURIComponent(selectedLocation.value)}&loc_type=${selectedLocation.type}` : '';
      navigate(`/listing?q=${encodeURIComponent(s.name)}${locParams}`);
    }
    setShowSuggestions(false);
  };

  const [locationInput, setLocationInput] = useState('');
  const [locSuggestions, setLocSuggestions] = useState<any[]>([]);

  useEffect(() => {
    if (locationInput.length < 2) return;
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/search/suggest?q=${locationInput}`);
      const json = await res.json();
      if (json.status === 'success') {
        setLocSuggestions(json.data.filter((i: any) => ['pincode', 'city', 'district'].includes(i.type)));
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [locationInput]);

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<{ value: string, type: string } | null>(null);

  const updateLocation = (value: string, name: string, type: string, lng?: string) => {
    setSelectedLocation({ value, type });
    setLocationName(name);
    setIsLocationModalOpen(false);
    fetchDashboardData(value, type, lng);
    // Optionally persist in local storage
    localStorage.setItem('user_location_value', value);
    localStorage.setItem('user_location_type', type);
    localStorage.setItem('user_location_name', name);
    if (lng) localStorage.setItem('user_location_lng', lng);
  };

  const fetchDashboardData = async (value: string, type: string, lng?: string) => {
    try {
      setLoading(true);
      const queryParams = type === 'lat' ? `lat=${encodeURIComponent(value)}&lng=${encodeURIComponent(lng || '')}` : `${type}=${encodeURIComponent(value)}`;
      // Fetch categories with counts
      const catRes = await fetch(`/api/beneficiary/categories-near-me?${queryParams}`);
      const catJson = await catRes.json();
      if (catJson.status === 'success') setCategories(catJson.data);

      // Fetch nearby caregivers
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
          distance: c.distance_km ? `${c.distance_km.toFixed(1)} km away` : 'At your location',
          availability: 'Professional Healthcare',
          isVerified: !!c.is_verified,
          isOnline: c.last_seen && new Date(c.last_seen).getTime() > Date.now() - 5 * 60000,
          display_image: c.display_image,
          specialties: []
        }));
        setCaregivers(mapped);
      }
    } catch (err) {
      console.error("Dashboard fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const userType = localStorage.getItem('user_type');
    const userId = localStorage.getItem(userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id');

    if (!userId || !userType) {
      navigate('/login');
      return;
    }

    const savedValue = localStorage.getItem('user_location_value');
    const savedType = localStorage.getItem('user_location_type');
    const savedName = localStorage.getItem('user_location_name');
    const savedLng = localStorage.getItem('user_location_lng') || undefined;

    if (savedValue && savedType && savedName) {
      setSelectedLocation({ value: savedValue, type: savedType });
      setLocationName(savedName);
      fetchDashboardData(savedValue, savedType, savedLng);
    }

    const fetchFallback = () => {
      fetch('/api/caregivers')
        .then(res => res.json())
        .then(careJson => {
          if (careJson.status === 'success' && Array.isArray(careJson.data)) {
            const mapped = careJson.data.map((c: any) => ({
              id: c.id.toString(),
              name: c.display_name || 'Healthcare Professional',
              phone: c.mobile,
              whatsapp: c.mobile,
              type: c.type_name || 'Provider',
              category: c.caregiver_type_id?.toString() || 'doctor',
              address: c.address || 'Local Office',
              distance: 'Odisha Network',
              availability: 'Professional Healthcare',
              isVerified: !!c.is_verified,
              isOnline: c.last_seen && new Date(c.last_seen).getTime() > Date.now() - 5 * 60000,
              display_image: c.display_image,
              specialties: []
            }));
            setCaregivers(mapped);
          }
        });
      fetch('/api/caregiver-types')
        .then(res => res.json())
        .then(catJson => {
           if (catJson.status === 'success') setCategories(catJson.data);
        });
      setLoading(false);
    };

    const profileEndpoint = userType === 'BENEFICIARY' ? `/api/beneficiaries/${userId}` : `/api/caregivers/${userId}`;
    fetch(profileEndpoint)
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success') {
          const data = json.data;
          const name = data.business_name || data.first_name || (data.profile && data.profile.first_name) || (data.individual_profiles && data.individual_profiles.first_name);
          if (name) setUserName(name);
          
          if (!savedValue) {
            const requestGeo = () => {
              if ('geolocation' in navigator) {
                navigator.geolocation.getCurrentPosition(
                  (pos) => {
                    const { latitude, longitude } = pos.coords;
                    updateLocation(`${latitude}`, 'Precise Location', 'lat', `${longitude}`);
                  },
                  (err) => {
                    console.error("Geolocation error:", err);
                    if (data.city) updateLocation(data.city, data.city, 'city');
                    else if (data.pincode) updateLocation(data.pincode, `${data.city || ''} ${data.pincode}`.trim(), 'pincode');
                    else fetchFallback();
                  },
                  { timeout: 10000, enableHighAccuracy: true }
                );
              } else {
                if (data.city) updateLocation(data.city, data.city, 'city');
                else if (data.pincode) updateLocation(data.pincode, `${data.city || ''} ${data.pincode}`.trim(), 'pincode');
                else fetchFallback();
              }
            };
            requestGeo();
          }
        } else {
          setLoading(false);
        }
      })
      .catch(err => {
        console.error("Profile fetch error:", err);
        setLoading(false);
      });
  }, []);

  const bannerGradient = React.useMemo(() => {
    const gradients = ['bg-mesh-primary', 'bg-mesh-success'];
    return gradients[Math.floor(Math.random() * gradients.length)];
  }, []);

  return (
    <div className={cn("flex flex-col gap-8 py-4", isLocationModalOpen && "overflow-hidden h-screen")}>
      {/* Location Selector Modal */}
      <AnimatePresence>
        {isLocationModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
            onClick={() => setIsLocationModalOpen(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-md rounded-[40px] p-8 shadow-2xl relative"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-2xl font-black text-slate-900 italic tracking-tight">Select Location</h3>
                  <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mt-1">Specify your service area</p>
                </div>
                <button 
                  onClick={() => setIsLocationModalOpen(false)}
                  className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="relative mb-6">
                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-primary opacity-40" />
                <input 
                  type="text"
                  placeholder="Enter Pincode or City..."
                  className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all shadow-inner"
                  value={locationInput}
                  onChange={e => setLocationInput(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                {locSuggestions.length > 0 ? (
                  locSuggestions.map((s, idx) => (
                    <button
                      key={idx}
                      onClick={() => updateLocation(s.name, s.name, s.type)}
                      className="w-full text-left p-4 rounded-2xl hover:bg-primary/5 border border-transparent hover:border-primary/10 transition-all group flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center group-hover:bg-white">
                          <MapPin className={cn(
                            "w-4 h-4",
                            s.type === 'pincode' ? "text-primary" : "text-success"
                          )} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-slate-700">{s.name}</span>
                          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 capitalize">{s.type}</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-200 group-hover:text-primary transition-colors" />
                    </button>
                  ))
                ) : locationInput.length > 1 ? (
                  <div className="py-12 text-center">
                    <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest italic">No matching locations found in Odisha</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {['Bhubaneswar', 'Cuttack', 'Puri', 'Angul'].map((city) => (
                      <button
                        key={city}
                        onClick={() => updateLocation(city, city, 'city')}
                        className="w-full text-left p-4 rounded-2xl bg-slate-50 hover:bg-primary/5 border border-transparent transition-all flex items-center gap-3"
                      >
                        <MapPin className="w-4 h-4 text-primary opacity-40" />
                        <span className="text-sm font-bold text-slate-600">{city}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero / Search Section */}
      <section className="px-4">
        <div className="p-6 rounded-[32px] bg-[#FF8400] shadow-xl shadow-orange-500/20 relative overflow-hidden">
          {/* Subtle Dynamic Background blobs */}
          <motion.div 
            animate={{ 
              scale: [1, 1.2, 1.1, 1],
              x: [0, 10, -10, 0],
              y: [0, -10, 10, 0]
            }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -top-20 -right-20 w-64 h-64 bg-white/20 rounded-full blur-3xl pointer-events-none" 
          />
          <motion.div 
            animate={{ 
              scale: [1, 1.3, 1],
              opacity: [0.1, 0.2, 0.1]
            }}
            transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
            className="absolute -bottom-32 -left-20 w-80 h-80 bg-black/10 rounded-full blur-3xl pointer-events-none" 
          />
          
          <h2 className="text-3xl font-black text-white tracking-tight mb-2 leading-tight relative z-10">
            {userName ? `🙏 ${userName}!` : '🙏 Hello!'}
          </h2>
          <p className="text-white/90 text-sm font-medium mb-6 w-full relative z-10">Odisha's trusted discovery platform for verified care providers.</p>
          
          <form onSubmit={handleSearch} className="relative group z-10">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-primary transition-colors z-20">
               <Search className="w-5 h-5" />
            </div>
            <input 
              type="text" 
              placeholder="Search doctors, nursing, oncology..."
              className="w-full bg-white border-2 border-transparent rounded-[16px] py-4 pl-12 pr-4 shadow-sm focus:outline-none focus:border-white/20 transition-all text-sm font-bold text-[#111111] placeholder:text-slate-400"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setShowSuggestions(suggestions.length > 0)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            />

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest italic">Registry Insights</span>
                  <X className="w-3.5 h-3.5 text-slate-300 cursor-pointer hover:text-slate-500" onClick={() => setShowSuggestions(false)} />
                </div>
                <div className="max-h-[300px] overflow-y-auto">
                  {suggestions.map((s, idx) => {
                    const typeLabels: Record<string, string> = {
                      caregiver_type: 'Provider Category',
                      pincode: 'Search Area',
                      city: 'In City',
                      district: 'In District',
                      address: 'At Address',
                      provider: 'Verified Individual',
                      speciality: 'Specialized Care',
                      diagnostic_service: 'Registry Test'
                    };
                    return (
                      <div 
                        key={idx} 
                        onClick={() => selectSuggestion(s)}
                        className="px-5 py-4 border-b border-slate-50 last:border-0 hover:bg-slate-50 cursor-pointer flex items-center justify-between group/item"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center group-hover/item:bg-primary/5 transition-colors">
                            {s.type === 'caregiver_type' ? <LayoutGrid className="w-4 h-4 text-primary" /> :
                             s.type === 'pincode' || s.type === 'city' || s.type === 'district' ? <MapPin className="w-4 h-4 text-primary" /> :
                             s.type === 'address' ? <MapPin className="w-4 h-4 text-success" /> :
                             s.type === 'provider' ? <UserCircle className="w-4 h-4 text-primary" /> :
                             <Activity className="w-4 h-4 text-primary" />}
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[12px] font-bold text-slate-800">{s.name}</span>
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{typeLabels[s.type] || 'System Item'}</span>
                          </div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-200 group-hover/item:text-primary group-hover/item:translate-x-0.5 transition-all" />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
          
          <button 
            onClick={() => setIsLocationModalOpen(true)}
            className="flex items-center gap-1.5 mt-5 text-[10px] font-black text-white/70 uppercase tracking-[0.2em] hover:text-white transition-colors group relative z-10"
          >
            <MapPin className="w-3.5 h-3.5 text-white/50 group-hover:animate-bounce" />
            <span className="border-b border-dashed border-white/20 group-hover:border-white">{locationName}</span>
          </button>
        </div>
      </section>

      {/* Categories Grid (Renamed to Caregivers) */}
      <section className="px-4">
        <div className="flex items-center justify-between mb-5 px-1">
          <h3 className="font-extrabold text-[15px] text-slate-900 uppercase tracking-widest italic">Caregivers</h3>
        </div>
        
        <div className="grid grid-cols-3 gap-4">
          {categories.map((cat) => {
            const IconComp = ICON_MAP[cat.icon] || LayoutGrid;
            return (
              <Link 
                key={cat.id} 
                to={`/listing?type=${cat.id}${selectedLocation ? `&location=${encodeURIComponent(selectedLocation.value)}&loc_type=${selectedLocation.type}` : ''}`}
                className="flex flex-col items-center gap-3 group"
              >
                <motion.div 
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className={cn(
                    "w-full aspect-square rounded-2xl flex flex-col items-center justify-center gap-1 shadow-sm border transition-all relative overflow-hidden",
                    "bg-white border-slate-100 group-hover:border-primary/20",
                    cat.nearby_count > 0 ? " ring-2 ring-success/10" : ""
                  )}
                >
                  <div className="text-primary group-hover:scale-110 transition-transform">
                    <IconComp className="w-8 h-8" />
                  </div>
                  {cat.nearby_count !== undefined && (
                    <div className="absolute top-2 right-2">
                      <span className={cn(
                        "text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm border",
                        cat.nearby_count > 0 ? "bg-success text-white border-success" : "bg-white text-slate-400 border-slate-100"
                      )}>
                        {cat.nearby_count}
                      </span>
                    </div>
                  )}
                </motion.div>
                <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest group-hover:text-slate-900 transition-colors text-center leading-tight">
                  {cat.name}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

    </div>
  );
}
