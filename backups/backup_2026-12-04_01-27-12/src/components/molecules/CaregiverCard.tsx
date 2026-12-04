import { Phone, MessageCircle, MapPin, CheckCircle2, Navigation } from 'lucide-react';
import { Badge } from '@/src/components/atoms/Components';
import { cn } from '@/src/lib/utils';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';

export interface Caregiver {
  id: string;
  name: string;
  type: string;
  category: 'doctor' | 'hospital' | 'diagnostic' | 'pharmacy' | 'ambulance' | 'mortuary';
  distance: string;
  specialties: string[];
  availability: string;
  isVerified: boolean;
  isOnline?: boolean;
  isFeatured?: boolean;
  phone: string;
  whatsapp: string;
  address: string;
  coords?: [number, number]; // [lat, lng]
}

interface CaregiverCardProps {
  caregiver: Caregiver;
  key?: string | number;
}

export function CaregiverCard({ caregiver }: CaregiverCardProps) {
  const handleContact = (type: 'Phone' | 'WhatsApp') => {
    // Notification removed to strictly follow user requirements
  };

  return (
    <motion.div
      whileHover={{ y: -4, boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)" }}
      className={cn(
        "card-healthcare p-3 mb-3",
        caregiver.isFeatured && "border-primary/30 bg-primary/5"
      )}
      id={`caregiver-card-${caregiver.id}`}
    >
      <Link to={`/profile/${caregiver.id}`} className="block">
        <div className="flex justify-between items-start mb-2">
          <div className="flex gap-3">
            <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center font-black text-primary text-sm border border-slate-200 uppercase">
              {caregiver.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
            </div>
            <div>
              <div className="flex items-center gap-1">
                <h3 className="text-sm font-black text-slate-900 tracking-tight leading-none group-hover:text-primary transition-colors">
                  {caregiver.name}
                </h3>
              </div>
              <p className="text-[12px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">
                {caregiver.type} • {caregiver.distance}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            {caregiver.isVerified && (
              <div className="bg-success text-white text-[10px] px-3 py-1 rounded-full font-black uppercase tracking-widest shadow-lg shadow-success/20">
                Verified
              </div>
            )}
            {caregiver.isOnline && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50 border border-slate-100 rounded-lg">
                <div className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest">Life Signal</span>
              </div>
            )}
          </div>
        </div>

        <p className="text-[12px] font-bold text-slate-600 mb-3 bg-slate-50 p-2 rounded-lg border border-slate-100 italic">
          {caregiver.availability}
        </p>
      </Link>

      <div className="grid grid-cols-2 gap-2" id="caregiver-card-actions">
        <a 
          href={`tel:${caregiver.phone}`}
          onClick={() => handleContact('Phone')}
          className="bg-success text-white py-2 rounded-lg text-[12px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all hover:brightness-95 active:scale-95 shadow-sm shadow-success/10"
          id="btn-call"
        >
          <Phone className="w-3 h-3 fill-white" />
          Call Now
        </a>
        <a 
          href={`https://wa.me/${caregiver.whatsapp}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => handleContact('WhatsApp')}
          className="border border-success text-success py-2 rounded-lg text-[12px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all hover:bg-success/5 active:scale-95 bg-white"
          id="btn-whatsapp"
        >
          <MessageCircle className="w-3 h-3 fill-success/10" />
          WhatsApp
        </a>
      </div>
    </motion.div>
  );
}
