import { ClipboardList, Upload, Phone, MessageCircle, MapPin, CheckCircle2, Smartphone, Building2, User, Activity, Clock, ShieldCheck, ArrowLeft, ArrowRight, Save, X, Pencil, ImageIcon, Search, UserCircle, Plus } from 'lucide-react';
import { Button, Checkbox } from '@/src/components/atoms/Components';
import { useState, useEffect, ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/src/lib/utils';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';

export default function CaregiverOnboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [caregiverType, setCaregiverType] = useState('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<'profile' | 'banner' | string>('profile');
  
  const [diagnosticTypes, setDiagnosticTypes] = useState<any[]>([]);
  const [allDiagnosticServices, setAllDiagnosticServices] = useState<any[]>([]);
  const [activeDiagnosticTypeIds, setActiveDiagnosticTypeIds] = useState<number[]>([]);

  const [formData, setFormData] = useState({
    category: '',
    name: '',
    lastName: '',
    salutationId: '',
    mobile: '',
    email: '',
    whatsapp: '',
    experience_years: '0',
    // Business Profile
    businessName: '',
    gstNumber: '',
    regNumber: '',
    regAuthority: '',
    nationalAccreditation: '',
    globalAccreditation: '',
    isoStandards: '',
    bannerPhoto: '',
    profilePhoto: '',
    medicalLicense: '',
    idEvidence: '',
    // Additional Data
    specialities: [] as number[],
    diagnosticServices: [] as number[],
    facilities: [] as number[],
    associatedDoctors: [] as number[],
    vehicles: [] as { registration_number: string, contact_number: string, vehicle_image: string, city: string }[],
    // Location
    address: '',
    pincode: '',
    city: '',
    district: '',
    state: 'Odisha',
    latitude: '',
    longitude: '',
    availability: [
      { day: 'Monday', slots: ['09:00-18:00'], active: true },
      { day: 'Tuesday', slots: ['09:00-18:00'], active: true },
      { day: 'Wednesday', slots: ['09:00-18:00'], active: true },
      { day: 'Thursday', slots: ['09:00-18:00'], active: true },
      { day: 'Friday', slots: ['09:00-18:00'], active: true },
      { day: 'Saturday', slots: ['09:00-18:00'], active: true },
      { day: 'Sunday', slots: [], active: false }
    ]
  });

  const [caregiverTypesMeta, setCaregiverTypesMeta] = useState<any[]>([]);
  const [facilitiesMeta, setFacilitiesMeta] = useState<any[]>([]);
  const [doctorsMeta, setDoctorsMeta] = useState<any[]>([]);
  const [doctorSearch, setDoctorSearch] = useState('');
  const [specialitiesMeta, setSpecialitiesMeta] = useState<any[]>([]);
  const [specialityTypesMeta, setSpecialityTypesMeta] = useState<any[]>([]);
  const [salutationsMeta, setSalutationsMeta] = useState<any[]>([]);
  const [citiesMeta, setCitiesMeta] = useState<any[]>([]);

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const isDiagCenter = caregiverType?.includes('Diagnostic');
  const isHospital = caregiverType?.includes('Hospital') || caregiverType?.includes('Clinic');
  const isDrugStore = caregiverType?.includes('Drug') || caregiverType?.includes('Pharmacy');
  const isAmbulance = caregiverType?.includes('Ambulance') || caregiverType?.includes('Mortuary');

  const doctorDisplayName = (doc: any) =>
    [doc?.salutation_name || 'Dr.', doc?.first_name, doc?.last_name].filter(Boolean).join(' ').trim();

  // Secondary title line: specialization, falling back to profession
  const doctorSubtitle = (doc: any) =>
    doc?.specializations || doc?.profession || 'Doctor';

  // Doctors already associated (only these are listed as cards)
  const associatedDoctorsList = formData.associatedDoctors
    .map(id => doctorsMeta.find(d => d.id === id))
    .filter(Boolean);

  // Search results exclude doctors already associated
  const searchResultsDoctors = (() => {
    const q = doctorSearch.trim().toLowerCase();
    if (!q) return [];
    return doctorsMeta.filter(doc => {
      if (formData.associatedDoctors.includes(doc.id)) return false;
      const name = `${doc.first_name || ''} ${doc.last_name || ''}`.toLowerCase();
      const specs = (doc.specializations || '').toLowerCase();
      const profession = (doc.profession || '').toLowerCase();
      return name.includes(q) || specs.includes(q) || profession.includes(q);
    });
  })();

  useEffect(() => {
    fetch('/api/caregiver-types').then(r => r.json()).then(res => {
      if (res.status === 'success') setCaregiverTypesMeta(res.data);
    });
    fetch('/api/specialities').then(r => r.json()).then(res => {
      if (res.status === 'success') setSpecialitiesMeta(res.data);
    });
    fetch('/api/salutations').then(r => r.json()).then(res => {
      if (res.status === 'success') setSalutationsMeta(res.data);
    });
    fetch('/api/speciality-types').then(r => r.json()).then(res => {
      if (res.status === 'success') setSpecialityTypesMeta(res.data);
    });
    fetch('/api/cities').then(r => r.json()).then(res => {
      if (res.status === 'success') setCitiesMeta(res.data);
    });
  }, []);

  useEffect(() => {
    if (isDiagCenter) {
      const fetchDiagMeta = async () => {
        try {
          const [t, s] = await Promise.all([
            fetch('/api/diagnostic-types').then(r => r.json()),
            fetch('/api/diagnostic-services').then(r => r.json())
          ]);
          if (t.status === 'success') setDiagnosticTypes(t.data);
          if (s.status === 'success') setAllDiagnosticServices(s.data);
        } catch (e) { console.error(e); }
      };
      fetchDiagMeta();
    }
    if (isHospital) {
      fetch('/api/hospital-facilities').then(r => r.json()).then(res => {
        if (res.status === 'success') setFacilitiesMeta(res.data);
      });
      fetch('/api/associatable-doctors').then(r => r.json()).then(res => {
        if (res.status === 'success') setDoctorsMeta(res.data);
      });
    }
  }, [caregiverType]);

  const steps = (() => {
    if (isHospital) return ['Category', 'POC Profile', 'Business Profile', 'Specialties', 'Facilities', 'Availability', 'Doctors Associated', 'Ready'];
    if (isDiagCenter) return ['Category', 'POC Profile', 'Business Profile', 'Services', 'Availability', 'Ready'];
    if (isDrugStore) return ['Category', 'POC Profile', 'Business Profile', 'Specialties', 'Availability', 'Ready'];
    if (isAmbulance) return ['Category', 'POC Profile', 'Business Profile', 'Vehicles', 'Ready'];
    return ['Category', 'POC Profile', 'Verification'];
  })();

  const totalSteps = steps.length;

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const buildPayload = () => {
        const typeId = caregiverTypesMeta.find(t => t.name === caregiverType)?.id;
        return {
          mobile: formData.mobile,
          caregiver_type_id: typeId,
          is_active: 1,
          profile: {
            salutation_id: formData.salutationId,
            first_name: formData.name,
            last_name: formData.lastName,
            email: formData.email,
            whatsapp: formData.whatsapp,
            business_name: formData.businessName,
            gst_number: formData.gstNumber,
            registration_number: formData.regNumber,
            registering_authority: formData.regAuthority,
            national_accreditation: formData.nationalAccreditation,
            global_accreditation: formData.globalAccreditation,
            iso_standards: formData.isoStandards,
            banner_photo: formData.bannerPhoto,
            profile_photo: formData.profilePhoto,
            medical_license: formData.medicalLicense,
            id_evidence: formData.idEvidence,
            experience_years: formData.experience_years,
            address: formData.address,
            pincode: formData.pincode,
            city: formData.city,
            district: formData.district,
            state: formData.state
          },
          specialities: formData.specialities,
          diagnostic_services: formData.diagnosticServices,
          facilities: formData.facilities,
          associated_doctors: formData.associatedDoctors,
          vehicles: formData.vehicles,
          availability: [{
            weekdays: formData.availability.filter(a => a.active).map(a => a.day).join(','),
            time_slots: formData.availability.filter(a => a.active).map(a => ({ day: a.day, slots: a.slots })),
            is_24_7: (formData as any).is_24_7 ? 1 : 0,
            special_attraction: (formData as any).special_attraction || '',
            booking_phone: (formData as any).booking_phone || '',
            booking_whatsapp: (formData as any).booking_whatsapp || '',
            booking_form_url: (formData as any).booking_form_url || '',
            pincode: formData.pincode,
            address: formData.address,
            city: formData.city,
            district: formData.district,
            state: formData.state,
            latitude: formData.latitude ? parseFloat(formData.latitude) : null,
            longitude: formData.longitude ? parseFloat(formData.longitude) : null
          }]
        };
      };

      const res = await fetch('/api/caregivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload())
      });
      const data = await res.json();
      if (data.status === 'success') {
        setStep(totalSteps);
      } else {
        setToast({ message: data.message || 'Submission failed.', type: 'error' });
      }
    } catch (e: any) {
      setToast({ message: e.message || 'An error occurred.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    if (loading) return;

    // Per-step validation
    const stepLabel = steps[step - 1];
    if (stepLabel === 'Category') {
      if (!caregiverType) {
        setToast({ message: 'Please select a provider category to continue.', type: 'error' });
        return;
      }
      if (formData.mobile.replace(/\D/g, '').length !== 10) {
        setToast({ message: 'Please enter a valid 10-digit mobile number.', type: 'error' });
        return;
      }
    }
    if (stepLabel === 'POC Profile' && !formData.name.trim()) {
      setToast({ message: 'Please enter your first name to continue.', type: 'error' });
      return;
    }
    if (stepLabel === 'Business Profile' && !formData.businessName.trim()) {
      setToast({ message: 'Please enter the business / facility name to continue.', type: 'error' });
      return;
    }
    if (stepLabel === 'Vehicles' && isAmbulance && formData.vehicles.length === 0) {
      setToast({ message: 'Please add at least one vehicle to continue.', type: 'error' });
      return;
    }

    if (step < totalSteps - 1) {
      setStep(step + 1);
    } else if (step === totalSteps - 1) {
      handleSubmit();
    }
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>, target: string = 'profile') => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type === 'application/pdf') {
        if (file.size > 5 * 1024 * 1024) {
          setToast({ message: 'File is too large. PDFs must be 5MB or less.', type: 'error' });
          e.target.value = '';
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = reader.result as string;
          setFormData(prev => {
            if (target === 'medical_license') return { ...prev, medicalLicense: base64 };
            if (target === 'id_evidence') return { ...prev, idEvidence: base64 };
            return prev;
          });
        };
        reader.readAsDataURL(file);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        setSelectedImage(reader.result as string);
        setCropTarget(target);
        setCropperOpen(true);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="p-6 pb-24 bg-white min-h-screen">
      <div className="flex items-center gap-4 mb-8">
        <button onClick={() => step > 1 ? handleBack() : navigate('/login')} className="p-2 hover:bg-slate-50 rounded-xl transition-colors">
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </button>
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tighter italic uppercase">Join Network</h1>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex gap-1">
              {steps.map((_, i) => (
                <div key={i} className={cn(
                  "h-1 rounded-full transition-all duration-500",
                  i + 1 === step ? "w-4 bg-primary" : "w-1 bg-slate-200"
                )} />
              ))}
            </div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none ml-2">Phase {step} of {totalSteps}: {steps[step-1]}</p>
          </div>
        </div>
      </div>

      {step === 1 && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Provider Category</label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Individual', value: 'Individual Caregiver' },
                  { label: 'Diagnostic Center', value: 'Diagnostic Center' },
                  { label: 'Hospital', value: 'Hospital / Nursing Home / Clinic' },
                  { label: 'Drug Store', value: 'Drug Store' },
                  { label: 'Ambulance', value: 'Ambulance' },
                  { label: 'Mortuary Van', value: 'Mortuary Van' }
                ].map(cat => (
                  <button
                    key={cat.value}
                    onClick={() => {
                      setCaregiverType(cat.value);
                      setFormData({ ...formData, category: cat.value });
                    }}
                    className={cn(
                      "p-4 rounded-2xl border-2 text-left transition-all duration-300",
                      caregiverType === cat.value 
                      ? "bg-slate-900 border-slate-900 text-white shadow-xl scale-[1.02]" 
                      : "bg-white border-slate-100 text-slate-400 hover:border-slate-200"
                    )}
                  >
                    <span className="text-[10px] font-black uppercase tracking-widest">{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>
            
            {caregiverType && (
              <div className="space-y-6 animate-in zoom-in-95 duration-300">
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                    {isDiagCenter ? 'Contact Mobile (For Verification)' : 'Official Mobile Number'}
                  </label>
                  <div className="relative group">
                    <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                      <span className="text-xs font-black text-slate-500">+91</span>
                    </div>
                    <input 
                      type="tel" 
                      maxLength={10} minLength={10} pattern="\d{10}"
                      value={formData.mobile}
                      onChange={e => setFormData({ ...formData, mobile: e.target.value.replace(/\D/g, '').substring(0, 10) })}
                      placeholder="10 digit mobile" 
                      className="w-full h-16 bg-white border border-slate-200 rounded-2xl pl-20 pr-4 text-sm font-bold tracking-tight focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
                    />
                  </div>
                </div>

                <Button fullWidth onClick={handleNext} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black shadow-2xl shadow-primary/20">
                  Verify & Proceed <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <User className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">POC Profile</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Point of Contact Credentials</p>
          </div>

          <div className="space-y-6">
            <div className="p-6 bg-slate-50 rounded-[32px] border border-slate-100 flex items-center gap-6">
              <div className="relative group">
                <div className="w-20 h-20 rounded-full bg-white border-2 border-dashed border-slate-200 overflow-hidden flex items-center justify-center shadow-inner group-hover:border-primary/30 transition-all">
                  {formData.profilePhoto ? (
                    <img src={formData.profilePhoto} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-8 h-8 text-slate-200" />
                  )}
                </div>
                <label className="absolute -bottom-1 -right-1 w-8 h-8 bg-white text-slate-900 rounded-lg flex items-center justify-center shadow-lg border border-slate-100 cursor-pointer hover:bg-primary hover:text-white transition-all scale-90 group-hover:scale-100">
                  <Pencil className="w-4 h-4" />
                  <input type="file" className="hidden" accept="image/*" onChange={(e) => handleImageSelect(e, 'profile')} />
                </label>
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-900 italic">Avatar</h4>
                <p className="text-[8px] text-slate-400 font-bold leading-relaxed">Official photograph for identifier.</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {salutationsMeta.map(sal => (
                <button
                  key={sal.id}
                  onClick={() => setFormData({ ...formData, salutationId: sal.id })}
                  className={cn(
                    "py-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all",
                    formData.salutationId === sal.id ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-100 text-slate-400 hover:border-slate-200"
                  )}
                >
                  {sal.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">First Name</label>
                <input 
                  type="text" 
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="First Name" 
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-6 text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Last Name</label>
                <input 
                  type="text" 
                  value={formData.lastName}
                  onChange={e => setFormData({ ...formData, lastName: e.target.value })}
                  placeholder="Last Name" 
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-6 text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Email (Official)</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                <input 
                  type="email" 
                  pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  placeholder="contact@nexus.com" 
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-4 text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">WhatsApp (Optional)</label>
              <div className="relative">
                <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                  <span className="text-xs font-black text-success">+91</span>
                </div>
                <input 
                  type="tel" 
                  maxLength={10} minLength={10} pattern="\d{10}"
                  value={formData.whatsapp}
                  onChange={e => setFormData({ ...formData, whatsapp: e.target.value.replace(/\D/g, '').substring(0, 10) })}
                  placeholder="WhatsApp Number" 
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-20 pr-4 text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
                />
              </div>
            </div>

            <div className="pt-4">
              <Button fullWidth onClick={handleNext} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black">
                Registry Credentials <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Step: Business Profile (Generalized) */}
      {steps[step-1] === 'Business Profile' && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Building2 className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Business Profile</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">{caregiverType} Credentials</p>
          </div>

          <div className="space-y-6">
            <div className="p-6 bg-slate-50 rounded-[32px] border border-slate-100 flex items-center gap-6">
              <div className="relative group">
                <div className="w-32 h-16 rounded-xl bg-white border-2 border-dashed border-slate-200 overflow-hidden flex items-center justify-center shadow-inner group-hover:border-primary/30 transition-all">
                  {formData.bannerPhoto ? (
                    <img src={formData.bannerPhoto} alt="Banner" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center opacity-30">
                      <Upload className="w-6 h-6 mx-auto" />
                    </div>
                  )}
                </div>
                <label className="absolute -bottom-2 -right-2 w-8 h-8 bg-white text-slate-900 rounded-lg flex items-center justify-center shadow-lg border border-slate-100 cursor-pointer hover:bg-primary hover:text-white transition-all scale-90 group-hover:scale-100">
                  <Pencil className="w-4 h-4" />
                  <input 
                    type="file" 
                    className="hidden" 
                    accept="image/*" 
                    onChange={(e) => handleImageSelect(e, 'banner')} 
                  />
                </label>
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-900 italic">Official Banner</h4>
                <p className="text-[8px] text-slate-400 font-bold leading-relaxed">Landscape photo recommended for mobile showcase.</p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Business Name</label>
              <input 
                type="text" 
                value={formData.businessName}
                onChange={e => setFormData({ ...formData, businessName: e.target.value })}
                placeholder="Official Registration Name" 
                className="w-full h-16 bg-white border border-slate-200 rounded-2xl px-6 text-sm font-bold tracking-tight focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Reg. Number</label>
                <input 
                  type="text" 
                  value={formData.regNumber}
                  onChange={e => setFormData({ ...formData, regNumber: e.target.value })}
                  placeholder="Govt. License ID" 
                  className="w-full h-16 bg-white border border-slate-200 rounded-2xl px-6 text-sm font-bold tracking-tight focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Reg. Authority</label>
                <input 
                  type="text" 
                  value={formData.regAuthority}
                  onChange={e => setFormData({ ...formData, regAuthority: e.target.value })}
                  placeholder="e.g. CDMO, DMET" 
                  className="w-full h-16 bg-white border border-slate-200 rounded-2xl px-6 text-sm font-bold tracking-tight focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">GST Number</label>
              <input 
                type="text" 
                maxLength={15}
                pattern="^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$"
                value={formData.gstNumber}
                onChange={e => setFormData({ ...formData, gstNumber: e.target.value.toUpperCase() })}
                placeholder="15-digit GSTIN (Optional)" 
                title="Please enter a valid 15-digit GSTIN"
                className="w-full h-16 bg-white border border-slate-200 rounded-2xl px-6 text-sm font-bold tracking-tight focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm uppercase placeholder:normal-case"
              />
            </div>

            <div className="space-y-4">
              <h4 className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] ml-1">Accreditations</h4>
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">National (NABH/NABL)</label>
                  <input 
                    type="text" 
                    value={formData.nationalAccreditation}
                    onChange={e => setFormData({ ...formData, nationalAccreditation: e.target.value })}
                    placeholder="Entry level / Full" 
                    className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Global (JCI/Others)</label>
                  <input 
                    type="text" 
                    value={formData.globalAccreditation}
                    onChange={e => setFormData({ ...formData, globalAccreditation: e.target.value })}
                    placeholder="Global certifications" 
                    className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">ISO Standards</label>
                  <input 
                    type="text" 
                    value={formData.isoStandards}
                    onChange={e => setFormData({ ...formData, isoStandards: e.target.value })}
                    placeholder="e.g. 9001:2015" 
                    className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                </div>
              </div>
            </div>

            <Button fullWidth onClick={handleNext} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black">
              Next Step <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Diagnostic Services */}
      {steps[step-1] === 'Services' && isDiagCenter && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Activity className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Service Catalog</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Select tests provided</p>
          </div>

          <div className="space-y-6">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2">
                {diagnosticTypes.map(type => (
                  <button
                    key={type.id}
                    onClick={() => {
                      if (activeDiagnosticTypeIds.includes(type.id)) {
                        setActiveDiagnosticTypeIds(activeDiagnosticTypeIds.filter(id => id !== type.id));
                      } else {
                        setActiveDiagnosticTypeIds([...activeDiagnosticTypeIds, type.id]);
                      }
                    }}
                    className={cn(
                      "p-3 rounded-xl border-2 text-[10px] font-black uppercase tracking-widest transition-all",
                      activeDiagnosticTypeIds.includes(type.id)
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-white border-slate-100 text-slate-400"
                    )}
                  >
                    {type.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              {activeDiagnosticTypeIds.map(typeId => {
                const categoryServices = allDiagnosticServices.filter(s => s.diagnostic_type_id === typeId);
                return (
                  <div key={typeId} className="space-y-3">
                    <h4 className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                      {diagnosticTypes.find(t => t.id === typeId)?.name}
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {categoryServices.map(service => {
                        const isSelected = formData.diagnosticServices.includes(service.id);
                        return (
                          <button
                            key={service.id}
                            onClick={() => {
                              const current = formData.diagnosticServices;
                              if (isSelected) {
                                setFormData({ ...formData, diagnosticServices: current.filter(id => id !== service.id) });
                              } else {
                                setFormData({ ...formData, diagnosticServices: [...current, service.id] });
                              }
                            }}
                            className={cn(
                              "px-4 py-2 rounded-xl text-[9px] font-bold uppercase tracking-wider transition-all",
                              isSelected
                                ? "bg-slate-900 text-white"
                                : "bg-slate-50 text-slate-400 hover:bg-slate-100"
                            )}
                          >
                            {service.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <Button fullWidth onClick={handleNext} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black">
              Location & Presence <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Specialties (Hospital, Drug Store, Individual) */}
      {steps[step-1] === 'Specialties' && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500 pb-12">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Activity className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Specialties</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Select areas of expertise</p>
          </div>

          <div className="space-y-8">
            {specialityTypesMeta.map(type => {
              const typeSpecs = specialitiesMeta.filter(s => s.speciality_type_id === type.id);
              if (typeSpecs.length === 0) return null;
              
              return (
                <div key={type.id} className="space-y-4">
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] flex items-center gap-2 mb-4">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                    {type.name}
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {typeSpecs.map(spec => {
                      const isSelected = formData.specialities.includes(spec.id);
                      return (
                        <button
                          key={spec.id}
                          onClick={() => {
                            const current = formData.specialities;
                            if (isSelected) {
                              setFormData({ ...formData, specialities: current.filter(id => id !== spec.id) });
                            } else {
                              setFormData({ ...formData, specialities: [...current, spec.id] });
                            }
                          }}
                          className={cn(
                            "px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border-2",
                            isSelected
                              ? "bg-slate-900 border-slate-900 text-white shadow-md scale-[1.02]"
                              : "bg-white border-slate-50 text-slate-400 hover:border-slate-100"
                          )}
                        >
                          {spec.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {specialityTypesMeta.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {specialitiesMeta.map(spec => {
                  const isSelected = formData.specialities.includes(spec.id);
                  return (
                    <button
                      key={spec.id}
                      onClick={() => {
                        const current = formData.specialities;
                        if (isSelected) {
                          setFormData({ ...formData, specialities: current.filter(id => id !== spec.id) });
                        } else {
                          setFormData({ ...formData, specialities: [...current, spec.id] });
                        }
                      }}
                      className={cn(
                        "px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border-2",
                        isSelected
                          ? "bg-slate-900 border-slate-900 text-white shadow-md scale-[1.02]"
                          : "bg-white border-slate-50 text-slate-400 hover:border-slate-100"
                      )}
                    >
                      {spec.name}
                    </button>
                  );
                })}
              </div>
            )}
            
            <Button fullWidth onClick={handleNext} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black mt-8">
              Proceed to Facilities <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Facilities (Hospital) */}
      {steps[step-1] === 'Facilities' && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Building2 className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Facilities</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Available medical infrastructure</p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {facilitiesMeta.map(fac => {
                const isSelected = formData.facilities.includes(fac.id);
                return (
                  <button
                    key={fac.id}
                    onClick={() => {
                      const current = formData.facilities;
                      if (isSelected) {
                        setFormData({ ...formData, facilities: current.filter(id => id !== fac.id) });
                      } else {
                        setFormData({ ...formData, facilities: [...current, fac.id] });
                      }
                    }}
                    className={cn(
                      "p-3 rounded-xl border-2 text-[10px] font-black uppercase tracking-widest transition-all",
                      isSelected
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-white border-slate-100 text-slate-400"
                    )}
                  >
                    {fac.name}
                  </button>
                );
              })}
            </div>
            <Button fullWidth onClick={handleNext} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black">
              Next Step <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Associated Doctors (Hospital) */}
      {steps[step-1] === 'Doctors Associated' && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <User className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Doctors Associated</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Search and associate doctors to your facility</p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Search doctors to associate</label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  placeholder="Search by doctor name or specialization..."
                  value={doctorSearch}
                  onChange={e => setDoctorSearch(e.target.value)}
                  className="w-full bg-white border border-slate-200 focus:outline-primary/50 shadow-sm rounded-xl pl-11 pr-4 py-4 text-xs font-bold"
                />
              </div>
              {doctorSearch.trim() !== '' && (
                <div className="mt-3 space-y-2 max-h-[260px] overflow-y-auto pr-1 custom-scrollbar">
                  {searchResultsDoctors.length === 0 && (
                    <div className="p-6 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">No doctors match your search</p>
                    </div>
                  )}
                  {searchResultsDoctors.map(doc => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        const current = formData.associatedDoctors;
                        if (!current.includes(doc.id)) {
                          setFormData({ ...formData, associatedDoctors: [...current, doc.id] });
                        }
                        setDoctorSearch('');
                      }}
                      className="w-full p-4 rounded-2xl border-2 border-slate-100 bg-white hover:border-primary/40 transition-all flex items-center gap-4 text-left group"
                    >
                      <div className="w-11 h-11 rounded-full overflow-hidden bg-slate-100 flex-shrink-0">
                        {doc.profile_photo ? (
                          <img src={doc.profile_photo} alt={doctorDisplayName(doc)} className="w-full h-full object-cover" />
                        ) : (
                          <UserCircle className="w-full h-full p-1.5 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black uppercase italic tracking-tight truncate text-slate-800">{doctorDisplayName(doc)}</p>
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 truncate">
                          {doctorSubtitle(doc)}
                        </p>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white flex items-center justify-center flex-shrink-0 transition-all">
                        <Plus className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">
                Associated Doctors {associatedDoctorsList.length > 0 && `(${associatedDoctorsList.length})`}
              </label>
              {associatedDoctorsList.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">No doctors associated yet. Search above to associate a doctor.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                  {associatedDoctorsList.map(doc => (
                    <div
                      key={doc.id}
                      className="w-full p-4 rounded-xl border-2 border-primary bg-primary text-white shadow-lg transition-all flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full overflow-hidden bg-white/20 flex-shrink-0">
                          {doc.profile_photo ? (
                            <img src={doc.profile_photo} alt={doctorDisplayName(doc)} className="w-full h-full object-cover" />
                          ) : (
                            <UserCircle className="w-full h-full p-1.5 text-white/70" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black uppercase italic tracking-tight truncate">{doctorDisplayName(doc)}</p>
                          <p className="text-[9px] font-bold text-white/70 uppercase tracking-widest truncate">
                            {doctorSubtitle(doc)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        title="De-associate doctor"
                        onClick={() => {
                          const current = formData.associatedDoctors;
                          setFormData({ ...formData, associatedDoctors: current.filter(id => id !== doc.id) });
                        }}
                        className="w-8 h-8 rounded-full bg-white/15 hover:bg-red-500 text-white flex items-center justify-center flex-shrink-0 transition-all"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <Button fullWidth onClick={handleNext} loading={loading} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black mt-4">
              Review Application <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Vehicles (Ambulance/Mortuary) */}
      {steps[step-1] === 'Vehicles' && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Activity className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Vehicles Fleet</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Manage your transport units</p>
          </div>

          <div className="space-y-6">
            <div className="space-y-4">
              {formData.vehicles.map((v, idx) => (
                <div key={idx} className="p-6 bg-slate-50 rounded-[32px] border border-slate-100 space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-900 italic">Unit #{idx + 1}</h4>
                    <button onClick={() => {
                      const next = formData.vehicles.filter((_, i) => i !== idx);
                      setFormData({ ...formData, vehicles: next });
                    }} className="text-danger p-1"><X className="w-4 h-4" /></button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="text-[9px] font-black uppercase text-slate-500 ml-1 tracking-widest">Reg No <span className="text-emergency">*</span></span>
                      <input 
                        placeholder="WB 01 ..."
                        value={v.registration_number}
                        onChange={e => {
                          const next = [...formData.vehicles];
                          next[idx].registration_number = e.target.value.toUpperCase();
                          setFormData({ ...formData, vehicles: next });
                        }}
                        className="w-full bg-white border border-slate-200 focus:outline-primary/50 shadow-sm rounded-xl px-4 py-3 text-xs font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] font-black uppercase text-slate-500 ml-1 tracking-widest">Contact <span className="text-emergency">*</span></span>
                      <input 
                        placeholder="Driver / Helo Contact"
                        value={v.contact_number}
                        onChange={e => {
                          const next = [...formData.vehicles];
                          next[idx].contact_number = e.target.value;
                          setFormData({ ...formData, vehicles: next });
                        }}
                        className="w-full bg-white border border-slate-200 focus:outline-primary/50 shadow-sm rounded-xl px-4 py-3 text-xs font-bold"
                      />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div className="space-y-1">
                      <span className="text-[9px] font-black uppercase text-slate-500 ml-1 tracking-widest">City operation</span>
                      <select
                        value={v.city}
                        onChange={e => {
                          const next = [...formData.vehicles];
                          next[idx].city = e.target.value;
                          setFormData({ ...formData, vehicles: next });
                        }}
                        className="w-full h-[42px] bg-white border border-slate-200 focus:outline-primary/50 shadow-sm rounded-xl px-4 text-xs font-bold"
                      >
                        <option value="">Select City</option>
                        {citiesMeta.map(c => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[9px] font-black uppercase text-slate-500 ml-1 tracking-widest">Image</span>
                      <div className="flex gap-2 items-center">
                        {v.vehicle_image ? (
                          <img src={v.vehicle_image} alt="" className="w-10 h-10 object-cover rounded-lg shadow border" />
                        ) : (
                          <div className="w-10 h-10 border border-slate-200 bg-white rounded-lg flex items-center justify-center opacity-50">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                        <label className="flex-1 h-[42px] flex items-center justify-center bg-slate-200 hover:bg-slate-300 transition-colors text-slate-700 cursor-pointer rounded-xl text-[10px] font-black uppercase tracking-widest">
                          Upload
                          <input type="file" className="hidden" accept="image/*" onChange={e => handleImageSelect(e, `vehicle_${idx}`)} />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button 
              onClick={() => {
                setFormData({ 
                  ...formData, 
                  vehicles: [...formData.vehicles, { registration_number: '', contact_number: '', vehicle_image: '', city: '' }] 
                });
              }}
              className="w-full h-14 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl flex items-center justify-center gap-2 text-slate-400 hover:bg-slate-100 transition-all font-bold text-xs uppercase tracking-widest"
            >
              Add Vehicle Unit +
            </button>

            <Button fullWidth onClick={handleNext} loading={loading} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black">
              Operating Schedule <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Availability Selection */}
      {steps[step-1] === 'Availability' && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500 pb-12">
          <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Clock className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Availability</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Operating hours & Contact</p>
          </div>

          <div className="space-y-8">
            <div className="space-y-4">
              <h4 className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] ml-1">Location Contact</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <span className="text-[8px] font-black text-slate-400 uppercase ml-1">Booking Phone</span>
                  <input 
                    placeholder="+91..."
                    value={(formData as any).booking_phone || ''}
                    onChange={e => setFormData({ ...formData, booking_phone: e.target.value } as any)}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-4 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[8px] font-black text-slate-400 uppercase ml-1">WhatsApp</span>
                  <input 
                    placeholder="+91..."
                    value={(formData as any).booking_whatsapp || ''}
                    onChange={e => setFormData({ ...formData, booking_whatsapp: e.target.value } as any)}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-4 text-xs font-bold"
                  />
                </div>
              </div>
              
              <div className="space-y-1">
                <span className="text-[8px] font-black text-slate-400 uppercase ml-1">Online Booking URL (Optional)</span>
                <input 
                  placeholder="https://..."
                  value={(formData as any).booking_form_url || ''}
                  onChange={e => setFormData({ ...formData, booking_form_url: e.target.value } as any)}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-4 text-xs font-bold"
                />
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] ml-1">Operating Hours</h4>
              <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <Checkbox
                  size="md"
                  checked={!!(formData as any).is_24_7}
                  onChange={(checked) => setFormData({ ...formData, is_24_7: checked } as any)}
                  aria-label="Available 24/7"
                />
                <span className="text-[10px] font-black text-slate-900 uppercase tracking-widest italic">Available 24/7 (Emergency Ready)</span>
              </div>

              {!((formData as any).is_24_7) && (
                <div className="space-y-3 bg-slate-50/50 p-2 rounded-2xl border border-slate-100">
                  {formData.availability.map((item: any, idx: number) => (
                    <div key={item.day} className="flex items-center justify-between p-3 bg-white rounded-xl shadow-sm border border-slate-100">
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={!!item.active}
                          onChange={(checked) => {
                            const next = [...formData.availability];
                            next[idx].active = checked;
                            setFormData({ ...formData, availability: next });
                          }}
                          aria-label={`Toggle ${item.day}`}
                        />
                        <span className="text-[10px] font-black text-slate-700 uppercase tracking-tight">{item.day}</span>
                      </div>
                      {item.active && (
                        <input 
                          type="text" 
                          value={(item.slots || []).join(', ')}
                          placeholder="09:00-21:00"
                          onChange={e => {
                            const next = [...formData.availability];
                            next[idx].slots = e.target.value.split(',').map(s => s.trim());
                            setFormData({ ...formData, availability: next });
                          }}
                          className="bg-slate-50 border-none rounded-lg px-3 py-1 text-[10px] font-bold w-32 text-right"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h4 className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] ml-1">Location Details</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <input 
                  type="text"
                  maxLength={6} minLength={6} pattern="\d{6}"
                  placeholder="Pincode"
                  value={formData.pincode}
                  onChange={async e => {
                    const pin = e.target.value.replace(/\D/g, '').substring(0, 6);
                    setFormData({ ...formData, pincode: pin });
                    if (pin.length === 6) {
                      try {
                        const res = await fetch(`/api/pincodes/${pin}`);
                        const json = await res.json();
                        // New API returns { status, data: { city, district, state } }; older builds returned an array.
                        const entry = Array.isArray(json?.data) ? json.data[0] : json?.data;
                        if (json.status === 'success' && entry?.city) {
                          setFormData(prev => ({
                            ...prev,
                            pincode: pin,
                            city: entry.city,
                            district: entry.district,
                            state: entry.state
                          }));
                        }
                      } catch (err) {}
                    }
                  }}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-4 text-xs font-bold tracking-widest text-left"
                />
                <input 
                  placeholder="City"
                  readOnly
                  value={formData.city}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-xs font-bold text-slate-500 cursor-not-allowed uppercase"
                />
                <input 
                  placeholder="District"
                  readOnly
                  value={formData.district}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-xs font-bold text-slate-500 cursor-not-allowed uppercase"
                />
                <input 
                  placeholder="State/Province"
                  readOnly
                  value={formData.state}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-xs font-bold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>
              <textarea 
                placeholder="Hospital/Clinic Full Address"
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                className="w-full bg-white border border-slate-200 rounded-2xl p-4 text-xs font-bold resize-none"
                rows={3}
              />
              <div className="pt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h5 className="font-black text-slate-900 text-sm italic">Exact Location Marker</h5>
                  <button
                    type="button"
                    onClick={() => {
                      if ('geolocation' in navigator) {
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            setFormData({
                              ...formData,
                              latitude: pos.coords.latitude.toString(),
                              longitude: pos.coords.longitude.toString()
                            });
                          },
                          (err) => {
                            console.error("Geolocation error:", err);
                            setToast({ message: 'Unable to retrieve your location. Check browser permissions.', type: 'error' });
                          },
                          { timeout: 10000, enableHighAccuracy: true }
                        );
                      } else {
                        setToast({ message: 'Geolocation is not supported by your browser.', type: 'error' });
                      }
                    }}
                    className="flex items-center gap-2 bg-primary/10 text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" /> Capture Geoloc Coordinate
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <input 
                    type="number" step="any" placeholder="Latitude" 
                    value={formData.latitude} 
                    onChange={e => setFormData({ ...formData, latitude: e.target.value })}
                    className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold focus:bg-white"
                  />
                  <input 
                    type="number" step="any" placeholder="Longitude" 
                    value={formData.longitude} 
                    onChange={e => setFormData({ ...formData, longitude: e.target.value })}
                    className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold focus:bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em] ml-1">Special Attraction/Notice</label>
              <textarea 
                placeholder="Mention any unique facility, tie-ups, or insurance coverage..."
                value={(formData as any).special_attraction || ''}
                onChange={e => setFormData({ ...formData, special_attraction: e.target.value } as any)}
                className="w-full bg-white border border-slate-200 rounded-2xl p-4 text-xs font-bold resize-none"
                rows={3}
              />
            </div>

            <Button fullWidth onClick={handleNext} loading={loading} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black mt-4 shadow-xl shadow-primary/20">
              Proceed to Doctor Assignment <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 3 (Individual): Documentation */}
      {steps[step-1] === 'Verification' && !isDiagCenter && !isHospital && !isDrugStore && !isAmbulance && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
           <div className="bg-slate-900 p-8 rounded-[40px] text-white relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <ClipboardList className="w-20 h-20" />
            </div>
            <h3 className="text-2xl font-black italic tracking-tighter uppercase mb-2">Documentation</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Medical Licensing & ID Evidence</p>
          </div>

          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4">
              <label 
                className={cn(
                  "p-8 border-2 border-dashed rounded-[40px] flex flex-col items-center justify-center text-center transition-all cursor-pointer bg-slate-50/50",
                  formData.medicalLicense ? "border-success bg-success/5" : "border-slate-200 hover:border-primary/50"
                )}
              >
                <input type="file" className="hidden" accept="image/*,application/pdf" onChange={(e) => handleImageSelect(e, 'medical_license')} />
                {formData.medicalLicense ? (
                  <>
                    <CheckCircle2 className="w-10 h-10 text-success mb-4" />
                    <h4 className="text-sm font-black uppercase tracking-tight italic mb-1 text-success">License Attached</h4>
                    <p className="text-[9px] font-bold text-success/60 uppercase tracking-widest">Document ready for verification</p>
                  </>
                ) : (
                  <>
                    <Upload className="w-10 h-10 text-slate-300 mb-4" />
                    <h4 className="text-sm font-black uppercase tracking-tight italic mb-1">Medical License</h4>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">PDF or High-Res Image (Max 5MB)</p>
                  </>
                )}
              </label>

              <label 
                className={cn(
                  "p-8 border-2 border-dashed rounded-[40px] flex flex-col items-center justify-center text-center transition-all cursor-pointer bg-slate-50/50",
                  formData.idEvidence ? "border-success bg-success/5" : "border-slate-200 hover:border-primary/50"
                )}
              >
                <input type="file" className="hidden" accept="image/*,application/pdf" onChange={(e) => handleImageSelect(e, 'id_evidence')} />
                {formData.idEvidence ? (
                  <>
                    <ShieldCheck className="w-10 h-10 text-success mb-4" />
                    <h4 className="text-sm font-black uppercase tracking-tight italic mb-1 text-success">ID Attached</h4>
                    <p className="text-[9px] font-bold text-success/60 uppercase tracking-widest">Identity proof uploaded</p>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-10 h-10 text-slate-300 mb-4" />
                    <h4 className="text-sm font-black uppercase tracking-tight italic mb-1">Identity Evidence</h4>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Aadhar / Passport / Driving License</p>
                  </>
                )}
              </label>
            </div>

            <Button fullWidth onClick={handleNext} loading={loading} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black">
              Finalize Registration <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {step === totalSteps && (
        <div className="space-y-12 animate-in fade-in zoom-in-95 duration-700">
           <div className="text-center py-12 relative">
             <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-success/5 rounded-full blur-3xl" />
             <div className="w-32 h-32 bg-success/20 rounded-[40px] flex items-center justify-center mx-auto mb-10 rotate-12 relative z-10">
                <CheckCircle2 className="w-16 h-16 text-success fill-success/10 -rotate-12" />
             </div>
             <h2 className="text-3xl font-black italic tracking-tighter text-slate-900 mb-4 uppercase">Verification Active</h2>
             <p className="text-sm font-bold text-slate-500 leading-relaxed px-8">
               Your credentials are being authenticated against the Medical Council Registry. 
               You will receive a notification within <span className="text-slate-900 font-black">24-48 hours</span>.
             </p>
           </div>
           
           <div className="space-y-4">
             <div className="flex items-center gap-6 bg-slate-900 p-8 rounded-[40px] text-white">
               <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center border border-white/10">
                 <ShieldCheck className="w-7 h-7 text-primary" />
               </div>
               <div>
                 <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-1">Status Protocol</p>
                 <p className="text-lg font-black italic tracking-tighter uppercase">Syncing Ledger</p>
               </div>
             </div>
           </div>

           <Button fullWidth onClick={() => navigate('/')} className="h-16 rounded-[24px] uppercase tracking-[0.2em] font-black bg-slate-100 text-slate-900 ring-0 hover:bg-slate-200">
             Back to Dashboard
           </Button>
        </div>
      )}

      {cropperOpen && selectedImage && (
        <ImageCropperModal 
          image={selectedImage}
          aspectRatio={cropTarget === 'banner' ? 1200/500 : 1}
          outputSize={cropTarget === 'banner' ? { width: 1200, height: 500 } : { width: 512, height: 512 }}
          onCropComplete={base64 => {
            if (cropTarget === 'banner') {
              setFormData(prev => ({ ...prev, bannerPhoto: base64 }));
            } else if (cropTarget === 'profile') {
              setFormData(prev => ({ ...prev, profilePhoto: base64 }));
            } else if (cropTarget.startsWith('vehicle_')) {
              const idx = parseInt(cropTarget.split('_')[1]);
              setFormData(prev => {
                const next = [...prev.vehicles];
                next[idx].vehicle_image = base64;
                return { ...prev, vehicles: next };
              });
            }
            setCropperOpen(false);
          }}
          onCancel={() => setCropperOpen(false)}
        />
      )}
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

const Mail = (props: any) => (
  <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
);
