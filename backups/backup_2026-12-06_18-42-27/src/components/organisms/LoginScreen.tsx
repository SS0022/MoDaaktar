import { useState, FormEvent, ChangeEvent, useEffect } from 'react';
import { auth } from '@/src/lib/firebase';
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from 'firebase/auth';
import { BrandAssetImage, Button, Checkbox } from '@/src/components/atoms/Components';
import { DatePicker } from '@/src/components/atoms/DateTimePicker';
import {
  Phone, CheckCircle2, ArrowRight, ArrowLeft, Users, Stethoscope, MapPin,
  UserCircle, Pencil, ShieldCheck, Building2, Truck, Skull, Pill, Microscope, AlertCircle,
  Lock, KeyRound, Eye, EyeOff
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { cn } from '@/src/lib/utils';
import { useOrg } from '@/src/contexts/OrgContext';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';
import { useLang } from '@/src/i18n';

const EXPERIENCE_OPTIONS = [
  "Below 1 year",
  "1+ years",
  "2+ years",
  "5+ years",
  "10+ years",
  "15+ years",
  "20+ years"
];

const BUSINESS_CAREGIVER_TYPES = [
  'Diagnostic Center',
  'Hospital / Nursing Home / Clinic',
  'Drug Store',
  'Ambulance',
  'Mortuary Van'
];

type ScreenView =
  | 'LOGIN'
  | 'FORGOT_PASSWORD'
  | 'REGISTRY_TYPE'
  | 'BENEFICIARY_VERIFY'
  | 'BENEFICIARY_OTP'
  | 'BENEFICIARY_FORM'
  | 'CAREGIVER_VERIFY'
  | 'CAREGIVER_OTP'
  | 'CAREGIVER_TYPE_SELECTION'
  | 'CAREGIVER_PROFILE_TYPE'
  | 'CAREGIVER_INDIVIDUAL_FORM'
  | 'CAREGIVER_BUSINESS_FORM';

const inputCls =
  "w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-primary transition-colors placeholder:text-slate-400";
const readonlyInputCls =
  "w-full h-10 bg-slate-100/70 border border-slate-200/70 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed";
const labelCls = "block text-[11px] font-bold text-slate-600 mb-1";

export default function LoginScreen() {
  const { settings } = useOrg();
  const { t } = useLang();
  const [view, setView] = useState<ScreenView>('LOGIN');
  const [registryType, setRegistryType] = useState<'BENEFICIARY' | 'CAREGIVER' | null>(null);
  const [caregiverProfileType, setCaregiverProfileType] = useState<'INDIVIDUAL' | 'BUSINESS' | null>(null);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [loginMode, setLoginMode] = useState<'OTP' | 'PASSWORD'>('OTP');
  const [altIdentifier, setAltIdentifier] = useState('');
  const [altPassword, setAltPassword] = useState('');
  const [showAltPassword, setShowAltPassword] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotCodeSent, setForgotCodeSent] = useState(false);
  const [forgotHint, setForgotHint] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [mastersLoading, setMastersLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [testMode, setTestMode] = useState(false);
  const [existingUser, setExistingUser] = useState<{ id: any; type: string } | null>(null);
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

  const goToView = (nextView: ScreenView) => {
    setError('');
    setView(nextView);
  };

  const setupRecaptcha = () => {
    if (!(window as any).recaptchaVerifier) {
      (window as any).recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
      });
    }
  };

  const onSignInSubmit = async (targetView: ScreenView) => {
    const cleanPhone = phoneNumber.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setError(t('Please enter a valid 10-digit mobile number.'));
      return;
    }

    setPhoneNumber(cleanPhone);
    setLoading(true);
    setError('');

    if (testMode) {
      setConfirmationResult({
        confirm: async (code: string) => {
          if (code === '111111') {
            return { user: { phoneNumber: cleanPhone } };
          }
          throw new Error('Invalid test OTP');
        }
      } as any);
      setOtp('');
      setView(targetView);
      setLoading(false);
      return;
    }

    setupRecaptcha();
    const appVerifier = (window as any).recaptchaVerifier;

    try {
      const formattedNumber = cleanPhone.startsWith('+') ? cleanPhone : `+91${cleanPhone}`;
      const result = await signInWithPhoneNumber(auth, formattedNumber, appVerifier);
      setConfirmationResult(result);
      setOtp('');
      setView(targetView);
    } catch (err: any) {
      console.error(err);
      setError(err.message || t('Failed to send OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async (targetView: ScreenView) => {
    if (resending || loading) return;
    setResending(true);
    try {
      await onSignInSubmit(targetView);
    } finally {
      setResending(false);
    }
  };

  const fetchMasters = async () => {
    setMastersLoading(true);
    try {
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
    } finally {
      setMastersLoading(false);
    }
  };

  const handleAuthSuccess = async (loginJson: any) => {
    localStorage.setItem('user_type', loginJson.userType);
    localStorage.setItem(loginJson.userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id', loginJson.userId);
    if (loginJson.auth_token) {
      localStorage.setItem('auth_token', loginJson.auth_token);
    }
    // Cache identity so booking forms can prefill instantly (any account type)
    const d = loginJson.data || {};
    const p = d.profile || {};
    const cachedName = [d.first_name || p.first_name, d.last_name || p.last_name].filter(Boolean).join(' ').trim();
    const cachedMobile = d.mobile || p.mobile || '';
    if (cachedName) localStorage.setItem('user_name', cachedName);
    if (cachedMobile) localStorage.setItem('user_mobile', cachedMobile);
    const savedLocPincode = loginJson.data?.pincode || loginJson.data?.profile?.pincode;
    const savedLocCity = loginJson.data?.city || loginJson.data?.profile?.city;
    if (savedLocPincode && !localStorage.getItem('user_location_value')) {
      localStorage.setItem('user_location_value', savedLocPincode);
      localStorage.setItem('user_location_type', 'pincode');
      localStorage.setItem('user_location_name', savedLocCity ? `${savedLocCity} (${savedLocPincode})` : savedLocPincode);
    }

    if (loginJson.isProfileFinished) {
      setToast({ message: t('Signed in successfully.'), type: 'success' });
      navigate('/home');
      return;
    }

    setExistingUser({ id: loginJson.userId, type: loginJson.userType });
    setToast({ message: t('Please complete your required profile details to continue.'), type: 'info' });
    const masters = await fetchMasters();

    const formatDate = (dateStr: string) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr.split('T')[0];
      return d.toISOString().split('T')[0];
    };

    if (loginJson.userType === 'BENEFICIARY') {
      const bData = { ...loginJson.data };
      if (bData.dob) bData.dob = formatDate(bData.dob);
      if (bData.mobile) setPhoneNumber(String(bData.mobile));
      setFormData(prev => ({ ...prev, ...bData }));
      setView('BENEFICIARY_FORM');
    } else {
      const cData = { ...loginJson.data, ...loginJson.data.profile };
      if (cData.date_of_birth) cData.dob = formatDate(cData.date_of_birth);
      if (cData.dob && !cData.date_of_birth) cData.dob = formatDate(cData.dob);
      if (loginJson.data?.mobile) setPhoneNumber(String(loginJson.data.mobile));

      const specs = loginJson.data.specialities || [];
      const typeIds = Array.from(
        new Set(
          masters.allSpecialities
            .filter((s: any) => specs.includes(s.id))
            .map((s: any) => s.speciality_type_id ?? s.type_id)
            .filter(Boolean)
        )
      ) as number[];

      setCaregiverData(prev => ({
        ...prev,
        ...cData,
        speciality_ids: specs,
        speciality_type_ids: typeIds,
        availability: (loginJson.data.availability && loginJson.data.availability.length > 0)
          ? loginJson.data.availability
          : prev.availability
      }));

      const isBusiness = BUSINESS_CAREGIVER_TYPES.includes(loginJson.data.type_name);
      setCaregiverProfileType(isBusiness ? 'BUSINESS' : 'INDIVIDUAL');
      setView(isBusiness ? 'CAREGIVER_BUSINESS_FORM' : 'CAREGIVER_INDIVIDUAL_FORM');
    }
  };

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!altIdentifier.trim() || !altPassword) {
      setError(t('Please enter your mobile, WhatsApp, or email and your password.'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: altIdentifier.trim(), password: altPassword })
      });
      const json = await res.json();
      if (json.status === 'success') {
        await handleAuthSuccess(json);
      } else {
        setError(json.message || t('Sign in failed.'));
      }
    } catch {
      setError(t('Network error while signing in.'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSendCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!forgotIdentifier.trim()) {
      setError(t('Please enter your registered mobile, WhatsApp, or email.'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: forgotIdentifier.trim() })
      });
      const json = await res.json();
      if (json.status === 'success') {
        setForgotCodeSent(true);
        setForgotHint(json.message || t('Verification code sent.'));
        setToast({ message: json.message || t('Verification code sent.'), type: 'success' });
      } else {
        setError(json.message || t('Could not find that account.'));
      }
    } catch {
      setError(t('Network error while requesting reset code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (resetCode.trim().length !== 6 || newPassword.length < 6) {
      setError(t('Enter the 6-digit code and a password with at least 6 characters.'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: forgotIdentifier.trim(), code: resetCode.trim(), newPassword })
      });
      const json = await res.json();
      if (json.status === 'success') {
        setToast({ message: t('Password updated! Please sign in.'), type: 'success' });
        setForgotCodeSent(false);
        setResetCode('');
        setNewPassword('');
        setLoginMode('PASSWORD');
        setAltIdentifier(forgotIdentifier.trim());
        goToView('LOGIN');
      } else {
        setError(json.message || t('Password reset failed.'));
      }
    } catch {
      setError(t('Network error while resetting password.'));
    } finally {
      setLoading(false);
    }
  };

  const continueToRegistration = async (registry: 'BENEFICIARY' | 'CAREGIVER') => {
    try {
      await fetchMasters();
    } catch (e) {
      console.error(e);
    }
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
  };

  const onOTPVerify = async (registry: 'BENEFICIARY' | 'CAREGIVER') => {
    const cleanOtp = otp.trim();
    if (cleanOtp.length !== 6) {
      setError(t('Please enter the 6-digit OTP.'));
      return;
    }

    setLoading(true);
    setError('');
    try {
      if (confirmationResult) {
        await confirmationResult.confirm(cleanOtp);

        let loginJson: any = null;
        try {
          const loginRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mobile: phoneNumber })
          });

          if (loginRes.status === 404) {
            // Not found in DB: proceed with new registration flow
            await continueToRegistration(registry);
            return;
          }

          if (!loginRes.ok) {
            let serverMessage = t('Sign in failed. Please try again.');
            try {
              const errJson = await loginRes.json();
              if (errJson?.message) serverMessage = errJson.message;
            } catch { /* keep default message */ }
            setError(serverMessage);
            return;
          }

          loginJson = await loginRes.json();
        } catch {
          setError(t('Something went wrong. Please check your connection and try again.'));
          return;
        }

        if (loginJson.status === 'success') {
          await handleAuthSuccess(loginJson);
          return;
        }

        // Verified but account not registered yet: registration flow
        await continueToRegistration(registry);
      }
    } catch (err: any) {
      console.error(err);
      setError(t('Invalid OTP. Please check the code and try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePincodeChange = async (pincode: string, type: 'BENEFICIARY' | 'CAREGIVER') => {
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
    if (type === 'BENEFICIARY') {
      setFormData(prev => ({ ...prev, pincode: cleanPin }));
    } else {
      setCaregiverData(prev => ({ ...prev, pincode: cleanPin }));
    }

    if (cleanPin.length === 6) {
      try {
        const res = await fetch(`/api/pincodes/${cleanPin}`);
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
    if (regPassword && regPassword.length < 6) {
      setError(t('Password must be at least 6 characters, or leave it blank to set one later.'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const url = existingUser ? `/api/beneficiaries/${existingUser.id}` : '/api/beneficiaries';
      const method = existingUser ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, mobile: formData.mobile || phoneNumber, is_active: 1 })
      });
      const json = await res.json();
      if (json.status === 'success') {
        const savedId = existingUser ? existingUser.id : json.id;
        if (regPassword.length >= 6) {
          try {
            const spRes = await fetch('/api/auth/set-password', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: savedId,
                userType: 'BENEFICIARY',
                password: regPassword,
                auth_token: localStorage.getItem('auth_token')
              })
            });
            const spJson = await spRes.json().catch(() => null);
            if (!spJson || spJson.status !== 'success') {
              setToast({ message: t('Account created but password could not be set — use Forgot Password.'), type: 'info' });
            }
          } catch {
            setToast({ message: t('Account created but password could not be set — use Forgot Password.'), type: 'info' });
          }
        }
        if (formData.pincode) {
          localStorage.setItem('user_location_value', formData.pincode);
          localStorage.setItem('user_location_type', 'pincode');
          localStorage.setItem('user_location_name', formData.city ? `${formData.city} (${formData.pincode})` : formData.pincode);
        }
        localStorage.setItem('user_type', 'BENEFICIARY');
        localStorage.setItem('beneficiary_id', savedId);
        // Cache identity so booking forms can prefill instantly
        localStorage.setItem('user_name', `${formData.first_name || ''} ${formData.last_name || ''}`.trim());
        localStorage.setItem('user_mobile', formData.mobile || phoneNumber || '');
        setToast({ message: existingUser ? t('Profile updated.') : t('Registration completed.'), type: 'success' });
        navigate('/home');
      } else {
        setError(json.message || t('Registration failed.'));
      }
    } catch {
      setError(t('Network error during registration.'));
    } finally {
      setLoading(false);
    }
  };

  const handleCaregiverSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (regPassword && regPassword.length < 6) {
      setError(t('Password must be at least 6 characters, or leave it blank to set one later.'));
      return;
    }
    const slotPattern = /^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/;
    for (const dayItem of caregiverData.availability.filter((a: any) => a.active)) {
      for (const slot of (dayItem.slots || [])) {
        if (!slotPattern.test(slot)) {
          setError(`${t('Invalid time slot')} "${slot}" ${t('for')} ${dayItem.day}. ${t('Use the format 09:00-13:00.')}`);
          return;
        }
      }
    }
    setLoading(true);
    setError('');
    try {
      const url = existingUser ? `/api/caregivers/${existingUser.id}` : '/api/caregivers';
      const method = existingUser ? 'PUT' : 'POST';

      // Logo belongs inside profile, not at the payload top level.
      const { logo, ...caregiverRest } = caregiverData;

      const payload = {
        ...caregiverRest,
        profile_type: caregiverProfileType,
        mobile: phoneNumber,
        profile: {
          ...caregiverData,
          logo,
          registration_number: caregiverData.registration_number || caregiverData.license_number,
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
        qualifications: caregiverData.qualification_id
          ? [
            {
              qualification_id: caregiverData.qualification_id,
              year_of_passing: new Date().getFullYear(),
              institute_name: 'Verified via MoDaaktar'
            }
          ]
          : [],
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
        const savedId = existingUser ? existingUser.id : json.id;
        if (regPassword.length >= 6) {
          try {
            const spRes = await fetch('/api/auth/set-password', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: savedId,
                userType: 'CAREGIVER',
                password: regPassword,
                auth_token: localStorage.getItem('auth_token')
              })
            });
            const spJson = await spRes.json().catch(() => null);
            if (!spJson || spJson.status !== 'success') {
              setToast({ message: t('Account created but password could not be set — use Forgot Password.'), type: 'info' });
            }
          } catch {
            setToast({ message: t('Account created but password could not be set — use Forgot Password.'), type: 'info' });
          }
        }
        if (caregiverData.pincode) {
          localStorage.setItem('user_location_value', caregiverData.pincode);
          localStorage.setItem('user_location_type', 'pincode');
          localStorage.setItem('user_location_name', caregiverData.city ? `${caregiverData.city} (${caregiverData.pincode})` : caregiverData.pincode);
        }
        localStorage.setItem('user_type', 'CAREGIVER');
        localStorage.setItem('caregiver_id', savedId);
        setToast({ message: existingUser ? t('Profile updated.') : t('Caregiver registration completed.'), type: 'success' });
        navigate('/home');
      } else {
        setError(json.message || t('Submission failed.'));
      }
    } catch {
      setError(t('Network error during submission.'));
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

  const captureGeolocation = () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCaregiverData(prev => ({
            ...prev,
            latitude: pos.coords.latitude.toString(),
            longitude: pos.coords.longitude.toString()
          }));
          setToast({ message: t('Location coordinates captured.'), type: 'success' });
        },
        () => {
          setToast({ message: t('Unable to retrieve your location. Check browser permissions.'), type: 'error' });
        },
        { timeout: 10000, enableHighAccuracy: true }
      );
    } else {
      setToast({ message: t('Geolocation is not supported by your browser.'), type: 'error' });
    }
  };

  const isFormView = view === 'BENEFICIARY_FORM' || view === 'CAREGIVER_INDIVIDUAL_FORM' || view === 'CAREGIVER_BUSINESS_FORM';

  const errorBanner = error ? (
    <div role="alert" className="p-3 bg-emergency/10 border border-emergency/25 rounded-xl flex items-start gap-2.5">
      <AlertCircle className="w-4 h-4 text-emergency shrink-0 mt-0.5" />
      <p className="text-emergency text-xs font-semibold leading-relaxed">{error}</p>
    </div>
  ) : null;

  const testModeBanner = testMode ? (
    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-center gap-2">
      <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
      <span className="text-[11px] font-bold text-amber-800">{t('Test Mode Active · Use OTP:')}</span>
      <code className="px-1.5 py-0.5 bg-amber-100 rounded text-[11px] font-mono font-bold text-amber-900">111111</code>
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:py-10 flex flex-col items-center justify-center">
      <div id="recaptcha-container"></div>

      {cropperConfig.show && cropperConfig.image && (
        <ImageCropperModal
          image={cropperConfig.image}
          onCropComplete={handleCropComplete}
          onCancel={() => setCropperConfig({ show: false, image: null, field: '', type: '' })}
        />
      )}

      {/* Brand Header on Auth/Selection Views */}
      {!isFormView && (
        <div className="flex flex-col items-center mb-6">
          {settings?.login_logo ? (
            <BrandAssetImage
              src={settings.login_logo}
              alt={settings?.org_name || 'MoDaaktar'}
              className="h-20 w-auto object-contain mb-2"
            />
          ) : (
            <div className="w-16 h-16 bg-primary/10 border border-primary/15 rounded-2xl flex items-center justify-center mb-2">
              <Phone className="w-8 h-8 text-primary" />
            </div>
          )}
        </div>
      )}

      {/* LOGIN VIEW */}
      {view === 'LOGIN' && (
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <h1 className="font-heading text-2xl font-bold text-slate-900 tracking-tight">
              {settings?.org_name || 'MoDaaktar'} {t('Sign In')}
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              {t('Sign in with OTP or your mobile, WhatsApp, or email & password.')}
            </p>
          </div>

          {/* Segmented Android-style Mode Switcher */}
          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200/60">
            <button
              type="button"
              onClick={() => { setLoginMode('OTP'); setError(''); }}
              className={cn(
                "h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all",
                loginMode === 'OTP' ? "bg-white text-primary shadow-xs" : "text-slate-500 hover:text-slate-800"
              )}
            >
              <Phone className="w-3.5 h-3.5" /> {t('Mobile OTP')}
            </button>
            <button
              type="button"
              onClick={() => { setLoginMode('PASSWORD'); setConfirmationResult(null); setError(''); }}
              className={cn(
                "h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all",
                loginMode === 'PASSWORD' ? "bg-white text-primary shadow-xs" : "text-slate-500 hover:text-slate-800"
              )}
            >
              <Lock className="w-3.5 h-3.5" /> {t('Password Login')}
            </button>
          </div>

          {testModeBanner}
          {errorBanner}

          {loginMode === 'OTP' ? (
            !confirmationResult ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSignInSubmit('LOGIN');
                }}
                className="space-y-4"
              >
                <div>
                  <label className={labelCls}>{t('Mobile Number')}</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder={t('Enter 10-digit mobile number')}
                      className={cn(inputCls, "pl-12 h-11")}
                    />
                  </div>
                </div>

                <Button
                  fullWidth
                  type="submit"
                  loading={loading}
                  className="h-11 text-xs font-bold rounded-xl"
                >
                  {t('Send OTP')} <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onOTPVerify('BENEFICIARY');
                }}
                className="space-y-4"
              >
                <div>
                  <label className={labelCls}>{t('Enter 6-Digit OTP')}</label>
                  <p className="text-[11px] text-slate-500 mb-2">{t('Sent to')} +91 {phoneNumber}</p>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={cn(inputCls, "h-12 text-center text-lg font-bold tracking-[0.4em]")}
                    maxLength={6}
                  />
                </div>

                <Button
                  fullWidth
                  type="submit"
                  loading={loading}
                  className="h-11 text-xs font-bold rounded-xl bg-success hover:opacity-90 shadow-success/20"
                >
                  {t('Verify & Sign In')} <CheckCircle2 className="w-4 h-4 ml-1.5" />
                </Button>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => { setConfirmationResult(null); setOtp(''); setError(''); }}
                    className="text-xs font-semibold text-slate-500 hover:text-primary transition-colors"
                  >
                    {t('Change Number')}
                  </button>
                  <button
                    type="button"
                    disabled={resending || loading}
                    onClick={() => handleResendOtp('LOGIN')}
                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-50 disabled:hover:no-underline disabled:cursor-not-allowed"
                  >
                    {resending ? t('Resending…') : t('Resend OTP')}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className={labelCls}>{t('Mobile, WhatsApp, or Email')}</label>
                <input
                  type="text"
                  value={altIdentifier}
                  onChange={(e) => setAltIdentifier(e.target.value)}
                  placeholder={t('e.g. 9876543210 or name@example.com')}
                  className={cn(inputCls, "h-11")}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-600">{t('Password')}</label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotIdentifier(altIdentifier);
                      setForgotCodeSent(false);
                      setForgotHint('');
                      goToView('FORGOT_PASSWORD');
                    }}
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    {t('Forgot Password?')}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showAltPassword ? 'text' : 'password'}
                    value={altPassword}
                    onChange={(e) => setAltPassword(e.target.value)}
                    placeholder={t('Enter your password')}
                    className={cn(inputCls, "h-11 pr-10")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAltPassword(!showAltPassword)}
                    aria-label={showAltPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showAltPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button fullWidth type="submit" loading={loading} className="h-11 text-xs font-bold rounded-xl">
                {t('Sign In')} <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          )}

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100" />
            </div>
            <div className="relative flex justify-center text-[11px] font-semibold">
              <span className="bg-white px-3 text-slate-400">{t('New to')} {settings?.org_name || 'MoDaaktar'}?</span>
            </div>
          </div>

          <Button
            fullWidth
            type="button"
            onClick={() => goToView('REGISTRY_TYPE')}
            className="h-11 text-xs font-bold rounded-xl bg-slate-50 border border-slate-200 text-slate-700 shadow-none hover:bg-slate-100"
          >
            {t('Create an Account')}
          </Button>
        </div>
      )}

      {/* FORGOT PASSWORD VIEW */}
      {view === 'FORGOT_PASSWORD' && (
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2">
              <KeyRound className="w-5 h-5" />
            </div>
            <h2 className="font-heading text-xl font-bold text-slate-900">{t('Reset Password')}</h2>
            <p className="text-xs text-slate-500">
              {forgotCodeSent ? forgotHint : t('Recover access using your registered mobile, WhatsApp, or email.')}
            </p>
          </div>

          {testModeBanner}
          {errorBanner}

          {!forgotCodeSent ? (
            <form onSubmit={handleForgotSendCode} className="space-y-4">
              <div>
                <label className={labelCls}>{t('Registered Mobile, WhatsApp, or Email')}</label>
                <input
                  type="text"
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  placeholder={t('Enter mobile, WhatsApp, or email')}
                  className={cn(inputCls, "h-11")}
                />
              </div>
              <Button fullWidth type="submit" loading={loading} className="h-11 text-xs font-bold rounded-xl">
                {t('Send Verification Code')} <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          ) : (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <label className={labelCls}>{t('6-Digit Verification Code')}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className={cn(inputCls, "h-11 text-center text-base font-bold tracking-[0.4em]")}
                />
              </div>
              <div>
                <label className={labelCls}>{t('New Password')}</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('Minimum 6 characters')}
                  className={cn(inputCls, "h-11")}
                />
              </div>
              <Button fullWidth type="submit" loading={loading} className="h-11 text-xs font-bold rounded-xl bg-success">
                {t('Save New Password')} <CheckCircle2 className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          )}

          <button
            type="button"
            onClick={() => goToView('LOGIN')}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {t('Back to Sign In')}
          </button>
        </div>
      )}

      {/* REGISTRY TYPE SELECTION */}
      {view === 'REGISTRY_TYPE' && (
        <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <h2 className="font-heading text-2xl font-bold text-slate-900 tracking-tight">{t('Create Account')}</h2>
            <p className="text-xs text-slate-500 font-medium">{t('Choose how you want to use')} {settings?.org_name || 'MoDaaktar'}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => { setRegistryType('BENEFICIARY'); goToView('BENEFICIARY_VERIFY'); }}
              className="group p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl text-left hover:bg-white hover:border-primary hover:shadow-md transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Users className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-slate-900 mb-1">{t('Beneficiary')}</div>
              <p className="text-[11px] text-slate-500 leading-relaxed">{t('For patients & families looking for doctors, clinics, and care.')}</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setRegistryType('CAREGIVER');
                goToView('CAREGIVER_TYPE_SELECTION');
                fetchMasters();
              }}
              className="group p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl text-left hover:bg-white hover:border-success hover:shadow-md transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-slate-900 mb-1">{t('Caregiver / Provider')}</div>
              <p className="text-[11px] text-slate-500 leading-relaxed">{t('For doctors, nurses, clinics, labs, pharmacies & ambulances.')}</p>
            </button>
          </div>

          <button
            type="button"
            onClick={() => goToView('LOGIN')}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition-colors pt-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {t('Back to Login')}
          </button>
        </div>
      )}

      {/* BENEFICIARY MOBILE VERIFY */}
      {view === 'BENEFICIARY_VERIFY' && (
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
              {t('Step 1 of 2 · Beneficiary Registration')}
            </span>
            <h2 className="font-heading text-xl font-bold text-slate-900">{t('Verify Mobile Number')}</h2>
            <p className="text-xs text-slate-500">{t('We will send a 6-digit verification code.')}</p>
          </div>

          {testModeBanner}
          {errorBanner}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSignInSubmit('BENEFICIARY_OTP');
            }}
            className="space-y-4"
          >
            <div>
              <label className={labelCls}>{t('Mobile Number')}</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">+91</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder={t('Enter 10-digit mobile number')}
                  className={cn(inputCls, "pl-12 h-11")}
                />
              </div>
            </div>

            <Button fullWidth type="submit" loading={loading} className="h-11 text-xs font-bold rounded-xl">
              {t('Send Verification OTP')} <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>

            <button
              type="button"
              onClick={() => goToView('REGISTRY_TYPE')}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {t('Change Account Type')}
            </button>
          </form>
        </div>
      )}

      {/* BENEFICIARY OTP */}
      {view === 'BENEFICIARY_OTP' && (
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
              {t('Step 1 of 2 · Verification')}
            </span>
            <h2 className="font-heading text-xl font-bold text-slate-900">{t('Enter Security Code')}</h2>
            <p className="text-xs text-slate-500">{t('Sent to')} +91 {phoneNumber}</p>
          </div>

          {testModeBanner}
          {errorBanner}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onOTPVerify('BENEFICIARY');
            }}
            className="space-y-4"
          >
            <div>
              <label className={labelCls}>{t('6-Digit OTP')}</label>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className={cn(inputCls, "h-12 text-center text-lg font-bold tracking-[0.4em]")}
                maxLength={6}
              />
            </div>

            <Button fullWidth type="submit" loading={loading} className="h-11 text-xs font-bold rounded-xl bg-success shadow-success/20">
              {t('Verify & Continue')} <CheckCircle2 className="w-4 h-4 ml-1.5" />
            </Button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToView('BENEFICIARY_VERIFY')}
                className="text-xs font-semibold text-slate-500 hover:text-primary transition-colors"
              >
                {t('Change Number')}
              </button>
              <button
                type="button"
                disabled={resending || loading}
                onClick={() => handleResendOtp('BENEFICIARY_OTP')}
                className="text-xs font-semibold text-primary hover:underline disabled:opacity-50 disabled:hover:no-underline disabled:cursor-not-allowed"
              >
                {resending ? t('Resending…') : t('Resend OTP')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CAREGIVER CATEGORY SELECTION */}
      {view === 'CAREGIVER_TYPE_SELECTION' && (
        <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-bold">
              {t('Step 1 of 3 · Caregiver Registration')}
            </span>
            <h2 className="font-heading text-2xl font-bold text-slate-900">{t('Select Provider Category')}</h2>
            <p className="text-xs text-slate-500">{t('Choose the category that best describes your practice or facility.')}</p>
          </div>

          {mastersLoading && caregiverTypes.length === 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {caregiverTypes.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => {
                    setCaregiverData(prev => ({ ...prev, caregiver_type_id: type.id }));
                    setCaregiverProfileType(BUSINESS_CAREGIVER_TYPES.includes(type.name) ? 'BUSINESS' : 'INDIVIDUAL');
                    goToView('CAREGIVER_VERIFY');
                  }}
                  className="group p-4 sm:p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl text-center flex flex-col items-center justify-center hover:bg-white hover:border-success hover:shadow-md transition-all text-slate-700 hover:text-success"
                >
                  <div className="w-12 h-12 bg-white border border-slate-200/70 rounded-xl flex items-center justify-center mb-3 group-hover:scale-105 group-hover:bg-success/5 transition-all">
                    {type.name === 'Diagnostic Center' && <Microscope className="w-6 h-6" />}
                    {type.name === 'Hospital / Nursing Home / Clinic' && <Building2 className="w-6 h-6" />}
                    {type.name === 'Drug Store' && <Pill className="w-6 h-6" />}
                    {type.name === 'Ambulance' && <Truck className="w-6 h-6" />}
                    {type.name === 'Mortuary Van' && <Skull className="w-6 h-6" />}
                    {!BUSINESS_CAREGIVER_TYPES.includes(type.name) && <UserCircle className="w-6 h-6" />}
                  </div>
                  <div className="text-xs font-bold leading-snug">{type.name}</div>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => goToView('REGISTRY_TYPE')}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition-colors pt-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {t('Back to Account Type')}
          </button>
        </div>
      )}

      {/* CAREGIVER MOBILE VERIFY */}
      {view === 'CAREGIVER_VERIFY' && (
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-bold">
              {t('Step 2 of 3 ·')} {t(caregiverProfileType === 'BUSINESS' ? 'Facility / Business' : 'Individual Provider')}
            </span>
            <h2 className="font-heading text-xl font-bold text-slate-900">{t('Verify Mobile Number')}</h2>
            <p className="text-xs text-slate-500">{t('Enter the mobile number for your provider account.')}</p>
          </div>

          {testModeBanner}
          {errorBanner}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSignInSubmit('CAREGIVER_OTP');
            }}
            className="space-y-4"
          >
            <div>
              <label className={labelCls}>{t('Mobile Number')}</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">+91</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder={t('Enter 10-digit mobile number')}
                  className={cn(inputCls, "pl-12 h-11")}
                />
              </div>
            </div>

            <Button fullWidth type="submit" loading={loading} className="h-11 text-xs font-bold rounded-xl">
              {t('Send Verification OTP')} <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>

            <button
              type="button"
              onClick={() => goToView('CAREGIVER_TYPE_SELECTION')}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {t('Change Category')}
            </button>
          </form>
        </div>
      )}

      {/* CAREGIVER OTP */}
      {view === 'CAREGIVER_OTP' && (
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-bold">
              {t('Step 2 of 3 · Verification')}
            </span>
            <h2 className="font-heading text-xl font-bold text-slate-900">{t('Enter Security Code')}</h2>
            <p className="text-xs text-slate-500">{t('Sent to')} +91 {phoneNumber}</p>
          </div>

          {testModeBanner}
          {errorBanner}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onOTPVerify('CAREGIVER');
            }}
            className="space-y-4"
          >
            <div>
              <label className={labelCls}>{t('6-Digit OTP')}</label>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className={cn(inputCls, "h-12 text-center text-lg font-bold tracking-[0.4em]")}
                maxLength={6}
              />
            </div>

            <Button fullWidth type="submit" loading={loading} className="h-11 text-xs font-bold rounded-xl bg-success shadow-success/20">
              {t('Verify & Continue')} <CheckCircle2 className="w-4 h-4 ml-1.5" />
            </Button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToView('CAREGIVER_VERIFY')}
                className="text-xs font-semibold text-slate-500 hover:text-primary transition-colors"
              >
                {t('Change Number')}
              </button>
              <button
                type="button"
                disabled={resending || loading}
                onClick={() => handleResendOtp('CAREGIVER_OTP')}
                className="text-xs font-semibold text-primary hover:underline disabled:opacity-50 disabled:hover:no-underline disabled:cursor-not-allowed"
              >
                {resending ? t('Resending…') : t('Resend OTP')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CAREGIVER PROFILE TYPE FALLBACK */}
      {view === 'CAREGIVER_PROFILE_TYPE' && (
        <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200/70 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <h2 className="font-heading text-2xl font-bold text-slate-900">{t('Profile Setup')}</h2>
            <p className="text-xs text-slate-500">{t('Select your provider profile type')}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => { setCaregiverProfileType('INDIVIDUAL'); goToView('CAREGIVER_INDIVIDUAL_FORM'); }}
              className="group p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl text-left hover:bg-white hover:border-primary hover:shadow-md transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3">
                <UserCircle className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-slate-900 mb-1">{t('Individual Profile')}</div>
              <p className="text-[11px] text-slate-500">{t('Doctor, Nurse, Physiotherapist, etc.')}</p>
            </button>

            <button
              type="button"
              onClick={() => { setCaregiverProfileType('BUSINESS'); goToView('CAREGIVER_BUSINESS_FORM'); }}
              className="group p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl text-left hover:bg-white hover:border-success hover:shadow-md transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center mb-3">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-slate-900 mb-1">{t('Facility / Business')}</div>
              <p className="text-[11px] text-slate-500">{t('Hospital, Clinic, Diagnostic Lab, Pharmacy')}</p>
            </button>
          </div>
        </div>
      )}

      {/* BENEFICIARY REGISTRATION FORM */}
      {view === 'BENEFICIARY_FORM' && (
        <div className="w-full max-w-3xl space-y-5 py-4">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-slate-900 leading-tight">{t('Beneficiary Registration')}</h2>
                <p className="text-xs text-slate-500">{t('Complete your personal and address details.')}</p>
              </div>
            </div>
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-full bg-success/10 text-success text-[11px] font-bold">
              {t('Mobile Verified')}
            </span>
          </div>

          <form onSubmit={handleRegisterSubmit} className="space-y-5">
            {errorBanner}

            {/* Photo & Identity */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Personal Details')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Basic information for your patient profile.')}</p>
              </div>

              <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/70">
                <div className="relative shrink-0">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center">
                    {formData.profile_photo ? (
                      <img src={formData.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle className="w-7 h-7 text-slate-300" />
                    )}
                  </div>
                  <label className="absolute -bottom-1.5 -right-1.5 w-6 h-6 bg-primary text-white rounded-lg flex items-center justify-center cursor-pointer shadow-md hover:scale-105 transition-transform border-2 border-white">
                    <Pencil className="w-3 h-3" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange(e, 'profile_photo', 'BENEFICIARY')} />
                  </label>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('Profile Photo')}</h4>
                  <p className="text-[11px] text-slate-500">{t('Optional clear photo for easy identification.')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t('Title / Salutation *')}</label>
                  <select required value={String(formData.salutation_id ?? '')} onChange={e => setFormData({ ...formData, salutation_id: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Title...')}</option>
                    {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Gender *')}</label>
                  <select required value={formData.gender} onChange={e => setFormData({ ...formData, gender: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Gender...')}</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('First Name *')}</label>
                  <input type="text" required value={formData.first_name} onChange={e => setFormData({ ...formData, first_name: e.target.value })} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Last Name *')}</label>
                  <input type="text" required value={formData.last_name} onChange={e => setFormData({ ...formData, last_name: e.target.value })} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Date of Birth')}</label>
                  <DatePicker
                    value={formData.dob}
                    onChange={val => setFormData({ ...formData, dob: val })}
                    className="h-10"
                    placeholder={t('Select birth date')}
                  />
                </div>

                <div>
                  <label className={labelCls}>{t('Blood Group *')}</label>
                  <select required value={String(formData.blood_group_id ?? '')} onChange={e => setFormData({ ...formData, blood_group_id: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Blood Group...')}</option>
                    {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Verified Mobile')}</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">+91</span>
                    <input
                      type="tel"
                      readOnly
                      value={formData.mobile || phoneNumber}
                      className={cn(readonlyInputCls, "pl-11")}
                      title={t('Mobile cannot be changed after verification')}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>{t('Email Address *')}</label>
                  <input type="email" required value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} className={inputCls} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>{t('Set Password (Optional — for Password Login)')}</label>
                  <input type="password" value={regPassword} onChange={e => setRegPassword(e.target.value)} placeholder={t('Minimum 6 characters')} className={inputCls} />
                </div>
              </div>
            </section>

            {/* Address */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Location & Address')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Enter your 6-digit pincode to auto-fill city, district, and state.')}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t('Pincode *')}</label>
                  <input type="text" inputMode="numeric" required maxLength={6} value={formData.pincode} onChange={e => handlePincodeChange(e.target.value, 'BENEFICIARY')} className={inputCls} placeholder={t('e.g. 751001')} />
                </div>

                <div>
                  <label className={labelCls}>{t('City / Village')}</label>
                  <input type="text" readOnly value={formData.city} className={readonlyInputCls} placeholder={t('Auto-filled from pincode')} />
                </div>

                <div>
                  <label className={labelCls}>{t('District')}</label>
                  <input type="text" readOnly value={formData.district} className={readonlyInputCls} placeholder={t('Auto-filled from pincode')} />
                </div>

                <div>
                  <label className={labelCls}>{t('State')}</label>
                  <input type="text" readOnly value={formData.state} className={readonlyInputCls} placeholder={t('Auto-filled from pincode')} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>{t('Full Residential Address *')}</label>
                  <textarea required value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} rows={2} className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs font-semibold text-slate-800 resize-none focus:outline-none focus:bg-white focus:border-primary transition-colors" placeholder={t('House no, street, landmark...')} />
                </div>
              </div>
            </section>

            <Button fullWidth loading={loading} type="submit" className="h-12 text-xs font-bold rounded-xl shadow-md shadow-primary/15">
              {t('Complete Registration')} <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </form>
        </div>
      )}

      {/* INDIVIDUAL CAREGIVER REGISTRATION FORM */}
      {view === 'CAREGIVER_INDIVIDUAL_FORM' && (
        <div className="w-full max-w-3xl space-y-5 py-4">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-slate-900 leading-tight">{t('Individual Caregiver Registration')}</h2>
                <p className="text-xs text-slate-500">{t('Complete your personal, clinical, and practice details.')}</p>
              </div>
            </div>
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-full bg-success/10 text-success text-[11px] font-bold">
              {t('Step 3 of 3')}
            </span>
          </div>

          <form onSubmit={handleCaregiverSubmit} className="space-y-5">
            {errorBanner}

            {/* Personal & Photo */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Personal & Role Details')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Your name, photo, and basic identity details.')}</p>
              </div>

              <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/70">
                <div className="relative shrink-0">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center">
                    {caregiverData.profile_photo ? (
                      <img src={caregiverData.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle className="w-7 h-7 text-slate-300" />
                    )}
                  </div>
                  <label className="absolute -bottom-1.5 -right-1.5 w-6 h-6 bg-primary text-white rounded-lg flex items-center justify-center cursor-pointer shadow-md hover:scale-105 transition-transform border-2 border-white">
                    <Pencil className="w-3 h-3" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange(e, 'profile_photo', 'CAREGIVER')} />
                  </label>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('Profile Photo')}</h4>
                  <p className="text-[11px] text-slate-500">{t('Shown on your public caregiver card for patient trust.')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t('Provider Category *')}</label>
                  <select required value={caregiverData.caregiver_type_id} onChange={e => setCaregiverData({ ...caregiverData, caregiver_type_id: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Category...')}</option>
                    {caregiverTypes.filter(t => !BUSINESS_CAREGIVER_TYPES.includes(t.name)).map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Title / Salutation *')}</label>
                  <select required value={String(caregiverData.salutation_id ?? '')} onChange={e => setCaregiverData({ ...caregiverData, salutation_id: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Salutation...')}</option>
                    {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('First Name *')}</label>
                  <input type="text" required value={caregiverData.first_name} onChange={e => setCaregiverData({ ...caregiverData, first_name: e.target.value })} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Last Name *')}</label>
                  <input type="text" required value={caregiverData.last_name} onChange={e => setCaregiverData({ ...caregiverData, last_name: e.target.value })} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Gender *')}</label>
                  <select required value={caregiverData.gender} onChange={e => setCaregiverData({ ...caregiverData, gender: e.target.value })} className={inputCls}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Date of Birth')}</label>
                  <DatePicker
                    value={caregiverData.dob}
                    onChange={val => setCaregiverData({ ...caregiverData, dob: val })}
                    className="h-10"
                    placeholder={t('Select birth date')}
                  />
                </div>

                <div>
                  <label className={labelCls}>{t('Blood Group *')}</label>
                  <select required value={String(caregiverData.blood_group_id ?? '')} onChange={e => setCaregiverData({ ...caregiverData, blood_group_id: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Blood Group...')}</option>
                    {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Verified Mobile')}</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">+91</span>
                    <input type="tel" readOnly value={phoneNumber} className={cn(readonlyInputCls, "pl-11")} />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>{t('Email Address *')}</label>
                  <input type="email" required value={caregiverData.email} onChange={e => setCaregiverData({ ...caregiverData, email: e.target.value })} className={inputCls} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>{t('Set Password (Optional — for Password Login)')}</label>
                  <input type="password" value={regPassword} onChange={e => setRegPassword(e.target.value)} placeholder={t('Minimum 6 characters')} className={inputCls} />
                </div>
              </div>
            </section>

            {/* Clinical Credentials & Specialities */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Qualifications & Specialities')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Credentials and medical specialities you offer.')}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t('Profession *')}</label>
                  <input type="text" required value={caregiverData.profession} onChange={e => setCaregiverData({ ...caregiverData, profession: e.target.value })} placeholder={t('e.g. General Physician, Nurse')} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Qualification *')}</label>
                  <select required value={caregiverData.qualification_id} onChange={e => setCaregiverData({ ...caregiverData, qualification_id: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Qualification...')}</option>
                    {qualifications.map(q => <option key={q.id} value={q.id}>{q.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Experience *')}</label>
                  <select required value={caregiverData.experience_years} onChange={e => setCaregiverData({ ...caregiverData, experience_years: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Experience...')}</option>
                    {EXPERIENCE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Govt Registration No *')}</label>
                  <input type="text" required value={caregiverData.registration_number} onChange={e => setCaregiverData({ ...caregiverData, registration_number: e.target.value })} className={cn(inputCls, "font-mono")} />
                </div>
              </div>

              <div>
                <label className={labelCls}>{t('Speciality Categories')}</label>
                <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  {specialityTypes.map(st => {
                    const selected = caregiverData.speciality_type_ids.includes(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const current = caregiverData.speciality_type_ids;
                          setCaregiverData({
                            ...caregiverData,
                            speciality_type_ids: selected ? current.filter(id => id !== st.id) : [...current, st.id]
                          });
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors",
                          selected
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 border border-slate-200 hover:border-primary/40"
                        )}
                      >
                        {st.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {caregiverData.speciality_type_ids.length > 0 && (
                <div>
                  <label className={labelCls}>{t('Specialities')}</label>
                  <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    {allSpecialities
                      .filter(s => caregiverData.speciality_type_ids.includes(s.speciality_type_id ?? s.type_id))
                      .map(s => {
                        const selected = caregiverData.speciality_ids.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              const current = caregiverData.speciality_ids;
                              setCaregiverData({
                                ...caregiverData,
                                speciality_ids: selected ? current.filter(id => id !== s.id) : [...current, s.id]
                              });
                            }}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors",
                              selected
                                ? "bg-success text-white shadow-xs"
                                : "bg-white text-slate-600 border border-slate-200 hover:border-success/40"
                            )}
                          >
                            {s.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </section>

            {/* Weekly Availability */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Weekly Availability')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Select the days and time slots you are available.')}</p>
              </div>

              <div className="space-y-2.5">
                {caregiverData.availability.map((item, idx) => (
                  <div key={item.day} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200/70 rounded-xl">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={!!item.active}
                        onChange={(checked) => {
                          const next = [...caregiverData.availability];
                          next[idx].active = checked;
                          setCaregiverData({ ...caregiverData, availability: next });
                        }}
                        aria-label={`Toggle ${item.day}`}
                      />
                      <span className="text-xs font-bold text-slate-700 min-w-[84px]">{item.day}</span>
                    </div>
                    {item.active && (
                      <input
                        type="text"
                        value={item.slots.join(', ')}
                        placeholder={t('e.g. 09:00-13:00, 16:00-20:00')}
                        onChange={e => {
                          const next = [...caregiverData.availability];
                          next[idx].slots = e.target.value.split(',').map(s => s.trim());
                          setCaregiverData({ ...caregiverData, availability: next });
                        }}
                        className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 w-full sm:w-56"
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Practice Address & Coordinates */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">{t('Practice Location')}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">{t('Address and GPS coordinates for nearby patient discovery.')}</p>
                </div>
                <button
                  type="button"
                  onClick={captureGeolocation}
                  className="self-start sm:self-auto flex items-center gap-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5" /> {t('Detect Current Location')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t('Area Pincode *')}</label>
                  <input type="text" inputMode="numeric" required maxLength={6} value={caregiverData.pincode} onChange={e => handlePincodeChange(e.target.value, 'CAREGIVER')} className={inputCls} placeholder={t('e.g. 751001')} />
                </div>

                <div>
                  <label className={labelCls}>{t('City / Village')}</label>
                  <input type="text" readOnly value={caregiverData.city} className={readonlyInputCls} placeholder={t('Auto-filled from pincode')} />
                </div>

                <div>
                  <label className={labelCls}>{t('District')}</label>
                  <input type="text" readOnly value={caregiverData.district} className={readonlyInputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('State')}</label>
                  <input type="text" readOnly value={caregiverData.state} className={readonlyInputCls} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>{t('Clinic / Practice Address *')}</label>
                  <textarea required value={caregiverData.address} onChange={e => setCaregiverData({ ...caregiverData, address: e.target.value })} rows={2} className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs font-semibold text-slate-800 resize-none focus:outline-none focus:bg-white focus:border-primary transition-colors" placeholder={t('Clinic name, street, landmark...')} />
                </div>

                <div>
                  <label className={labelCls}>{t('Latitude')}</label>
                  <input type="number" step="any" placeholder={t('e.g. 20.2961')} value={caregiverData.latitude} onChange={e => setCaregiverData({ ...caregiverData, latitude: e.target.value })} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Longitude')}</label>
                  <input type="number" step="any" placeholder={t('e.g. 85.8245')} value={caregiverData.longitude} onChange={e => setCaregiverData({ ...caregiverData, longitude: e.target.value })} className={inputCls} />
                </div>
              </div>
            </section>

            <Button fullWidth loading={loading} type="submit" className="h-12 text-xs font-bold rounded-xl shadow-md shadow-primary/15">
              {t('Submit Caregiver Application')} <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </form>
        </div>
      )}

      {/* BUSINESS / FACILITY CAREGIVER REGISTRATION FORM */}
      {view === 'CAREGIVER_BUSINESS_FORM' && (
        <div className="w-full max-w-3xl space-y-5 py-4">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-slate-900 leading-tight">{t('Facility / Business Registration')}</h2>
                <p className="text-xs text-slate-500">{t('Complete your organization, services, and location details.')}</p>
              </div>
            </div>
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-full bg-success/10 text-success text-[11px] font-bold">
              {t('Step 3 of 3')}
            </span>
          </div>

          <form onSubmit={handleCaregiverSubmit} className="space-y-5">
            {errorBanner}

            {/* Business Identity */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Organization Details')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Logo, facility category, and license number.')}</p>
              </div>

              <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/70">
                <div className="relative shrink-0">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center">
                    {caregiverData.logo ? (
                      <img src={caregiverData.logo} alt="Logo" className="w-full h-full object-cover" />
                    ) : (
                      <Building2 className="w-7 h-7 text-slate-300" />
                    )}
                  </div>
                  <label className="absolute -bottom-1.5 -right-1.5 w-6 h-6 bg-primary text-white rounded-lg flex items-center justify-center cursor-pointer shadow-md hover:scale-105 transition-transform border-2 border-white">
                    <Pencil className="w-3 h-3" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange(e, 'logo', 'CAREGIVER')} />
                  </label>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('Facility Logo')}</h4>
                  <p className="text-[11px] text-slate-500">{t('Displayed on search results and your profile page.')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t('Facility Category *')}</label>
                  <select required value={caregiverData.caregiver_type_id} onChange={e => setCaregiverData({ ...caregiverData, caregiver_type_id: e.target.value })} className={inputCls}>
                    <option value="">{t('Select Facility Type...')}</option>
                    {caregiverTypes.filter(t => BUSINESS_CAREGIVER_TYPES.includes(t.name)).map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>{t('Facility / Business Name *')}</label>
                  <input type="text" required value={caregiverData.business_name} onChange={e => setCaregiverData({ ...caregiverData, business_name: e.target.value })} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Clinical License Number *')}</label>
                  <input type="text" required value={caregiverData.license_number} onChange={e => setCaregiverData({ ...caregiverData, license_number: e.target.value })} className={cn(inputCls, "font-mono")} />
                </div>

                <div>
                  <label className={labelCls}>{t('Verified Mobile')}</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">+91</span>
                    <input type="tel" readOnly value={phoneNumber} className={cn(readonlyInputCls, "pl-11")} />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>{t('Business Email *')}</label>
                  <input type="email" required value={caregiverData.email} onChange={e => setCaregiverData({ ...caregiverData, email: e.target.value })} className={inputCls} />
                </div>
              </div>
            </section>

            {/* Specialities */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Specialities & Services')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Select the medical categories available at your facility.')}</p>
              </div>

              <div>
                <label className={labelCls}>{t('Speciality Categories')}</label>
                <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  {specialityTypes.map(st => {
                    const selected = caregiverData.speciality_type_ids.includes(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const current = caregiverData.speciality_type_ids;
                          setCaregiverData({
                            ...caregiverData,
                            speciality_type_ids: selected ? current.filter(id => id !== st.id) : [...current, st.id]
                          });
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors",
                          selected
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 border border-slate-200 hover:border-primary/40"
                        )}
                      >
                        {st.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {caregiverData.speciality_type_ids.length > 0 && (
                <div>
                  <label className={labelCls}>{t('Specialities')}</label>
                  <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    {allSpecialities
                      .filter(s => caregiverData.speciality_type_ids.includes(s.speciality_type_id ?? s.type_id))
                      .map(s => {
                        const selected = caregiverData.speciality_ids.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              const current = caregiverData.speciality_ids;
                              setCaregiverData({
                                ...caregiverData,
                                speciality_ids: selected ? current.filter(id => id !== s.id) : [...current, s.id]
                              });
                            }}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors",
                              selected
                                ? "bg-success text-white shadow-xs"
                                : "bg-white text-slate-600 border border-slate-200 hover:border-success/40"
                            )}
                          >
                            {s.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </section>

            {/* Operating Hours */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900">{t('Operating Hours')}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{t('Set the days and hours your facility is open.')}</p>
              </div>

              <div className="space-y-2.5">
                {caregiverData.availability.map((item, idx) => (
                  <div key={item.day} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200/70 rounded-xl">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={!!item.active}
                        onChange={(checked) => {
                          const next = [...caregiverData.availability];
                          next[idx].active = checked;
                          setCaregiverData({ ...caregiverData, availability: next });
                        }}
                        aria-label={`Toggle ${item.day}`}
                      />
                      <span className="text-xs font-bold text-slate-700 min-w-[84px]">{item.day}</span>
                    </div>
                    {item.active && (
                      <input
                        type="text"
                        value={item.slots.join(', ')}
                        placeholder={t('e.g. 09:00-21:00')}
                        onChange={e => {
                          const next = [...caregiverData.availability];
                          next[idx].slots = e.target.value.split(',').map(s => s.trim());
                          setCaregiverData({ ...caregiverData, availability: next });
                        }}
                        className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 w-full sm:w-56"
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Location */}
            <section className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">{t('Facility Location')}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">{t('Address and GPS coordinates for patient navigation.')}</p>
                </div>
                <button
                  type="button"
                  onClick={captureGeolocation}
                  className="self-start sm:self-auto flex items-center gap-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5" /> {t('Detect Current Location')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t('Operational Pincode *')}</label>
                  <input type="text" inputMode="numeric" required maxLength={6} value={caregiverData.pincode} onChange={e => handlePincodeChange(e.target.value, 'CAREGIVER')} className={inputCls} placeholder={t('e.g. 751001')} />
                </div>

                <div>
                  <label className={labelCls}>{t('City / Village')}</label>
                  <input type="text" readOnly value={caregiverData.city} className={readonlyInputCls} placeholder={t('Auto-filled from pincode')} />
                </div>

                <div>
                  <label className={labelCls}>{t('District')}</label>
                  <input type="text" readOnly value={caregiverData.district} className={readonlyInputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('State')}</label>
                  <input type="text" readOnly value={caregiverData.state} className={readonlyInputCls} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>{t('Facility Address *')}</label>
                  <textarea required value={caregiverData.address} onChange={e => setCaregiverData({ ...caregiverData, address: e.target.value })} rows={2} className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs font-semibold text-slate-800 resize-none focus:outline-none focus:bg-white focus:border-primary transition-colors" placeholder={t('Building, street, landmark...')} />
                </div>

                <div>
                  <label className={labelCls}>{t('Latitude')}</label>
                  <input type="number" step="any" placeholder={t('e.g. 20.2961')} value={caregiverData.latitude} onChange={e => setCaregiverData({ ...caregiverData, latitude: e.target.value })} className={inputCls} />
                </div>

                <div>
                  <label className={labelCls}>{t('Longitude')}</label>
                  <input type="number" step="any" placeholder={t('e.g. 85.8245')} value={caregiverData.longitude} onChange={e => setCaregiverData({ ...caregiverData, longitude: e.target.value })} className={inputCls} />
                </div>
              </div>
            </section>

            <Button fullWidth loading={loading} type="submit" className="h-12 text-xs font-bold rounded-xl shadow-md shadow-primary/15">
              {t('Complete Facility Registration')} <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </form>
        </div>
      )}

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
