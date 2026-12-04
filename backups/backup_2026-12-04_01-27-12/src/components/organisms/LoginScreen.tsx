import { useState, FormEvent, ChangeEvent, useEffect } from 'react';
import { auth } from '@/src/lib/firebase';
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from 'firebase/auth';
import { Button } from '@/src/components/atoms/Components';
import { Phone, CheckCircle2, ArrowRight, Users, Stethoscope, MapPin, UserCircle, Pencil, ShieldCheck, Calendar, HeartPulse, Activity, Microscope, Pill, Building2, Truck, Skull } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { cn } from '@/src/lib/utils';
import { useOrg } from '@/src/contexts/OrgContext';

const EXPERIENCE_OPTIONS = [
  "Below 1 year",
  "1+ years",
  "2+ years",
  "5+ years",
  "10+ years",
  "15+ years",
  "20+ years"
];

export default function LoginScreen() {
  const { settings } = useOrg();
  const [view, setView] = useState<'LOGIN' | 'REGISTRY_TYPE' | 'BENEFICIARY_VERIFY' | 'BENEFICIARY_OTP' | 'BENEFICIARY_FORM' | 'CAREGIVER_VERIFY' | 'CAREGIVER_OTP' | 'CAREGIVER_TYPE_SELECTION' | 'CAREGIVER_PROFILE_TYPE' | 'CAREGIVER_INDIVIDUAL_FORM' | 'CAREGIVER_BUSINESS_FORM'>('LOGIN');
  const [registryType, setRegistryType] = useState<'BENEFICIARY' | 'CAREGIVER' | null>(null);
  const [caregiverProfileType, setCaregiverProfileType] = useState<'INDIVIDUAL' | 'BUSINESS' | null>(null);
  
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [testMode, setTestMode] = useState(false);
  const [existingUser, setExistingUser] = useState<{id: any, type: string} | null>(null);
  const [cropperConfig, setCropperConfig] = useState<{
    show: boolean;
    image: string | null;
    field: 'profile_photo' | 'logo' | '';
    type: 'BENEFICIARY' | 'CAREGIVER' | '';
  }>({ show: false, image: null, field: '', type: '' });
  const navigate = useNavigate();

  useEffect(() => {
    if (settings?.test_mode) {
      setTestMode(true);
    }
  }, [settings]);

  // Masters
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [caregiverTypes, setCaregiverTypes] = useState<any[]>([]);
  const [qualifications, setQualifications] = useState<any[]>([]);
  const [specialityTypes, setSpecialityTypes] = useState<any[]>([]);
  const [allSpecialities, setAllSpecialities] = useState<any[]>([]);

  // Beneficiary Form State
  const [formData, setFormData] = useState({
    salutation_id: '',
    first_name: '',
    last_name: '',
    gender: '',
    mobile: '', 
    email: '',
    dob: '',
    blood_group_id: '',
    pincode: '',
    address: '',
    city: '',
    district: '',
    state: '',
    profile_photo: ''
  });

  // Caregiver Form State
  const [caregiverData, setCaregiverData] = useState({
    caregiver_type_id: '',
    salutation_id: '',
    first_name: '',
    last_name: '',
    business_name: '',
    email: '',
    dob: '',
    gender: 'Male',
    blood_group_id: '',
    pincode: '',
    address: '',
    city: '',
    district: '',
    state: '',
    latitude: '',
    longitude: '',
    profession: '',
    qualification_id: '',
    experience_years: '',
    registration_number: '',
    license_number: '',
    profile_photo: '',
    logo: '',
    speciality_type_ids: [] as number[],
    speciality_ids: [] as number[],
    availability: [
      { day: 'Monday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
      { day: 'Tuesday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
      { day: 'Wednesday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
      { day: 'Thursday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
      { day: 'Friday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
      { day: 'Saturday', slots: ['09:00-13:00', '16:00-20:00'], active: true },
      { day: 'Sunday', slots: [], active: false }
    ] as any[]
  });

  const setupRecaptcha = () => {
    if (!(window as any).recaptchaVerifier) {
      (window as any).recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        'size': 'invisible',
      });
    }
  };

  const onSignInSubmit = async (targetView: typeof view) => {
    setLoading(true);
    setError('');

    if (testMode) {
      setConfirmationResult({
        confirm: async (code: string) => {
          if (code === '111111') {
             return { user: { phoneNumber } };
          }
          throw new Error('Invalid test OTP');
        }
      } as any);
      setView(targetView);
      setLoading(false);
      return;
    }

    setupRecaptcha();
    const appVerifier = (window as any).recaptchaVerifier;

    try {
      const formattedNumber = phoneNumber.startsWith('+') ? phoneNumber : `+91${phoneNumber}`;
      const result = await signInWithPhoneNumber(auth, formattedNumber, appVerifier);
      setConfirmationResult(result);
      setView(targetView);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const fetchMasters = async () => {
    const [sRes, bRes, cRes, qRes, stRes, spRes] = await Promise.all([
      fetch('/api/salutations'),
      fetch('/api/blood-groups'),
      fetch('/api/caregiver-types'),
      fetch('/api/qualifications'),
      fetch('/api/speciality-types'),
      fetch('/api/specialities')
    ]);
    const [sJson, bJson, cJson, qJson, stJson, spJson] = await Promise.all([
        sRes.json(), bRes.json(), cRes.json(), qRes.json(), stRes.json(), spRes.json()
    ]);
    
    const masters = {
      salutations: sJson.data || [],
      bloodGroups: bJson.data || [],
      caregiverTypes: cJson.data || [],
      qualifications: qJson.data || [],
      specialityTypes: stJson.data || [],
      allSpecialities: spJson.data || []
    };

    setSalutations(masters.salutations);
    setBloodGroups(masters.bloodGroups);
    setCaregiverTypes(masters.caregiverTypes);
    setQualifications(masters.qualifications);
    setSpecialityTypes(masters.specialityTypes);
    setAllSpecialities(masters.allSpecialities);

    return masters;
  };

  const onOTPVerify = async (registry: 'BENEFICIARY' | 'CAREGIVER') => {
    setLoading(true);
    setError('');
    try {
      if (confirmationResult) {
        await confirmationResult.confirm(otp);
        
        // Unified login check
        const loginRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mobile: phoneNumber })
        });
        const loginJson = await loginRes.json();

        if (loginJson.status === 'success') {
          localStorage.setItem('user_type', loginJson.userType);
          localStorage.setItem(loginJson.userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id', loginJson.userId);
          
          if (loginJson.isProfileFinished) {
            alert('Login Successful!');
            navigate('/home');
          } else {
            // Profile unfinished - redirect to form
            setExistingUser({ id: loginJson.userId, type: loginJson.userType });
            const masters = await fetchMasters();
            
            const formatDate = (dateStr: string) => {
              if (!dateStr) return '';
              const d = new Date(dateStr);
              if (isNaN(d.getTime())) {
                const clean = dateStr.split('T')[0];
                return clean;
              }
              return d.toISOString().split('T')[0];
            };

            if (loginJson.userType === 'BENEFICIARY') {
              const bData = { ...loginJson.data };
              if (bData.dob) bData.dob = formatDate(bData.dob);
              setFormData(prev => ({ ...prev, ...bData }));
              setView('BENEFICIARY_FORM');
            } else {
              const cData = { ...loginJson.data, ...loginJson.data.profile };
              if (cData.date_of_birth) cData.dob = formatDate(cData.date_of_birth);
              if (cData.dob && !cData.date_of_birth) cData.dob = formatDate(cData.dob);
              
              const specs = loginJson.data.specialities || [];
              const typeIds = Array.from(new Set((masters.allSpecialities.filter((s: any) => specs.includes(s.id)).map((s: any) => s.speciality_type_id))));

              setCaregiverData(prev => ({ 
                ...prev, 
                ...cData,
                speciality_ids: specs,
                speciality_type_ids: typeIds,
                availability: (loginJson.data.availability && loginJson.data.availability.length > 0) ? loginJson.data.availability : prev.availability
              }));
              
              const businessTypes = ['Diagnostic Center', 'Hospital / Nursing Home / Clinic', 'Drug Store', 'Ambulance', 'Mortuary Van'];
              const isBusiness = businessTypes.includes(loginJson.data.type_name);
              setCaregiverProfileType(isBusiness ? 'BUSINESS' : 'INDIVIDUAL');
              setView(isBusiness ? 'CAREGIVER_BUSINESS_FORM' : 'CAREGIVER_INDIVIDUAL_FORM');
            }
          }
          return;
        }

        // If not found in DB, proceed with registration flow as before
        await fetchMasters();
        if (registry === 'BENEFICIARY') {
          setFormData(prev => ({ ...prev, mobile: phoneNumber }));
          setView('BENEFICIARY_FORM');
        } else {
          setCaregiverData(prev => ({ ...prev, mobile: phoneNumber }));
          if (caregiverProfileType) {
            setView(caregiverProfileType === 'INDIVIDUAL' ? 'CAREGIVER_INDIVIDUAL_FORM' : 'CAREGIVER_BUSINESS_FORM');
          } else {
            setView('CAREGIVER_PROFILE_TYPE');
          }
        }
      }
    } catch (err: any) {
      console.error(err);
      setError('Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePincodeChange = async (pincode: string, type: 'BENEFICIARY' | 'CAREGIVER') => {
    if (type === 'BENEFICIARY') {
      setFormData(prev => ({ ...prev, pincode }));
    } else {
      setCaregiverData(prev => ({ ...prev, pincode }));
    }

    if (pincode.length === 6) {
      try {
        const res = await fetch(`/api/pincodes/${pincode}`);
        const json = await res.json();
        if (json.status === 'success') {
          const { city, district, state } = json.data;
          if (type === 'BENEFICIARY') {
            setFormData(prev => ({ ...prev, city, district, state }));
          } else {
            setCaregiverData(prev => ({ ...prev, city, district, state }));
          }
        }
      } catch (e) { console.error(e); }
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const url = existingUser ? `/api/beneficiaries/${existingUser.id}` : '/api/beneficiaries';
      const method = existingUser ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, is_active: 1 })
      });
      const json = await res.json();
      if (json.status === 'success') {
        localStorage.setItem('user_type', 'BENEFICIARY');
        localStorage.setItem('beneficiary_id', existingUser ? existingUser.id : json.id);
        alert(existingUser ? 'Profile Updated!' : 'Registration Successful!');
        navigate('/home');
      } else {
        setError(json.message || 'Registration failed');
      }
    } catch (err: any) {
      setError('Network error during registration.');
    } finally {
      setLoading(false);
    }
  };

  const handleCaregiverSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const url = existingUser ? `/api/caregivers/${existingUser.id}` : '/api/caregivers';
      const method = existingUser ? 'PUT' : 'POST';
      
      const payload = { 
        ...caregiverData, 
        profile_type: caregiverProfileType,
        mobile: phoneNumber,
        profile: {
          ...caregiverData,
          salutation_id: caregiverData.salutation_id,
          first_name: caregiverData.first_name,
          last_name: caregiverData.last_name,
          email: caregiverData.email,
          pincode: caregiverData.pincode,
          address: caregiverData.address,
          city: caregiverData.city,
          district: caregiverData.district,
          state: caregiverData.state,
          profession: caregiverData.profession,
          date_of_birth: caregiverData.dob
        },
        specialities: caregiverData.speciality_ids,
        qualifications: [
          { 
            qualification_id: caregiverData.qualification_id,
            year_of_passing: new Date().getFullYear(), // placeholder
            institute_name: 'Verified via MoDaaktar'
          }
        ],
        availability: caregiverData.availability
          .filter((a: any) => a.active)
          .map((a: any) => ({
            weekdays: [a.day],
            time_slots: a.slots,
            pincode: caregiverData.pincode,
            address: caregiverData.address,
            city: caregiverData.city,
            district: caregiverData.district,
            state: caregiverData.state,
            latitude: caregiverData.latitude ? parseFloat(caregiverData.latitude) : null,
            longitude: caregiverData.longitude ? parseFloat(caregiverData.longitude) : null
          }))
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (json.status === 'success') {
        localStorage.setItem('user_type', 'CAREGIVER');
        localStorage.setItem('caregiver_id', existingUser ? existingUser.id : json.id);
        alert(existingUser ? 'Profile Updated!' : 'Caregiver Registration Successful!');
        navigate('/home');
      } else {
        setError(json.message || 'Submission failed');
      }
    } catch (err: any) {
      setError('Network error during submission.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, field: 'profile_photo' | 'logo', type: 'BENEFICIARY' | 'CAREGIVER') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCropperConfig({
          show: true,
          image: reader.result as string,
          field,
          type
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = (croppedBase64: string) => {
    const { field, type } = cropperConfig;
    if (type === 'BENEFICIARY') {
      setFormData(prev => ({ ...prev, [field]: croppedBase64 }));
    } else {
      setCaregiverData(prev => ({ ...prev, [field]: croppedBase64 }));
    }
    setCropperConfig({ show: false, image: null, field: '', type: '' });
  };

  return (
    <div className="p-8 flex flex-col items-center justify-center min-h-[90vh]">
      <div id="recaptcha-container"></div>
      
      {cropperConfig.show && cropperConfig.image && (
        <ImageCropperModal 
          image={cropperConfig.image} 
          onCropComplete={handleCropComplete} 
          onCancel={() => setCropperConfig({ show: false, image: null, field: '', type: '' })}
        />
      )}

      {((view !== 'BENEFICIARY_FORM') && (view !== 'CAREGIVER_INDIVIDUAL_FORM') && (view !== 'CAREGIVER_BUSINESS_FORM')) && (
        <div className="flex flex-col items-center mb-8">
          {settings?.login_logo ? (
            <img 
              src={settings.login_logo} 
              alt="Logo" 
              className="h-24 w-auto object-contain mb-4" 
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <div className="w-20 h-20 bg-primary/10 rounded-3xl flex items-center justify-center">
              <Phone className="w-10 h-10 text-primary" />
            </div>
          )}
        </div>
      )}

      {view === 'LOGIN' && (
        <>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight mb-2 text-center">{settings?.org_name || 'MoDaaktar'} Login</h1>
          <p className="text-slate-500 text-sm mb-10 text-center max-w-[240px]">Secure healthcare access with OTP verification.</p>

          {testMode && (
            <div className="mb-6 p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-[10px] font-black text-amber-700 uppercase tracking-widest">Test Mode: </span>
              <code className="text-[10px] font-black text-amber-900 tracking-[0.2em]">111111</code>
            </div>
          )}

          {!confirmationResult ? (
            <div className="w-full space-y-6 max-w-[320px]">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Mobile Number</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">+91</span>
                  <input 
                    type="tel" 
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="00000 00000" 
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-4 pl-14 pr-4 shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-bold"
                  />
                </div>
              </div>
              
              <Button 
                fullWidth 
                onClick={() => onSignInSubmit('LOGIN')} 
                loading={loading}
                className="h-14 text-sm uppercase tracking-widest"
              >
                Send OTP <ArrowRight className="w-4 h-4 ml-2" />
              </Button>

              <div className="relative py-4">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-100"></div></div>
                <div className="relative flex justify-center text-[10px] font-black uppercase tracking-widest"><span className="bg-slate-200 px-4 text-slate-400">New around here?</span></div>
              </div>

              <Button 
                fullWidth 
                onClick={() => setView('REGISTRY_TYPE')}
                className="h-14 text-sm uppercase tracking-widest bg-white border border-slate-200 text-slate-600 shadow-none hover:bg-slate-50"
              >
                Register Now
              </Button>
            </div>
          ) : (
            <div className="w-full space-y-6 max-w-[320px]">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Enter 6-digit OTP</label>
                <input 
                  type="text" 
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="000000" 
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-4 px-4 shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-bold text-center text-xl tracking-[0.5em]"
                  maxLength={6}
                />
              </div>
              
              <Button 
                fullWidth 
                onClick={() => onOTPVerify('BENEFICIARY')} // Default for login view
                loading={loading}
                className="h-14 text-sm uppercase tracking-widest bg-success hover:opacity-90 shadow-success/20"
              >
                Verify & Continue <CheckCircle2 className="w-4 h-4 ml-2" />
              </Button>
              
              <button 
                onClick={() => setConfirmationResult(null)}
                className="w-full text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-primary transition-colors text-center"
              >
                Change Phone Number
              </button>
            </div>
          )}
        </>
      )}

      {view === 'REGISTRY_TYPE' && (
        <div className="w-full max-w-[400px] animate-in slide-in-from-right duration-300">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 text-center">Registration</h2>
          <p className="text-slate-500 text-sm mb-10 text-center uppercase tracking-widest font-bold">Select Your Identity</p>
          
          <div className="grid grid-cols-1 gap-4 w-full">
            <button 
              onClick={() => { setRegistryType('BENEFICIARY'); setView('BENEFICIARY_VERIFY'); }}
              className="group p-6 bg-white border border-slate-200 rounded-[32px] text-left hover:border-primary hover:shadow-xl hover:shadow-primary/5 transition-all text-slate-600 hover:text-primary"
            >
              <Users className="w-8 h-8 mb-4 opacity-50 group-hover:opacity-100 group-hover:scale-110 transition-all" />
              <div className="text-lg font-black tracking-tight mb-1">Beneficiary</div>
              <p className="text-[10px] font-bold opacity-60 uppercase tracking-widest">General User / Patient</p>
            </button>

            <button 
              onClick={() => { 
                setRegistryType('CAREGIVER'); 
                setView('CAREGIVER_TYPE_SELECTION'); 
                fetchMasters();
              }}
              className="group p-6 bg-white border border-slate-200 rounded-[32px] text-left hover:border-success hover:shadow-xl hover:shadow-success/5 transition-all text-slate-600 hover:text-success"
            >
              <Stethoscope className="w-8 h-8 mb-4 opacity-50 group-hover:opacity-100 group-hover:scale-110 transition-all" />
              <div className="text-lg font-black tracking-tight mb-1">Caregiver</div>
              <p className="text-[10px] font-bold opacity-60 uppercase tracking-widest">Medical Professional / Provider</p>
            </button>
          </div>

          <button 
            onClick={() => setView('LOGIN')}
            className="w-full mt-8 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-primary transition-colors text-center"
          >
            ← Back to Login
          </button>
        </div>
      )}

      {view === 'BENEFICIARY_VERIFY' && (
        <div className="w-full max-w-[320px] animate-in slide-in-from-right duration-300">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 text-center">Mobile Verification</h2>
          <p className="text-slate-500 text-sm mb-10 text-center uppercase tracking-widest font-bold">Registry: Beneficiary</p>

          {testMode && (
            <div className="mb-6 p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-[10px] font-black text-amber-700 uppercase tracking-widest">Test Mode: </span>
              <code className="text-[10px] font-black text-amber-900 tracking-[0.2em]">111111</code>
            </div>
          )}

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Mobile Number</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">+91</span>
                <input 
                  type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="00000 00000" 
                  className="w-full bg-white border border-slate-200 rounded-2xl py-4 pl-14 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-bold"
                />
              </div>
            </div>
            
            <Button fullWidth onClick={() => onSignInSubmit('BENEFICIARY_OTP')} loading={loading} className="h-14">
              Send Verification OTP
            </Button>

            <button onClick={() => setView('REGISTRY_TYPE')} className="w-full text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
              ← Change Identity
            </button>
          </div>
        </div>
      )}

      {view === 'BENEFICIARY_OTP' && (
        <div className="w-full max-w-[320px] animate-in slide-in-from-right duration-300">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 text-center">Security Code</h2>
          <p className="text-slate-500 text-sm mb-10 text-center uppercase tracking-widest font-bold">Sent to +91{phoneNumber}</p>

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">6-Digit Key</label>
              <input 
                type="text" value={otp} onChange={(e) => setOtp(e.target.value)}
                placeholder="000000" 
                className="w-full bg-white border border-slate-200 rounded-2xl py-4 text-center text-xl tracking-[0.5em] font-bold"
                maxLength={6}
              />
            </div>
            
            <Button fullWidth onClick={() => onOTPVerify('BENEFICIARY')} loading={loading} className="h-14 bg-success shadow-success/20">
              Verify OTP
            </Button>
          </div>
        </div>
      )}

      {view === 'CAREGIVER_TYPE_SELECTION' && (
        <div className="w-full max-w-4xl animate-in fade-in duration-500 py-10">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2">Caregiver Type</h2>
            <p className="text-slate-500 text-sm uppercase tracking-widest font-bold">Select your professional category</p>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {caregiverTypes.map((type) => (
              <button 
                key={type.id}
                onClick={() => {
                  setCaregiverData(prev => ({ ...prev, caregiver_type_id: type.id }));
                  // Determine profile type
                  const businessTypes = ['Diagnostic Center', 'Hospital / Nursing Home / Clinic', 'Drug Store', 'Ambulance', 'Mortuary Van'];
                  if (businessTypes.includes(type.name)) {
                    setCaregiverProfileType('BUSINESS');
                  } else {
                    setCaregiverProfileType('INDIVIDUAL');
                  }
                  setView('CAREGIVER_VERIFY');
                }}
                className="group p-6 bg-white border border-slate-200 rounded-[32px] text-center flex flex-col items-center justify-center hover:border-success hover:shadow-xl hover:shadow-success/5 transition-all text-slate-600 hover:text-success"
              >
                <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-success/5 transition-all">
                  {type.name === 'Diagnostic Center' && <Microscope className="w-8 h-8 opacity-60 group-hover:opacity-100" />}
                  {type.name === 'Hospital / Nursing Home / Clinic' && <Building2 className="w-8 h-8 opacity-60 group-hover:opacity-100" />}
                  {type.name === 'Drug Store' && <Pill className="w-8 h-8 opacity-60 group-hover:opacity-100" />}
                  {type.name === 'Ambulance' && <Truck className="w-8 h-8 opacity-60 group-hover:opacity-100" />}
                  {type.name === 'Mortuary Van' && <Skull className="w-8 h-8 opacity-60 group-hover:opacity-100" />}
                  {type.name === 'Individual Caregiver' && <UserCircle className="w-8 h-8 opacity-60 group-hover:opacity-100" />}
                  {!['Diagnostic Center', 'Hospital / Nursing Home / Clinic', 'Drug Store', 'Ambulance', 'Mortuary Van', 'Individual Caregiver'].includes(type.name) && <UserCircle className="w-8 h-8 opacity-60 group-hover:opacity-100" />}
                </div>
                <div className="text-sm font-black tracking-tight">{type.name}</div>
              </button>
            ))}
          </div>

          <button 
            onClick={() => setView('REGISTRY_TYPE')}
            className="w-full mt-8 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-primary transition-colors text-center"
          >
            ← Back
          </button>
        </div>
      )}

      {view === 'CAREGIVER_VERIFY' && (
        <div className="w-full max-w-[320px] animate-in slide-in-from-right duration-300">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 text-center">Mobile Verification</h2>
          <p className="text-slate-500 text-sm mb-10 text-center uppercase tracking-widest font-bold">Registry: Caregiver</p>

          {testMode && (
            <div className="mb-6 p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-[10px] font-black text-amber-700 uppercase tracking-widest">Test Mode: </span>
              <code className="text-[10px] font-black text-amber-900 tracking-[0.2em]">111111</code>
            </div>
          )}

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Professional Mobile</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">+91</span>
                <input 
                  type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="00000 00000" 
                  className="w-full bg-white border border-slate-200 rounded-2xl py-4 pl-14 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-bold"
                />
              </div>
            </div>
            
            <Button fullWidth onClick={() => onSignInSubmit('CAREGIVER_OTP')} loading={loading} className="h-14 bg-emergency shadow-emergency/20">
              Send Verification OTP
            </Button>

            <button onClick={() => setView('REGISTRY_TYPE')} className="w-full text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
              ← Change Identity
            </button>
          </div>
        </div>
      )}

      {view === 'CAREGIVER_OTP' && (
        <div className="w-full max-w-[320px] animate-in slide-in-from-right duration-300">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 text-center">Security Code</h2>
          <p className="text-slate-500 text-sm mb-10 text-center uppercase tracking-widest font-bold">Sent to +91{phoneNumber}</p>

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Professional Key</label>
              <input 
                type="text" value={otp} onChange={(e) => setOtp(e.target.value)}
                placeholder="000000" 
                className="w-full bg-white border border-slate-200 rounded-2xl py-4 text-center text-xl tracking-[0.5em] font-bold"
                maxLength={6}
              />
            </div>
            
            <Button fullWidth onClick={() => onOTPVerify('CAREGIVER')} loading={loading} className="h-14 bg-success shadow-success/20">
              Verify OTP
            </Button>
          </div>
        </div>
      )}

      {view === 'CAREGIVER_PROFILE_TYPE' && (
        <div className="w-full max-w-[400px] animate-in slide-in-from-right duration-300">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 text-center">Profile Setup</h2>
          <p className="text-slate-500 text-sm mb-10 text-center uppercase tracking-widest font-bold">Select Organization Type</p>
          
          <div className="grid grid-cols-1 gap-4">
            <button 
              onClick={() => { setCaregiverProfileType('INDIVIDUAL'); setView('CAREGIVER_INDIVIDUAL_FORM'); }}
              className="group p-8 bg-white border border-slate-200 rounded-[32px] text-left hover:border-primary transition-all"
            >
              <UserCircle className="w-8 h-8 mb-4 text-primary opacity-50 group-hover:opacity-100" />
              <div className="text-lg font-black tracking-tight mb-1 italic">Individual Profile</div>
              <p className="text-[10px] font-bold opacity-60 uppercase tracking-widest">Doctor, Nurse, Physiotherapist, etc.</p>
            </button>

            <button 
              onClick={() => { setCaregiverProfileType('BUSINESS'); setView('CAREGIVER_BUSINESS_FORM'); }}
              className="group p-8 bg-white border border-slate-200 rounded-[32px] text-left hover:border-emergency transition-all"
            >
              <MapPin className="w-8 h-8 mb-4 text-emergency opacity-50 group-hover:opacity-100" />
              <div className="text-lg font-black tracking-tight mb-1 italic">Facility/Business Profile</div>
              <p className="text-[10px] font-bold opacity-60 uppercase tracking-widest">Diagnostic Lab, Ambulance, Clinic</p>
            </button>
          </div>
        </div>
      )}

      {view === 'BENEFICIARY_FORM' && (
        <div className="w-full max-w-2xl animate-in fade-in duration-500 py-10">
          <div className="mb-10 text-center">
            <CheckCircle2 className="w-12 h-12 text-success mx-auto mb-4" />
            <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 italic">Identity Authenticated</h2>
            <p className="text-slate-500 text-sm uppercase tracking-widest font-bold">Beneficiary Health Record Entry</p>
          </div>

          <form onSubmit={handleRegisterSubmit} className="space-y-6 bg-white p-6 sm:p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50">
            <div className="flex flex-col gap-5">
              {/* Profile Photo Section */}
              <div className="flex items-center gap-5 bg-slate-50/50 p-5 rounded-2xl border border-slate-100">
                <div className="relative">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shadow-sm">
                    {formData.profile_photo ? (
                      <img src={formData.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle className="w-6 h-6 text-slate-200" />
                    )}
                  </div>
                  <label className="absolute -bottom-1 -right-1 w-6 h-6 bg-primary text-white rounded-lg flex items-center justify-center cursor-pointer shadow-lg hover:scale-110 transition-transform border-2 border-white">
                    <Pencil className="w-2.5 h-2.5" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange(e, 'profile_photo', 'BENEFICIARY')} />
                  </label>
                </div>
                <div>
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-800 leading-none mb-1">Health Profile Visual</h4>
                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tight">Required for identification.</p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Salutation / Title</label>
                <select 
                  required value={formData.salutation_id}
                  onChange={e => setFormData({ ...formData, salutation_id: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-700 transition-all focus:bg-white focus:ring-2 focus:ring-primary/10"
                >
                  <option value="">Select Title...</option>
                  {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">First Name</label>
                <input type="text" required value={formData.first_name} onChange={e => setFormData({ ...formData, first_name: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-primary/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Last Name</label>
                <input type="text" required value={formData.last_name} onChange={e => setFormData({ ...formData, last_name: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-primary/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Gender</label>
                <select 
                  required value={formData.gender}
                  onChange={e => setFormData({ ...formData, gender: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-700 transition-all focus:bg-white focus:ring-2 focus:ring-primary/10"
                >
                  <option value="">Select Gender...</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Date of Birth</label>
                <div className="relative">
                  <Calendar className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 pointer-events-none" />
                  <input type="date" required value={formData.dob} onChange={e => setFormData({ ...formData, dob: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-primary/10" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Verified Mobile</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 tracking-widest">+91</span>
                  <input 
                    type="tel" 
                    readOnly 
                    value={formData.mobile} 
                    className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl pl-12 pr-5 text-xs font-bold text-slate-400 cursor-not-allowed" 
                    title="Mobile cannot be changed after verification" 
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                <input type="email" required value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-primary/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Blood Group</label>
                <select required value={formData.blood_group_id} onChange={e => setFormData({ ...formData, blood_group_id: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-primary/10">
                  <option value="">Select Blood Group...</option>
                  {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Pincode</label>
                <input type="text" required maxLength={6} value={formData.pincode} onChange={e => handlePincodeChange(e.target.value, 'BENEFICIARY')} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold tracking-widest text-center transition-all focus:bg-white focus:ring-2 focus:ring-primary/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">City/Village</label>
                <input type="text" readOnly value={formData.city} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">District</label>
                  <input type="text" readOnly value={formData.district} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">State</label>
                  <input type="text" readOnly value={formData.state} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Full Residential Address</label>
                <textarea required value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} rows={2} className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs font-bold italic resize-none transition-all focus:bg-white focus:ring-2 focus:ring-primary/10" />
              </div>
            </div>

            <Button fullWidth loading={loading} type="submit" className="h-14 text-[10px] font-black uppercase tracking-[0.3em] shadow-xl shadow-primary/10 mt-4 rounded-2xl">
              Onboard to Registry
            </Button>
          </form>
        </div>
      )}

      {view === 'CAREGIVER_INDIVIDUAL_FORM' && (
        <div className="w-full max-w-2xl animate-in fade-in duration-500 py-10">
          <div className="mb-10 text-center">
            <CheckCircle2 className="w-12 h-12 text-emergency mx-auto mb-4" />
            <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 italic">Security Cleared</h2>
            <p className="text-slate-500 text-sm uppercase tracking-widest font-bold">Individual Professional Registry</p>
          </div>

          <form onSubmit={handleCaregiverSubmit} className="space-y-6 bg-white p-6 sm:p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-5 bg-slate-50/50 p-5 rounded-2xl border border-slate-100">
                <div className="relative">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center">
                    {caregiverData.profile_photo ? (
                      <img src={caregiverData.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle className="w-6 h-6 text-slate-200" />
                    )}
                  </div>
                  <label className="absolute -bottom-1 -right-1 w-6 h-6 bg-emergency text-white rounded-lg flex items-center justify-center cursor-pointer shadow-lg hover:scale-110 transition-transform border-2 border-white">
                    <Pencil className="w-2.5 h-2.5" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange(e, 'profile_photo', 'CAREGIVER')} />
                  </label>
                </div>
                <div>
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-800 leading-none mb-1">Professional Identity</h4>
                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tight">Identification for clinical trust.</p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Speciality Types</label>
                <div className="flex flex-wrap gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {specialityTypes.map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        const current = caregiverData.speciality_type_ids;
                        if (current.includes(st.id)) {
                          setCaregiverData({ ...caregiverData, speciality_type_ids: current.filter(id => id !== st.id) });
                        } else {
                          setCaregiverData({ ...caregiverData, speciality_type_ids: [...current, st.id] });
                        }
                      }}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                        caregiverData.speciality_type_ids.includes(st.id) 
                          ? "bg-emergency text-white shadow-lg shadow-emergency/20" 
                          : "bg-white text-slate-400 border border-slate-200 hover:border-emergency/30"
                      )}
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
              </div>

              {caregiverData.speciality_type_ids.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Specialities</label>
                  <div className="flex flex-wrap gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    {allSpecialities.filter(s => caregiverData.speciality_type_ids.includes(s.type_id)).map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          const current = caregiverData.speciality_ids;
                          if (current.includes(s.id)) {
                            setCaregiverData({ ...caregiverData, speciality_ids: current.filter(id => id !== s.id) });
                          } else {
                            setCaregiverData({ ...caregiverData, speciality_ids: [...current, s.id] });
                          }
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                          caregiverData.speciality_ids.includes(s.id) 
                            ? "bg-slate-900 text-white shadow-lg shadow-slate-900/10" 
                            : "bg-white text-slate-400 border border-slate-200 hover:border-slate-900/30"
                        )}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Clinical Role</label>
                <select required value={caregiverData.caregiver_type_id} onChange={e => setCaregiverData({ ...caregiverData, caregiver_type_id: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10">
                  <option value="">Select Category...</option>
                  {caregiverTypes.filter(t => t.name !== 'Diagnostic Center').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Title</label>
                <select required value={caregiverData.salutation_id} onChange={e => setCaregiverData({ ...caregiverData, salutation_id: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10">
                  <option value="">Select Salutation...</option>
                  {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">First Name</label>
                <input type="text" required value={caregiverData.first_name} onChange={e => setCaregiverData({ ...caregiverData, first_name: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Last Name</label>
                <input type="text" required value={caregiverData.last_name} onChange={e => setCaregiverData({ ...caregiverData, last_name: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Gender</label>
                  <select required value={caregiverData.gender} onChange={e => setCaregiverData({ ...caregiverData, gender: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10">
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Date of Birth</label>
                  <input type="date" required value={caregiverData.dob} onChange={e => setCaregiverData({ ...caregiverData, dob: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Blood Group</label>
                <select required value={caregiverData.blood_group_id} onChange={e => setCaregiverData({ ...caregiverData, blood_group_id: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10">
                  <option value="">Select Blood Group...</option>
                  {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Qualification</label>
                <select required value={caregiverData.qualification_id} onChange={e => setCaregiverData({ ...caregiverData, qualification_id: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10">
                  <option value="">Select Degree...</option>
                  {qualifications.map(q => <option key={q.id} value={q.id}>{q.name}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Professional Experience</label>
                <select 
                  required 
                  value={caregiverData.experience_years} 
                  onChange={e => setCaregiverData({ ...caregiverData, experience_years: e.target.value })} 
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10"
                >
                  <option value="">Select Experience Level...</option>
                  {EXPERIENCE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Weekly Availability</label>
                <div className="space-y-2 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                  {caregiverData.availability.map((item, idx) => (
                    <div key={item.day} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <input 
                          type="checkbox" 
                          checked={item.active} 
                          onChange={e => {
                            const next = [...caregiverData.availability];
                            next[idx].active = e.target.checked;
                            setCaregiverData({ ...caregiverData, availability: next });
                          }}
                          className="w-4 h-4 rounded text-emergency"
                        />
                        <span className="text-[11px] font-bold text-slate-700 min-w-[70px]">{item.day}</span>
                      </div>
                      {item.active && (
                        <input 
                          type="text" 
                          value={item.slots.join(', ')}
                          placeholder="e.g. 09:00-13:00, 16:00-20:00"
                          onChange={e => {
                            const next = [...caregiverData.availability];
                            next[idx].slots = e.target.value.split(',').map(s => s.trim());
                            setCaregiverData({ ...caregiverData, availability: next });
                          }}
                          className="bg-white border border-slate-200 rounded-lg px-3 py-1 text-[10px] font-bold w-40"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Profession</label>
                <input type="text" required value={caregiverData.profession} onChange={e => setCaregiverData({ ...caregiverData, profession: e.target.value })} placeholder="e.g. Doctor, Pharmacist, Nurse" className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Govt Registration Number</label>
                <input type="text" required value={caregiverData.registration_number} onChange={e => setCaregiverData({ ...caregiverData, registration_number: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold font-mono tracking-widest transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Verified Mobile</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 tracking-widest">+91</span>
                  <input 
                    type="tel" 
                    readOnly 
                    value={phoneNumber} 
                    className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl pl-12 pr-5 text-xs font-bold text-slate-400 cursor-not-allowed" 
                    title="Mobile cannot be changed after verification" 
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                <input type="email" required value={caregiverData.email} onChange={e => setCaregiverData({ ...caregiverData, email: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Area Pincode</label>
                <input type="text" required maxLength={6} value={caregiverData.pincode} onChange={e => handlePincodeChange(e.target.value, 'CAREGIVER')} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold tracking-widest text-center transition-all focus:bg-white focus:ring-2 focus:ring-emergency/10" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">City/Village</label>
                <input type="text" readOnly value={caregiverData.city} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">District</label>
                  <input type="text" readOnly value={caregiverData.district} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">State</label>
                  <input type="text" readOnly value={caregiverData.state} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
                </div>
              </div>
            </div>

            <div className="pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <h5 className="font-black text-slate-900 text-sm italic">Exact Location Marker</h5>
                <button
                  type="button"
                  onClick={() => {
                    if ('geolocation' in navigator) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          setCaregiverData({
                            ...caregiverData,
                            latitude: pos.coords.latitude.toString(),
                            longitude: pos.coords.longitude.toString()
                          });
                        },
                        (err) => {
                          console.error("Geolocation error:", err);
                          alert("Unable to retrieve your location. Please check browser permissions.");
                        },
                        { timeout: 10000, enableHighAccuracy: true }
                      );
                    } else {
                      alert("Geolocation is not supported by your browser.");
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
                  value={caregiverData.latitude} 
                  onChange={e => setCaregiverData({ ...caregiverData, latitude: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold focus:bg-white"
                />
                <input 
                  type="number" step="any" placeholder="Longitude" 
                  value={caregiverData.longitude} 
                  onChange={e => setCaregiverData({ ...caregiverData, longitude: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold focus:bg-white"
                />
              </div>
            </div>

            <Button fullWidth loading={loading} type="submit" className="h-14 text-[10px] font-black uppercase tracking-[0.3em] bg-emergency shadow-xl shadow-emergency/10 mt-4 rounded-2xl">
              Apply for Professional Registry
            </Button>
          </form>
        </div>
      )}

      {view === 'CAREGIVER_BUSINESS_FORM' && (
        <div className="w-full max-w-2xl animate-in fade-in duration-500 py-10">
          <div className="mb-10 text-center">
            <CheckCircle2 className="w-12 h-12 text-slate-900 mx-auto mb-4" />
            <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 italic">Institutional Entry</h2>
            <p className="text-slate-500 text-sm uppercase tracking-widest font-bold">Facility/Clinic Business Profile</p>
          </div>

          <form onSubmit={handleCaregiverSubmit} className="space-y-6 bg-white p-6 sm:p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-5 bg-slate-50/50 p-5 rounded-2xl border border-slate-100">
                <div className="relative">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center">
                    {caregiverData.logo ? (
                      <img src={caregiverData.logo} alt="Logo" className="w-full h-full object-cover" />
                    ) : (
                      <MapPin className="w-6 h-6 text-slate-200" />
                    )}
                  </div>
                  <label className="absolute -bottom-1 -right-1 w-6 h-6 bg-slate-900 text-white rounded-lg flex items-center justify-center cursor-pointer shadow-lg hover:scale-110 transition-transform border-2 border-white">
                    <Pencil className="w-2.5 h-2.5" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange(e, 'logo', 'CAREGIVER')} />
                  </label>
                </div>
                <div>
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-800 leading-none mb-1">Business Identity</h4>
                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tight">Formal logo and branding.</p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Entity Selection</label>
                <select required value={caregiverData.caregiver_type_id} onChange={e => setCaregiverData({ ...caregiverData, caregiver_type_id: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-700 transition-all focus:bg-white focus:ring-2 focus:ring-slate-200">
                   <option value="">Select Entity Type...</option>
                   {caregiverTypes.filter(t => t.name === 'Diagnostic Center').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Business Name</label>
                <input type="text" required value={caregiverData.business_name} onChange={e => setCaregiverData({ ...caregiverData, business_name: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-black italic tracking-tight transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Clinical License No</label>
                <input type="text" required value={caregiverData.license_number} onChange={e => setCaregiverData({ ...caregiverData, license_number: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold font-mono tracking-widest transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Verified Professional Mobile</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 tracking-widest">+91</span>
                  <input 
                    type="tel" 
                    readOnly 
                    value={phoneNumber} 
                    className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl pl-12 pr-5 text-xs font-bold text-slate-400 cursor-not-allowed" 
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Business Email</label>
                <input type="email" required value={caregiverData.email} onChange={e => setCaregiverData({ ...caregiverData, email: e.target.value })} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold italic transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Operational Pincode</label>
                <input type="text" required maxLength={6} value={caregiverData.pincode} onChange={e => handlePincodeChange(e.target.value, 'CAREGIVER')} className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-5 text-xs font-bold tracking-widest text-center transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">City/Village</label>
                <input type="text" readOnly value={caregiverData.city} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">District</label>
                  <input type="text" readOnly value={caregiverData.district} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">State</label>
                  <input type="text" readOnly value={caregiverData.state} className="w-full h-12 bg-slate-100/50 border border-slate-100 rounded-xl px-5 text-xs font-bold text-slate-500" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Speciality Types</label>
                <div className="flex flex-wrap gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {specialityTypes.map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        const current = caregiverData.speciality_type_ids;
                        if (current.includes(st.id)) {
                          setCaregiverData({ ...caregiverData, speciality_type_ids: current.filter(id => id !== st.id) });
                        } else {
                          setCaregiverData({ ...caregiverData, speciality_type_ids: [...current, st.id] });
                        }
                      }}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                        caregiverData.speciality_type_ids.includes(st.id) 
                          ? "bg-slate-900 text-white shadow-lg shadow-slate-900/20" 
                          : "bg-white text-slate-400 border border-slate-200 hover:border-slate-900/30"
                      )}
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
              </div>

              {caregiverData.speciality_type_ids.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Specialities</label>
                  <div className="flex flex-wrap gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    {allSpecialities.filter(s => caregiverData.speciality_type_ids.includes(s.type_id)).map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          const current = caregiverData.speciality_ids;
                          if (current.includes(s.id)) {
                            setCaregiverData({ ...caregiverData, speciality_ids: current.filter(id => id !== s.id) });
                          } else {
                            setCaregiverData({ ...caregiverData, speciality_ids: [...current, s.id] });
                          }
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                          caregiverData.speciality_ids.includes(s.id) 
                            ? "bg-primary text-white shadow-lg" 
                            : "bg-white text-slate-400 border border-slate-200 hover:border-primary/30"
                        )}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Operating Hours</label>
                <div className="space-y-2 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                  {caregiverData.availability.map((item, idx) => (
                    <div key={item.day} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <input 
                          type="checkbox" 
                          checked={item.active} 
                          onChange={e => {
                            const next = [...caregiverData.availability];
                            next[idx].active = e.target.checked;
                            setCaregiverData({ ...caregiverData, availability: next });
                          }}
                          className="w-4 h-4 rounded text-slate-900"
                        />
                        <span className="text-[11px] font-bold text-slate-700 min-w-[70px]">{item.day}</span>
                      </div>
                      {item.active && (
                        <input 
                          type="text" 
                          value={item.slots.join(', ')}
                          placeholder="e.g. 09:00-21:00"
                          onChange={e => {
                            const next = [...caregiverData.availability];
                            next[idx].slots = e.target.value.split(',').map(s => s.trim());
                            setCaregiverData({ ...caregiverData, availability: next });
                          }}
                          className="bg-white border border-slate-200 rounded-lg px-3 py-1 text-[10px] font-bold w-40"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Facility Address</label>
                <textarea required value={caregiverData.address} onChange={e => setCaregiverData({ ...caregiverData, address: e.target.value })} rows={2} className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs font-bold italic resize-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
              </div>
            </div>

            <div className="pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <h5 className="font-black text-slate-900 text-sm italic">Exact Location Marker</h5>
                <button
                  type="button"
                  onClick={() => {
                    if ('geolocation' in navigator) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          setCaregiverData({
                            ...caregiverData,
                            latitude: pos.coords.latitude.toString(),
                            longitude: pos.coords.longitude.toString()
                          });
                        },
                        (err) => {
                          console.error("Geolocation error:", err);
                          alert("Unable to retrieve your location. Please check browser permissions.");
                        },
                        { timeout: 10000, enableHighAccuracy: true }
                      );
                    } else {
                      alert("Geolocation is not supported by your browser.");
                    }
                  }}
                  className="flex items-center gap-2 bg-slate-900/10 text-slate-900 hover:bg-slate-900 hover:text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors cursor-pointer"
                >
                  <MapPin className="w-4 h-4" /> Capture Geoloc Coordinate
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <input 
                  type="number" step="any" placeholder="Latitude" 
                  value={caregiverData.latitude} 
                  onChange={e => setCaregiverData({ ...caregiverData, latitude: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold focus:bg-white"
                />
                <input 
                  type="number" step="any" placeholder="Longitude" 
                  value={caregiverData.longitude} 
                  onChange={e => setCaregiverData({ ...caregiverData, longitude: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-bold focus:bg-white"
                />
              </div>
            </div>

            <Button fullWidth loading={loading} type="submit" className="h-14 text-[10px] font-black uppercase tracking-[0.3em] bg-slate-900 shadow-xl shadow-slate-900/10 mt-4 rounded-2xl">
              Onboard Institution
            </Button>
          </form>
        </div>
      )}

      {error && (
        <div className="mt-6 p-4 bg-red-50 border border-red-100 rounded-xl w-full max-w-[320px] animate-shake">
          <p className="text-red-600 text-[10px] font-black uppercase tracking-widest text-center leading-relaxed">{error}</p>
        </div>
      )}
    </div>
  );
}

