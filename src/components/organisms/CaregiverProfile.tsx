import { useState, useEffect, ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  User, Mail, Phone, Calendar, MapPin, 
  Pencil, Save, X, ArrowLeft, Camera, LogOut,
  Stethoscope, GraduationCap, Clock, CheckCircle2
} from 'lucide-react';
import { Button, Badge, Checkbox } from '@/src/components/atoms/Components';
import { cn, formatDate } from '@/src/lib/utils';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';

const EXPERIENCE_OPTIONS = [
  "Below 1 year",
  "1+ years",
  "2+ years",
  "5+ years",
  "10+ years",
  "15+ years",
  "20+ years"
];

export default function CaregiverProfile() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  
  const [profile, setProfile] = useState<any>(null);
  const [caregiverTypes, setCaregiverTypes] = useState<any[]>([]);
  const [qualifications, setQualifications] = useState<any[]>([]);
  const [specialityTypes, setSpecialityTypes] = useState<any[]>([]);
  const [allSpecialities, setAllSpecialities] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  
  const [tempImage, setTempImage] = useState<string | null>(null);
  const [showCropper, setShowCropper] = useState(false);

  useEffect(() => {
    const caregiverId = localStorage.getItem('caregiver_id');
    const userType = localStorage.getItem('user_type');

    if (!caregiverId) {
      if (userType === 'BENEFICIARY') {
        navigate('/beneficiary/profile');
        return;
      }
      navigate('/login');
      return;
    }

    const fetchData = async () => {
      try {
        const [pRes, ctRes, qRes, stRes, spRes, bgRes] = await Promise.all([
          fetch(`/api/caregivers/${caregiverId}`),
          fetch('/api/caregiver-types'),
          fetch('/api/qualifications'),
          fetch('/api/speciality-types'),
          fetch('/api/specialities'),
          fetch('/api/blood-groups')
        ]);

        const [pJson, ctJson, qJson, stJson, spJson, bgJson] = await Promise.all([
          pRes.json(), ctRes.json(), qRes.json(), stRes.json(), spRes.json(), bgRes.json()
        ]);

        if (pJson.status === 'success') {
          const data = pJson.data;
          // Normalize data for editing
          setProfile({
            ...data,
            ...data.profile,
            speciality_ids: data.specialities || [],
            availability: data.availability || [
              { day: 'Monday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
              { day: 'Tuesday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
              { day: 'Wednesday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
              { day: 'Thursday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
              { day: 'Friday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
              { day: 'Saturday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
              { day: 'Sunday', slots: [], active: false }
            ]
          });
        } else {
          setError('Profile not found');
        }

        setCaregiverTypes(ctJson.data || []);
        setQualifications(qJson.data || []);
        setSpecialityTypes(stJson.data || []);
        setAllSpecialities(spJson.data || []);
        setBloodGroups(bgJson.data || []);
      } catch (err) {
        setError('Failed to load professional profile');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [navigate]);

  const handleUpdate = async () => {
    setSaving(true);
    try {
      const payload = {
        caregiver_type_id: profile.caregiver_type_id,
        business_name: profile.business_name,
        profile: {
          first_name: profile.first_name,
          last_name: profile.last_name,
          gender: profile.gender,
          blood_group_id: profile.blood_group_id,
          date_of_birth: profile.dob || profile.date_of_birth,
          qualification_id: profile.qualification_id,
          experience_years: profile.experience_years,
          address: profile.address,
          pincode: profile.pincode,
          city: profile.city,
          district: profile.district,
          state: profile.state,
        },
        specialities: profile.speciality_ids,
        availability: profile.availability
      };

      const res = await fetch(`/api/caregivers/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const json = await res.json();
      if (json.status === 'success') {
        setIsEditing(false);
        setToast({ message: 'Professional credentials updated.', type: 'success' });
      } else {
        setToast({ message: json.message || 'Update failed.', type: 'error' });
      }
    } catch (err) {
      setToast({ message: 'Network error. Please try again.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('caregiver_id');
    localStorage.removeItem('user_type');
    navigate('/login');
  };


  if (loading) return (
    <div className="bg-slate-50 min-h-screen">
      {/* Header Skeleton */}
      <div className="h-64 bg-slate-200 animate-pulse relative">
        <div className="absolute -bottom-16 left-6 p-2 bg-white rounded-[2rem] shadow-xl">
          <div className="w-32 h-32 bg-slate-200 rounded-[1.5rem]" />
        </div>
      </div>
      <div className="pt-24 px-6 pb-24 space-y-6">
        <div className="h-8 bg-slate-200 rounded-lg w-3/4 animate-pulse" />
        <div className="h-4 bg-slate-200 rounded-lg w-1/2 animate-pulse" />
        
        {/* Stats Skeleton */}
        <div className="grid grid-cols-2 gap-4 mt-8">
          <div className="h-24 bg-white rounded-3xl animate-pulse" />
          <div className="h-24 bg-white rounded-3xl animate-pulse" />
        </div>

        {/* Content Skeleton */}
        <div className="bg-white p-6 rounded-3xl mt-8 space-y-4 animate-pulse">
          <div className="h-6 bg-slate-200 rounded w-1/3 mb-6" />
          <div className="h-12 bg-slate-100 rounded-xl w-full" />
          <div className="h-12 bg-slate-100 rounded-xl w-full" />
          <div className="h-12 bg-slate-100 rounded-xl w-full" />
        </div>
      </div>
    </div>
  );

  if (error || !profile) return (
    <div className="p-8 text-center bg-white min-h-screen flex flex-col items-center justify-center">
      <p className="text-slate-500 mb-6 font-bold">{error || 'Session Error'}</p>
      <Button onClick={() => navigate('/login')}>Return to Login</Button>
    </div>
  );

  return (
    <div className="pb-32 bg-white min-h-screen">
      {/* Header */}
      <div className="bg-white border-b border-slate-100 px-6 py-6 sticky top-0 z-40 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/home')} className="p-2 hover:bg-slate-50 rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5 text-slate-600" />
          </button>
          <h1 className="text-xl font-black text-slate-900 tracking-tight italic uppercase">
            {isEditing ? 'Modify Credentials' : 'Professional Ledger'}
          </h1>
        </div>
        {!isEditing ? (
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setIsEditing(true)}
              className="p-3 bg-primary text-white rounded-xl shadow-lg shadow-primary/20"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button 
              onClick={handleLogout}
              className="p-3 bg-slate-100 text-slate-600 rounded-xl"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button onClick={() => setIsEditing(false)} className="p-3 bg-slate-100 rounded-xl"><X className="w-4 h-4" /></button>
            <button onClick={handleUpdate} disabled={saving} className="p-3 bg-success text-white rounded-xl shadow-lg shadow-success/20"><Save className="w-4 h-4" /></button>
          </div>
        )}
      </div>

      <div className="max-w-md mx-auto">
        {!isEditing ? (
          /* Professional Biodata Mode */
          <div className="bg-white rounded-[32px] shadow-2xl overflow-hidden border border-slate-100 m-4">
            <div className="bg-slate-900 p-8 text-white">
              <div className="flex items-center justify-between mb-6">
                <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center border border-white/10">
                  <Stethoscope className="w-8 h-8 text-primary" />
                </div>
                <div className="text-right">
                  <div className="bg-success/10 text-success text-[8px] font-black uppercase tracking-[0.2em] px-2 py-1 rounded-full border border-success/20 inline-block">Verified Provider</div>
                  <p className="text-[10px] font-bold text-slate-400 mt-1">ID: MD-{profile.id}</p>
                </div>
              </div>
              <h2 className="text-2xl font-black italic tracking-tighter uppercase mb-1">
                {profile.business_name || `${profile.first_name} ${profile.last_name}`}
              </h2>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.3em]">
                {caregiverTypes.find(t => t.id === profile.caregiver_type_id)?.name || 'Health Professional'}
              </p>
            </div>

            <div className="p-8 space-y-10">
               <section className="space-y-4">
                  <h3 className="text-[9px] font-black text-slate-300 uppercase tracking-widest border-b border-slate-50 pb-2">Primary Identity</h3>
                  <div className="space-y-4">
                    <BiodataRow label="Profession" value={caregiverTypes.find(t => t.id === profile.caregiver_type_id)?.name || 'N/A'} />
                    <BiodataRow label="Experience" value={profile.experience_years || 'N/A'} />
                    <BiodataRow label="Qualification" value={qualifications.find(q => q.id === profile.qualification_id)?.name || 'N/A'} />
                    <BiodataRow label="Mobile" value={`+91 ${profile.mobile}`} isMonospace />
                    <BiodataRow label="Email" value={profile.email || 'Private'} isItalic />
                  </div>
               </section>

               <section className="space-y-4">
                  <h3 className="text-[9px] font-black text-slate-300 uppercase tracking-widest border-b border-slate-50 pb-2">Specialities</h3>
                  <div className="flex flex-wrap gap-2">
                    {profile.speciality_ids.length > 0 ? (
                      profile.speciality_ids.map((id: number) => {
                        const spec = allSpecialities.find(s => s.id === id);
                        return spec ? <Badge key={id} variant="neutral" className="text-[8px] font-black uppercase tracking-wider bg-slate-50 border-slate-200">{spec.name}</Badge> : null;
                      })
                    ) : <span className="text-xs text-slate-400 italic">None specified</span>}
                  </div>
               </section>

               <section className="space-y-4">
                  <h3 className="text-[9px] font-black text-slate-300 uppercase tracking-widest border-b border-slate-50 pb-2">Operating Zone</h3>
                  <div className="space-y-4">
                    <BiodataRow label="Location" value={profile.address} />
                    <BiodataRow label="City Hub" value={`${profile.city}, ${profile.district}`} />
                    <BiodataRow label="Service PIN" value={profile.pincode} isMonospace />
                  </div>
               </section>

               <section className="space-y-4">
                  <h3 className="text-[9px] font-black text-slate-300 uppercase tracking-widest border-b border-slate-50 pb-2">Availability</h3>
                  <div className="grid grid-cols-1 gap-2">
                    {profile.availability?.filter((a:any) => a.active).map((a:any) => (
                      <div key={a.day} className="flex justify-between items-center text-[11px] font-bold">
                        <span className="text-slate-400 uppercase tracking-tighter">{a.day}</span>
                        <span className="text-slate-900 bg-slate-50 px-2 py-0.5 rounded border border-slate-100">{a.slots.join(', ')}</span>
                      </div>
                    ))}
                  </div>
               </section>
            </div>
          </div>
        ) : (
          /* Profile Edit Mode */
          <div className="px-6 py-8 space-y-6">
            <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
               <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Practice Type</label>
                    <select 
                      value={profile.caregiver_type_id || ''}
                      onChange={e => setProfile({ ...profile, caregiver_type_id: parseInt(e.target.value) })}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                    >
                      {caregiverTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>

                  {profile.caregiver_type_id === 4 ? (
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Business Name</label>
                      <input 
                        type="text" 
                        value={profile.business_name || ''}
                        onChange={e => setProfile({ ...profile, business_name: e.target.value })}
                        className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">First Name</label>
                        <input 
                          type="text" 
                          value={profile.first_name || ''}
                          onChange={e => setProfile({ ...profile, first_name: e.target.value })}
                          className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Last Name</label>
                        <input 
                          type="text" 
                          value={profile.last_name || ''}
                          onChange={e => setProfile({ ...profile, last_name: e.target.value })}
                          className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Qualification</label>
                    <select 
                      value={profile.qualification_id || ''}
                      onChange={e => setProfile({ ...profile, qualification_id: parseInt(e.target.value) })}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                    >
                      <option value="">Select Qualification...</option>
                      {qualifications.map(q => <option key={q.id} value={q.id}>{q.name}</option>)}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Professional Experience</label>
                    <select 
                      value={profile.experience_years || ''}
                      onChange={e => setProfile({ ...profile, experience_years: e.target.value })}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                    >
                      <option value="">Select Experience...</option>
                      {EXPERIENCE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </div>
               </div>
            </div>

            {/* Availability */}
            <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Weekly Operating Hours</label>
              <div className="space-y-3">
                {profile.availability.map((item: any, idx: number) => (
                  <div key={item.day} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={!!item.active}
                        onChange={(checked) => {
                          const next = [...profile.availability];
                          next[idx].active = checked;
                          setProfile({ ...profile, availability: next });
                        }}
                        aria-label={`Toggle ${item.day}`}
                      />
                      <span className="text-[11px] font-bold text-slate-700 min-w-[70px]">{item.day}</span>
                    </div>
                    {item.active && (
                      <input 
                        type="text" 
                        value={(item.slots || []).join(', ')}
                        placeholder="e.g. 09:00-21:00"
                        onChange={e => {
                          const next = [...profile.availability];
                          next[idx].slots = e.target.value.split(',').map(s => s.trim());
                          setProfile({ ...profile, availability: next });
                        }}
                        className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-[10px] font-bold w-40"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <Button fullWidth onClick={handleUpdate} loading={saving} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black">
              Update Professional Records
            </Button>
          </div>
        )}
      </div>
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function BiodataRow({ label, value, isMonospace, isItalic }: { label: string, value: string, isMonospace?: boolean, isItalic?: boolean }) {
  return (
    <div className="grid grid-cols-[80px_1fr] gap-4 items-start">
      <span className="text-[8px] font-black text-slate-300 uppercase tracking-widest pt-1">{label}</span>
      <span className={cn(
        "text-sm font-bold text-slate-800 leading-tight",
        isMonospace && "font-mono tracking-widest",
        isItalic && "italic"
      )}>
        {value || '—'}
      </span>
    </div>
  );
}
