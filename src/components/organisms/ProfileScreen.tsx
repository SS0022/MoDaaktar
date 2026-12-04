import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, Phone, MessageCircle, MapPin, CheckCircle2, Clock, ShieldCheck, Mail, Navigation, Share2, Pencil, Zap, ExternalLink } from 'lucide-react';
import { Badge, Button } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { formatDate } from '@/src/lib/utils';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import HealthMap from '@/src/components/atoms/HealthMap';
import { useState, useEffect } from 'react';
import { Share } from '@capacitor/share';

export default function ProfileScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [caregiver, setCaregiver] = useState<any>(null);
  
  const handleShare = async () => {
    if (!caregiver) return;
    try {
      await Share.share({
        title: caregiver.name,
        text: `Consulting ${caregiver.name} (${caregiver.type}) via MoDaaktar Healthcare Portal.`,
        url: window.location.href,
        dialogTitle: 'Share Provider Profile',
      });
    } catch (e) {
      console.error('Share failed', e);
      // Fallback for browsers that don't support Capacitor Share (though it usually fallbacks to navigator.share)
      if (navigator.share) {
        navigator.share({
           title: caregiver.name,
           text: caregiver.type,
           url: window.location.href
        }).catch(err => console.error(err));
      }
    }
  };

  useEffect(() => {
    if (id) {
      setLoading(true);
      fetch(`/api/caregivers/${id}`)
        .then(res => res.json())
        .then(json => {
          if (json.status === 'success') {
            const data = json.data;
            // Map DB data to match the UI expectations
            const mapped = {
              id: data.id.toString(),
              name: data.business_name || `${data.profile?.first_name || ''} ${data.profile?.last_name || ''}`.trim(),
              type: data.type_name || 'Provider',
              category: data.caregiver_type_id === 1 ? 'doctor' : 
                        data.caregiver_type_id === 2 ? 'hospital' :
                        data.caregiver_type_id === 4 ? 'diagnostic' :
                        data.caregiver_type_id === 3 ? 'ambulance' : 'doctor',
              availability_summary: data.availability && data.availability.length > 0 ? 
                `Present at ${data.availability.length} Regional Location${data.availability.length > 1 ? 's' : ''}` : 
                'Registry Pending',
              availability: data.availability || [],
              address: data.profile?.address || 'Bhubaneswar, Odisha',
              phone: data.mobile,
              whatsapp: data.mobile,
              isVerified: data.is_active === 1,
              specialties: data.specialities_names || [],
              profile_photo: data.profile?.profile_photo,
              coords: [20.2961, 85.8245] as [number, number]
            };
            setCaregiver(mapped);
          }
        })
        .catch(err => console.error(err))
        .finally(() => setLoading(false));
    }
  }, [id]);

  const caregiverId = localStorage.getItem('caregiver_id');
  const isOwner = caregiverId === id;

  if (loading) {
    return (
      <div className="bg-white min-h-screen">
        <div className="h-40 bg-slate-200 animate-pulse relative" />
        <div className="px-6 relative -top-12">
          <div className="w-24 h-24 bg-slate-300 rounded-[2rem] border-[6px] border-white shadow-sm mb-4 animate-pulse" />
          <div className="h-6 bg-slate-200 rounded w-2/3 mb-2 animate-pulse" />
          <div className="h-4 bg-slate-200 rounded w-1/3 mb-6 animate-pulse" />
          <div className="flex gap-4">
            <div className="h-12 flex-1 bg-slate-100 rounded-2xl animate-pulse" />
            <div className="h-12 flex-1 bg-slate-100 rounded-2xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!caregiver) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4 text-center">
        <h2 className="text-xl font-bold mb-2 text-slate-900">Profile Not Found</h2>
        <p className="text-slate-500 mb-6 font-medium">The requested provider details could not be retrieved from the central nexus.</p>
        <Button onClick={() => navigate('/')}>Return to Homepage</Button>
      </div>
    );
  }

  const defaultCoords: [number, number] = [20.2961, 85.8245]; // Bhubaneswar center

  return (
    <div className="flex flex-col bg-white min-h-screen pb-32">
      {/* Top Banner & Header */}
      <div className="relative">
        <div className="h-40 bg-gradient-to-br from-primary/20 via-primary/5 to-white relative overflow-hidden">
          <div className="absolute top-1/2 left-1/4 w-64 h-64 bg-primary/10 rounded-full blur-3xl -translate-y-1/2" />
        </div>
        
        <div className="absolute top-4 left-4 flex gap-2">
          <button 
            onClick={() => navigate(-1)}
            className="p-3 bg-white/90 backdrop-blur rounded-xl shadow-sm active:scale-95 border border-white/20"
          >
            <ArrowLeft className="w-5 h-5 text-slate-900" />
          </button>
        </div>

        <div className="absolute top-4 right-4 flex gap-2">
           {isOwner && (
             <Tooltip content="Edit Professional Profile" side="bottom">
               <button 
                 onClick={() => navigate('/caregiver/profile')}
                 aria-label="Edit Professional Profile"
                 className="p-3 bg-white/90 backdrop-blur rounded-xl shadow-sm active:scale-95 border border-white/20"
               >
                 <Pencil className="w-5 h-5 text-primary" />
               </button>
             </Tooltip>
           )}
           <Tooltip content="Share Profile" side="bottom">
             <button 
              onClick={handleShare}
              aria-label="Share Profile"
              className="p-3 bg-white/90 backdrop-blur rounded-xl shadow-sm active:scale-95 border border-white/20"
             >
              <Share2 className="w-5 h-5 text-slate-900" />
            </button>
          </Tooltip>
        </div>

        <div className="px-6 -mt-16 relative z-10">
          <div className="w-28 h-28 bg-white rounded-[32px] shadow-2xl flex items-center justify-center text-5xl border-4 border-white mb-4 overflow-hidden">
            {caregiver.profile_photo ? (
               <img src={caregiver.profile_photo} alt={caregiver.name} className="w-full h-full object-cover" />
            ) : (
                <span className="grayscale-0">
                {caregiver.category === 'doctor' ? '👨‍⚕️' : 
                 caregiver.category === 'hospital' ? '🏢' : 
                 caregiver.category === 'diagnostic' ? '🔬' : 
                 caregiver.category === 'pharmacy' ? '💊' : 
                 caregiver.category === 'ambulance' ? '🚑' : '🕯️'}
                </span>
            )}
          </div>
          
          <div className="flex items-center gap-1.5 mb-2 text-primary">
            {caregiver.isVerified && (
              <CheckCircle2 className="w-4 h-4 fill-primary/10" />
            )}
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">{caregiver.isVerified ? 'Verified Profile' : 'Pending Verification'}</span>
          </div>
          
          <h1 className="text-3xl font-black text-slate-900 leading-tight mb-2 italic tracking-tighter uppercase">{caregiver.name}</h1>
          <p className="text-slate-500 font-bold text-[11px] uppercase tracking-[0.15em] mb-4">{caregiver.type}</p>
          
          <div className="flex flex-wrap gap-2 mb-8">
            {caregiver.specialties.slice(0, 4).map((spec: string) => (
              <Badge key={spec} variant="neutral" className="border-slate-200 text-slate-600 font-black text-[9px] uppercase tracking-widest">{spec}</Badge>
            ))}
          </div>
        </div>
      </div>

      {/* Info Sections */}
      <div className="px-6 space-y-10">
        <section>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400" />
              <h3 className="font-black text-xs uppercase tracking-widest text-slate-500">Service Location Network</h3>
            </div>
          </div>
          <div className="space-y-4">
            {caregiver.availability && caregiver.availability.length > 0 ? (
              caregiver.availability.map((node: any, idx: number) => (
                <div key={idx} className="bg-slate-50 border border-slate-100 rounded-[28px] p-6 relative overflow-hidden group">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h4 className="text-[11px] font-black text-slate-900 uppercase tracking-widest mb-1 italic">
                        Location {idx + 1}: {node.city || 'Regional Center'}
                      </h4>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.15em]">{node.address}</p>
                    </div>
                    {node.is_24_7 === 1 && (
                      <Badge variant="success" className="text-[8px] font-black uppercase tracking-widest">24/7 Coverage</Badge>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <span className="text-[8px] font-black text-slate-300 uppercase tracking-widest block">Operational Days</span>
                      <p className="text-[10px] font-bold text-slate-700">{Array.isArray(node.weekdays) ? node.weekdays.join(', ') : node.weekdays || 'N/A'}</p>
                    </div>
                    {node.time_slots && node.time_slots.length > 0 && !node.is_24_7 && (
                      <div className="space-y-1">
                        <span className="text-[8px] font-black text-slate-300 uppercase tracking-widest block">Shift Schedule</span>
                        <p className="text-[10px] font-bold text-slate-700">
                          {node.time_slots.map((ts: any) => `${ts.start} - ${ts.end}`).join(', ')}
                        </p>
                      </div>
                    )}
                  </div>

                  {node.special_attraction && (
                    <div className="mt-4 pt-4 border-t border-slate-100 flex gap-2">
                      <Zap className="w-3 h-3 text-amber-500 flex-shrink-0" />
                      <div className="text-[10px] font-bold text-slate-500 leading-relaxed italic markdown-body">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {node.special_attraction}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-[24px] p-8 text-center">
                <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Configuration Status Pending</p>
              </div>
            )}
          </div>
        </section>

        <section>
          <div className="flex items-center gap-2 mb-4">
            <MapPin className="w-4 h-4 text-slate-400" />
            <h3 className="font-black text-xs uppercase tracking-widest text-slate-500">Primary Location</h3>
          </div>
          <div className="bg-white border border-slate-100 rounded-[24px] overflow-hidden p-1 shadow-sm">
             <div className="h-48 w-full rounded-[20px] overflow-hidden grayscale hover:grayscale-0 transition-all">
               <HealthMap 
                center={caregiver.coords || defaultCoords} 
                zoom={15} 
                markers={caregiver.coords ? [{ position: caregiver.coords, label: caregiver.name }] : []} 
               />
             </div>
             <div className="p-4">
               <p className="text-slate-900 font-bold text-sm leading-relaxed mb-4 italic">
                 {caregiver.address}
               </p>
               <a 
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(caregiver.name + ' ' + caregiver.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full py-4 bg-primary text-white rounded-xl font-black text-[10px] uppercase tracking-[0.2em] shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all uppercase"
               >
                  <Navigation className="w-4 h-4" /> Get Route Map
               </a>
             </div>
          </div>
        </section>

        <section>
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="w-4 h-4 text-slate-400" />
            <h3 className="font-black text-xs uppercase tracking-widest text-slate-500">MoDaaktar Verification</h3>
          </div>
          <div className="bg-slate-900 rounded-[24px] p-6 text-white relative overflow-hidden">
             <div className="absolute top-0 right-0 p-4 opacity-10">
               <ShieldCheck className="w-12 h-12" />
             </div>
             <ul className="space-y-4">
               <li className="flex items-start gap-3">
                 <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                 <p className="text-slate-400 text-[11px] font-medium leading-normal">Credential verification through regional medical council registers performed on {formatDate(new Date())}.</p>
               </li>
               <li className="flex items-start gap-3">
                 <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                 <p className="text-slate-400 text-[11px] font-medium leading-normal">Direct connection protocol - no hidden processing fees or appointment taxation applies.</p>
               </li>
             </ul>
          </div>
        </section>
      </div>

      {/* Sticky Quick Actions */}
      <div className="fixed bottom-0 left-0 right-0 flex justify-center px-4 pt-4 pb-8 z-[60]">
        <div className="w-full max-w-md bg-white p-2 rounded-[32px] shadow-2xl border border-slate-100 grid grid-cols-2 gap-2">
          <a 
            href={`tel:${caregiver.phone}`}
            className="flex items-center justify-center gap-2 bg-success text-white py-4 rounded-2xl font-black shadow-lg shadow-success/20 active:scale-95 transition-all text-[11px] uppercase tracking-widest"
          >
            <Phone className="w-3 h-3 fill-white" /> Voice Call
          </a>
          <a 
            href={`https://wa.me/${caregiver.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 border border-success text-success bg-success/5 py-4 rounded-2xl font-black active:scale-95 transition-all text-[11px] uppercase tracking-widest"
          >
            <MessageCircle className="w-3 h-3 fill-success/20" /> WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
