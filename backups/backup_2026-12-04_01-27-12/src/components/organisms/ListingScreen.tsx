import { ArrowLeft, Filter, Search } from 'lucide-react';
import { CATEGORIES } from '@/src/constants';
import { CaregiverCard } from '@/src/components/molecules/CaregiverCard';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import React, { useState, useEffect } from 'react';
import Pagination, { ITEMS_PER_PAGE } from '@/src/components/molecules/Pagination';

export default function ListingScreen() {
  const { categoryId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  
  const category = CATEGORIES.find(c => c.id === categoryId);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') || '';
    const searchType = params.get('type') || '';
    const locValue = params.get('location') || localStorage.getItem('user_location_value') || '';
    const locType = params.get('loc_type') || localStorage.getItem('user_location_type') || 'pincode';

    setLoading(true);
    
    let url = `/api/search/unified?q=${encodeURIComponent(q || '')}`;
    
    // Map text category IDs to numeric DB IDs
    const categoryMap: Record<string, string> = {
      'doctor': '1', // Individual Caregiver
      'diagnostic': '10', // Diagnostic Center 
      'hospital': '3', // Hospital
      'pharmacy': '4', // Drug Store
      'ambulance': '5', // Ambulance
      'mortuary': '6', // Mortuary Van
    };
    
    let activeCategory = searchType || categoryId || '';
    if (activeCategory && isNaN(Number(activeCategory))) {
      activeCategory = categoryMap[activeCategory.toLowerCase()] || activeCategory;
    }
    
    if (activeCategory) url += `&category_id=${encodeURIComponent(activeCategory)}`;
    if (locValue && locType) url += `&${locType}=${encodeURIComponent(locValue)}`;

    fetch(url)
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && Array.isArray(json.data)) {
          const mapped = json.data.map((c: any) => ({
            id: c.id.toString(),
            name: c.display_name || 'Healthcare Professional',
            phone: c.mobile,
            whatsapp: c.mobile,
            type: c.type_name || 'Provider',
            category: c.caregiver_type_id?.toString(),
            address: c.address || 'Bhubaneswar',
            distance: locValue === c.pincode || locValue === c.city ? 'At your location' : 'Odisha Network',
            availability: 'Available • Click to view',
            isVerified: !!c.is_verified,
            isOnline: c.last_seen && new Date(c.last_seen).getTime() > Date.now() - 5 * 60000,
            display_image: c.display_image,
            specialties: []
          }));

          setCaregivers(mapped);
        }
      })
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, [categoryId, window.location.search]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      const params = new URLSearchParams(window.location.search);
      const locValue = params.get('location') || localStorage.getItem('user_location_value');
      const locType = params.get('loc_type') || localStorage.getItem('user_location_type');
      let url = `/listing?q=${encodeURIComponent(searchQuery)}`;
      if (locValue && locType) url += `&location=${encodeURIComponent(locValue)}&loc_type=${locType}`;
      navigate(url);
    }
  };

  // Reset to first page when category changes
  useEffect(() => {
    setCurrentPage(1);
  }, [categoryId]);

  return (
    <div className="flex flex-col py-4 px-4 overflow-x-hidden min-h-screen">
      {/* Header with Search/Filter */}
      <div className="flex items-center justify-between mb-6 gap-4">
        <button 
          onClick={() => navigate(-1)}
          className="p-3 bg-white border border-slate-200 rounded-xl shadow-sm active:scale-95 transition-all"
        >
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </button>
        
        <form onSubmit={handleSearch} className="flex-1 relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-primary transition-colors" />
          <input 
            type="text" 
            placeholder={`Search ${category?.name || 'Healthcare'}...`}
            className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-10 pr-4 shadow-sm focus:outline-none focus:border-primary transition-all text-sm font-medium"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </form>

        <button className="p-3 bg-primary text-white rounded-xl shadow-lg shadow-primary/20 active:scale-95 transition-all">
          <Filter className="w-5 h-5" />
        </button>
      </div>

      <div className="mb-6">
        <h2 className="text-2xl font-black text-slate-900 tracking-tight italic">
          {category ? `${category.icon} ${category.name}s` : 'Registered Professionals'}
        </h2>
        <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest">
          {loading ? 'Consulting Registry...' : `Confirmed ${caregivers.length} matches in regional ledger`}
        </p>
      </div>

      {/* Results List */}
      <div className="flex flex-col gap-4 pb-24">
        {loading ? (
          Array(5).fill(0).map((_, i) => (
            <div key={i} className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100/50 flex gap-4 animate-pulse">
              <div className="w-24 h-24 rounded-2xl bg-slate-200" />
              <div className="flex-1 py-1">
                <div className="h-5 bg-slate-200 rounded-md w-3/4 mb-2" />
                <div className="h-3 bg-slate-200 rounded-md w-1/2 mb-4" />
                <div className="flex gap-2 mb-2">
                  <div className="h-5 w-20 bg-slate-100 rounded-lg" />
                  <div className="h-5 w-20 bg-slate-100 rounded-lg" />
                </div>
                <div className="h-8 w-full bg-slate-100 rounded-xl" />
              </div>
            </div>
          ))
        ) : caregivers.length > 0 ? (
          <>
          {caregivers.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).map((caregiver, idx) => (
            <motion.div
              key={caregiver.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
            >
              <CaregiverCard caregiver={caregiver} />
            </motion.div>
          ))}
          <div className="mt-8">
            <Pagination 
              currentPage={currentPage}
              totalItems={caregivers.length}
              onPageChange={setCurrentPage}
            />
          </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center text-4xl mb-4 grayscale">
              {category?.icon || '🔍'}
            </div>
            <h3 className="font-black text-slate-900 mb-1">Registry Entry Not Found</h3>
            <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest max-w-[240px]">No verified providers currently listed in this sector.</p>
            <button 
              onClick={() => navigate('/home')}
              className="mt-6 text-primary font-black uppercase tracking-[0.3em] text-[10px]"
            >
              Return to Nexus
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
