import { useState, useEffect, ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  User, Mail, Phone, Calendar, Droplets, MapPin, 
  Pencil, Save, X, ArrowLeft, Camera, LogOut,
  ShieldCheck, Activity
} from 'lucide-react';
import { Button } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker } from '@/src/components/atoms/DateTimePicker';
import { cn, formatDate } from '@/src/lib/utils';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';

export default function BeneficiaryProfile() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  
  const [profile, setProfile] = useState<any>(null);
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [tempImage, setTempImage] = useState<string | null>(null);
  const [showCropper, setShowCropper] = useState(false);

  useEffect(() => {
    const beneficiaryId = localStorage.getItem('beneficiary_id');
    const userType = localStorage.getItem('user_type');

    if (!beneficiaryId) {
      if (userType === 'CAREGIVER') {
        navigate('/caregiver/profile');
        return;
      }
      navigate('/login');
      return;
    }

    const fetchData = async () => {
      try {
        const [pRes, sRes, bRes] = await Promise.all([
          fetch(`/api/beneficiaries/${beneficiaryId}`),
          fetch('/api/salutations'),
          fetch('/api/blood-groups')
        ]);

        const [pJson, sJson, bJson] = await Promise.all([
          pRes.json(),
          sRes.json(),
          bRes.json()
        ]);

        if (pJson.status === 'success') {
          setProfile(pJson.data);
        } else {
          setError('Profile not found');
        }

        setSalutations(sJson.data || []);
        setBloodGroups(bJson.data || []);
      } catch (err) {
        setError('Failed to fetch profile data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [navigate]);

  const handleUpdate = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/beneficiaries/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile)
      });
      const json = await res.json();
      if (json.status === 'success') {
        setIsEditing(false);
        setToast({ message: 'Profile updated successfully.', type: 'success' });
      } else {
        setToast({ message: json.message || 'Update failed.', type: 'error' });
      }
    } catch (err) {
      setToast({ message: 'Network error. Please try again.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setTempImage(reader.result as string);
        setShowCropper(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = (croppedBase64: string) => {
    setProfile((prev: any) => ({ ...prev, profile_photo: croppedBase64 }));
    setShowCropper(false);
    setTempImage(null);
  };

  const handleLogout = () => {
    localStorage.removeItem('beneficiary_id');
    localStorage.removeItem('user_type');
    navigate('/login');
  };


  if (loading) return (
    <div className="bg-slate-50 min-h-screen pt-24 px-6 pb-24 space-y-6">
      <div className="h-8 bg-slate-200 rounded-lg w-1/2 animate-pulse mb-8" />
      <div className="space-y-4">
        <div className="h-16 bg-white rounded-2xl animate-pulse" />
        <div className="h-16 bg-white rounded-2xl animate-pulse" />
        <div className="h-16 bg-white rounded-2xl animate-pulse" />
      </div>
    </div>
  );

  if (error || !profile) return (
    <div className="p-8 text-center bg-white min-h-screen flex flex-col items-center justify-center">
      <p className="text-slate-500 mb-6 font-bold">{error || 'Something went wrong'}</p>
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
          <h1 className="text-xl font-black text-slate-900 tracking-tight italic">
            {isEditing ? 'Edit Profile' : 'Your Profile'}
          </h1>
        </div>
        {!isEditing ? (
          <div className="flex items-center gap-2">
            <Tooltip content="Edit Profile" side="bottom">
              <button 
                onClick={() => setIsEditing(true)}
                aria-label="Edit Profile"
                className="p-3 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-lg shadow-primary/20"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </Tooltip>
            <Tooltip content="Logout" side="bottom">
              <button 
                onClick={handleLogout}
                aria-label="Logout"
                className="p-3 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition-all"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </Tooltip>
          </div>
        ) : (
          <div className="flex gap-2">
            <button 
              onClick={() => setIsEditing(false)}
              className="p-3 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
            <button 
              onClick={handleUpdate}
              disabled={saving}
              className="p-3 bg-success text-white rounded-xl hover:opacity-90 shadow-lg shadow-success/20 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <div className="max-w-md mx-auto px-4 pt-6">
        {showCropper && tempImage && (
          <ImageCropperModal 
            image={tempImage} 
            onCropComplete={handleCropComplete} 
            onCancel={() => setShowCropper(false)} 
          />
        )}
        {!isEditing ? (
          /* Biodata View Mode */
          <div className="space-y-4 pb-20">
            {/* Premium Document Header */}
            <div className="bg-white rounded-[40px] p-8 border border-slate-100 shadow-sm relative group overflow-hidden">
               {/* Elegant Accent */}
               <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl -mr-12 -mt-12" />
               
               <div className="relative flex items-center justify-between gap-6">
                 <div className="flex-1 space-y-4">
                   <div className="space-y-1">
                     <div className="flex items-center gap-2 mb-2">
                       <span className={cn(
                         "px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest border transition-colors",
                         profile.is_verified 
                          ? "bg-success/5 border-success/20 text-success" 
                          : "bg-slate-50 border-slate-200 text-slate-400"
                       )}>
                         {profile.is_verified ? 'Verified Citizen' : 'Unverified Identity'}
                       </span>
                       {profile.is_active && (
                         <div className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                       )}
                     </div>

                     <h2 className="text-2xl font-black text-slate-900 tracking-tighter leading-tight uppercase italic underline decoration-primary/10 decoration-4 underline-offset-4">
                       {profile.first_name} {profile.last_name}
                     </h2>
                   </div>

                   <p className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em] opacity-60">
                     Health Network Passport • {profile.city}
                   </p>
                 </div>

                 {/* Sharp Profile Photo */}
                 <div className="relative shrink-0 pr-1">
                   <div className="w-24 h-24 rounded-[32px] bg-white border border-slate-100 shadow-lg overflow-hidden group-hover:scale-105 transition-transform duration-500">
                     {profile.profile_photo ? (
                       <img src={profile.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                     ) : (
                       <User className="w-full h-full p-6 text-slate-200" />
                     )}
                   </div>
                   {profile.is_verified && (
                     <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-white border border-slate-50 text-success rounded-2xl shadow-lg flex items-center justify-center">
                       <ShieldCheck className="w-4 h-4" />
                     </div>
                   )}
                 </div>
               </div>
            </div>

            <div className="grid gap-4">
              <section className="bg-white rounded-[32px] border border-slate-100 shadow-sm overflow-hidden group/section">
                <div className="px-8 py-4 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">Personal Identity</h3>
                  <User className="w-3 h-3 text-slate-300 group-hover/section:text-primary transition-colors" />
                </div>
                <div className="p-8 space-y-6">
                  <BiodataRow label="Full Name" value={`${salutations.find(s => s.id === profile.salutation_id)?.name || ''} ${profile.first_name} ${profile.last_name}`} />
                  <div className="grid grid-cols-2 gap-4">
                    <BiodataRow label="Gender" value={profile.gender} />
                    <BiodataRow label="Mobile" value={`+91 ${profile.mobile}`} />
                  </div>
                  <BiodataRow label="Email" value={profile.email || 'Not Mentioned'} isItalic />
                </div>
              </section>

              <section className="bg-white rounded-[32px] border border-slate-100 shadow-sm overflow-hidden group/section">
                <div className="px-8 py-4 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">Health Record</h3>
                  <Activity className="w-3 h-3 text-slate-300 group-hover/section:text-primary transition-colors" />
                </div>
                <div className="p-8 grid grid-cols-2 gap-4">
                  <BiodataRow label="Date of Birth" value={formatDate(profile.dob)} icon={Calendar} />
                  <BiodataRow label="Blood Group" value={bloodGroups.find(bg => bg.id === profile.blood_group_id)?.name || 'N/A'} isHighlight icon={Droplets} />
                </div>
              </section>

              <section className="bg-white rounded-[32px] border border-slate-100 shadow-sm overflow-hidden group/section">
                <div className="px-8 py-4 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">Residential Details</h3>
                  <MapPin className="w-3 h-3 text-slate-300 group-hover/section:text-primary transition-colors" />
                </div>
                <div className="p-8">
                  <BiodataRow 
                    label="Location" 
                    value={`${profile.address}, ${profile.city}-${profile.pincode}, ${profile.state || 'N/A'}`} 
                  />
                </div>
              </section>
            </div>

          </div>
        ) : (

          /* Keep Original Edit Form UX */
          <div className="px-6 py-8 space-y-6 bg-slate-50">
            {/* Photo Section */}
            <div className="flex flex-col items-center justify-center mb-8">
              <div className="relative group">
                <div className="w-32 h-32 rounded-[40px] bg-white border-4 border-white shadow-2xl overflow-hidden flex items-center justify-center">
                  {profile.profile_photo ? (
                    <img src={profile.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-12 h-12 text-slate-200" />
                  )}
                </div>
                <label className="absolute -bottom-2 -right-2 w-10 h-10 bg-primary text-white rounded-2xl flex items-center justify-center cursor-pointer shadow-xl hover:scale-110 transition-transform border-4 border-slate-50">
                  <Camera className="w-4 h-4" />
                  <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                </label>
              </div>
              <p className="mt-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Tap change photo</p>
            </div>

            {/* Form Fields */}
            <div className="space-y-4">
              <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Title</label>
                    <select 
                      value={profile.salutation_id || ''}
                      onChange={e => setProfile({ ...profile, salutation_id: e.target.value })}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                    >
                      <option value="">Select Title...</option>
                      {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>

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

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Gender</label>
                    <select 
                      value={profile.gender || ''}
                      onChange={e => setProfile({ ...profile, gender: e.target.value })}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                    >
                      <option value="">Select Gender...</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                    <input 
                      type="email" 
                      value={profile.email || ''}
                      onChange={e => setProfile({ ...profile, email: e.target.value })}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Birth Date</label>
                    <DatePicker
                      value={profile.dob ? new Date(profile.dob).toISOString().split('T')[0] : ''}
                      onChange={val => setProfile({ ...profile, dob: val })}
                      className="h-12"
                      placeholder="Select birth date"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Blood Group</label>
                    <select 
                      value={profile.blood_group_id || ''}
                      onChange={e => setProfile({ ...profile, blood_group_id: e.target.value })}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold"
                    >
                      <option value="">Select Blood Group...</option>
                      {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Full Address</label>
                    <textarea 
                      value={profile.address || ''}
                      onChange={e => setProfile({ ...profile, address: e.target.value })}
                      rows={3}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs font-bold italic resize-none"
                    />
                  </div>
                </div>
              </div>

              <Button 
                fullWidth 
                onClick={handleUpdate}
                loading={saving}
                className="h-16 text-[10px] font-black uppercase tracking-[0.4em] shadow-2xl shadow-primary/10 rounded-3xl"
              >
                Save Changes
              </Button>
            </div>
          </div>
        )}
      </div>
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function BiodataRow({ label, value, isHighlight, isMonospace, isItalic, icon: Icon }: { label: string, value: string, isHighlight?: boolean, isMonospace?: boolean, isItalic?: boolean, icon?: any }) {
  return (
    <div className="flex flex-col gap-1.5 group/row">
      <div className="flex items-center gap-2">
        {Icon && <Icon className="w-3 h-3 text-slate-300 group-hover/row:text-primary transition-colors" />}
        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{label}</span>
      </div>
      <div className="relative pl-5 before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-1 before:bg-slate-100 group-hover/row:before:bg-primary transition-colors">
        <span className={cn(
          "text-sm font-bold text-slate-700 leading-none",
          isHighlight && "text-primary font-black",
          isMonospace && "font-mono tracking-wider",
          isItalic && "italic text-slate-400 font-medium"
        )}>
          {value || '—'}
        </span>
      </div>
    </div>
  );
}
