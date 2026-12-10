import { useState, useEffect, useCallback, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Mail, Phone, MapPin, Pencil, X, LogOut,
  Stethoscope, GraduationCap, Clock, ShieldCheck, Lock, CalendarCheck, Building2,
  Calendar, MessageCircle, Upload, ExternalLink, Activity,
  LayoutGrid, UserCheck, Truck, Droplets, Zap
} from 'lucide-react';
import { Button, Badge } from '@/src/components/atoms/Components';
import { cn } from '@/src/lib/utils';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';
import { CaregiverForm } from '@/src/components/organisms/admin/CaregiverForm';
import BiometricSettingRow from '@/src/components/atoms/BiometricSettingRow';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const BUSINESS_TYPES = [
  'Diagnostic Center',
  'Hospital',
  'Hospital / Nursing Home / Clinic',
  'Drug Store',
  'Ambulance',
  'Mortuary Van'
];

// Mirrors the admin panel's openDocumentUrl: browsers block window.open() with
// large base64 data URLs, so data URLs are opened via a Blob URL instead.
function openDocumentUrl(dataUrl: string) {
  if (!dataUrl) return;
  if (!String(dataUrl).startsWith('data:')) {
    window.open(dataUrl, '_blank');
    return;
  }
  fetch(dataUrl)
    .then(res => res.blob())
    .then(blob => {
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        URL.revokeObjectURL(url);
      } else {
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    })
    .catch(() => { /* ignore */ });
}

function normalizeDob(raw: any): string {
  if (!raw) return '';
  const dob = new Date(raw);
  if (!isNaN(dob.getTime())) return dob.toISOString().split('T')[0];
  return String(raw).split('T')[0] || '';
}

function normalizeQualRow(q: any) {
  return {
    qualification_id: q?.qualification_id ?? '',
    year_of_passing: q?.year_of_passing ?? '',
    institute_name: q?.institute_name ?? '',
    registration_number: q?.registration_number ?? '',
    registration_authority: q?.registration_authority ?? '',
    other: q?.other ?? '',
  };
}

function normalizeVehicleRow(v: any) {
  return {
    vehicle_number: v?.vehicle_number ?? '',
    type: v?.type ?? '',
    model: v?.model ?? '',
    contact_number: v?.contact_number ?? '',
    city: v?.city ?? '',
    vehicle_image: v?.vehicle_image ?? '',
  };
}

// Renders "Regional USP / Highlight" text, turning [label](url) markdown links
// (inserted by the admin form's Add Link helper) into clickable anchors.
function renderAttractionText(text: string) {
  const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  const parts: Array<string | { label: string; url: string }> = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push({ label: m[1], url: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.map((p, i) =>
    typeof p === 'string'
      ? <span key={i}>{p}</span>
      : <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline break-all">{p.label}</a>
  );
}

// Accepts 'Mon', 'monday', 'Monday', etc. and returns the canonical full day
// name used by this screen ('Monday'...'Sunday'), or '' when unrecognized.
function normalizeDayName(raw: any): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';
  const full = WEEKDAYS.find(d => d.toLowerCase() === s);
  if (full) return full;
  const abbr = WEEKDAYS.find(d => d.slice(0, 3).toLowerCase() === s.slice(0, 3));
  return abbr || '';
}

function normalizeAvailabilityForEdit(rawAvail: any[]): { day: string; slots: string[]; active: boolean }[] {
  const byDay = new Map<string, string[]>();
  if (Array.isArray(rawAvail)) {
    rawAvail.forEach((node: any) => {
      if (node.day) {
        const legacyDay = normalizeDayName(node.day);
        if (legacyDay && node.active) byDay.set(legacyDay, Array.isArray(node.slots) ? node.slots : ['09:00-13:00']);
        return;
      }
      let days: string[] = [];
      if (Array.isArray(node.weekdays)) days = node.weekdays;
      else if (typeof node.weekdays === 'string') {
        try {
          const p = JSON.parse(node.weekdays);
          days = Array.isArray(p) ? p : node.weekdays.split(',');
        } catch {
          days = node.weekdays.split(',');
        }
      }
      let slots: string[] = [];
      const perDaySlots = new Map<string, string[]>();
      if (Number(node.is_24_7) === 1) {
        slots = ['Open 24/7'];
      } else {
        let rawSlots = node.time_slots;
        if (typeof rawSlots === 'string') {
          try { rawSlots = JSON.parse(rawSlots); } catch { rawSlots = rawSlots.split(','); }
        }
        if (Array.isArray(rawSlots)) {
          rawSlots.forEach((ts: any) => {
            if (typeof ts === 'string') {
              if (ts.trim()) slots.push(ts.trim());
              return;
            }
            if (ts?.start && ts?.end) {
              slots.push(`${ts.start}-${ts.end}`);
              return;
            }
            // Legacy onboarding shape: { day: 'Monday', slots: ['09:00-18:00'] }
            if (ts?.day && Array.isArray(ts.slots)) {
              const dayKey = normalizeDayName(ts.day);
              if (!dayKey) return;
              const daySlotList = ts.slots.map((s: any) => String(s).trim()).filter(Boolean);
              if (daySlotList.length > 0) perDaySlots.set(dayKey, daySlotList);
            }
          });
        }
      }
      days.map((d: any) => normalizeDayName(d)).filter(Boolean).forEach((d) => {
        const daySlots = perDaySlots.get(d) ?? slots;
        byDay.set(d, daySlots.length > 0 ? daySlots : ['09:00-13:00']);
      });
    });
  }

  return WEEKDAYS.map((day) => ({
    day,
    active: byDay.has(day),
    slots: byDay.get(day) || ['09:00-13:00', '16:00-20:00'],
  }));
}

function format12Hour(hhmm: string): string {
  const [hStr, mStr] = String(hhmm || '').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

function formatSlot12Hour(slot: string): string {
  if (!slot || slot === 'Open 24/7') return slot;
  const match = String(slot).match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
  if (!match) return slot;
  return `${format12Hour(match[1])} – ${format12Hour(match[2])}`;
}

export default function CaregiverProfile() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  // Confirm dialog handed to CaregiverForm as showConfirm (title, message, onConfirm).
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  const [profile, setProfile] = useState<any>(null);
  const [caregiverTypes, setCaregiverTypes] = useState<any[]>([]);
  const [qualifications, setQualifications] = useState<any[]>([]);
  const [allSpecialities, setAllSpecialities] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [specialityTypes, setSpecialityTypes] = useState<any[]>([]);
  const [diagnosticTypes, setDiagnosticTypes] = useState<any[]>([]);
  const [allDiagnosticServices, setAllDiagnosticServices] = useState<any[]>([]);
  const [facilityTypes, setFacilityTypes] = useState<any[]>([]);
  const [facilitiesMeta, setFacilitiesMeta] = useState<any[]>([]);
  const [doctorsMeta, setDoctorsMeta] = useState<any[]>([]);
  const [citiesMeta, setCitiesMeta] = useState<any[]>([]);

  // Password sheet state
  const [showPasswordSheet, setShowPasswordSheet] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const loadProfile = useCallback(async () => {
    const caregiverId = localStorage.getItem('caregiver_id');
    if (!caregiverId) return;
    setLoading(true);
    try {
      // Owner token scopes the bookings list to this caregiver.
      const authToken = localStorage.getItem('auth_token') || '';
      const authHeaders = authToken ? { 'X-Auth-Token': authToken } : undefined;
      const [pRes, ctRes, qRes, spRes, stRes, bgRes, bkRes, dtRes, dsRes, ftRes, facRes, docRes, cityRes, salRes] = await Promise.all([
        fetch(`/api/caregivers/${caregiverId}?includeInactive=true`, { headers: authHeaders }),
        fetch('/api/caregiver-types'),
        fetch('/api/qualifications'),
        fetch('/api/specialities'),
        fetch('/api/speciality-types'),
        fetch('/api/blood-groups'),
        fetch(`/api/bookings?caregiver_id=${caregiverId}`, { headers: authHeaders }),
        fetch('/api/diagnostic-types'),
        fetch('/api/diagnostic-services'),
        fetch('/api/facility-types'),
        fetch('/api/hospital-facilities'),
        fetch('/api/associatable-doctors'),
        fetch('/api/cities'),
        fetch('/api/salutations')
      ]);

      const [pJson, ctJson, qJson, spJson, stJson, bgJson, bkJson, dtJson, dsJson, ftJson, facJson, docJson, cityJson, salJson] = await Promise.all([
        pRes.json(), ctRes.json(), qRes.json(), spRes.json(), stRes.json(), bgRes.json(), bkRes.json(),
        dtRes.json(), dsRes.json(), ftRes.json(), facRes.json(), docRes.json(), cityRes.json(), salRes.json()
      ]);

      if (pJson.status === 'success') {
        const data = pJson.data;
        const firstLoc = data.availability?.[0] || {};
        setProfile({
          ...data,
          ...data.profile,
          id: data.id,
          date_of_birth: normalizeDob(data.profile?.date_of_birth),
          pincode: data.profile?.pincode || firstLoc.pincode || '',
          address: data.profile?.address || firstLoc.address || '',
          city: data.profile?.city || firstLoc.city || '',
          district: data.profile?.district || firstLoc.district || '',
          state: data.profile?.state || firstLoc.state || '',
          speciality_ids: data.specialities || [],
          diagnostic_service_ids: data.diagnostic_services || [],
          facility_ids: data.facilities || [],
          doctor_ids: data.associated_doctors || [],
          vehicles: Array.isArray(data.vehicles) ? data.vehicles.map(normalizeVehicleRow) : [],
          qualifications_list: Array.isArray(data.qualifications) ? data.qualifications.map(normalizeQualRow) : [],
          booking_phone: firstLoc.booking_phone || data.mobile || '',
          booking_whatsapp: firstLoc.booking_whatsapp || data.profile?.whatsapp || '',
          booking_form_url: firstLoc.booking_form_url || '',
          special_attraction: firstLoc.special_attraction || '',
          latitude: firstLoc.latitude ?? '',
          longitude: firstLoc.longitude ?? '',
          availability: normalizeAvailabilityForEdit(data.availability || [])
        });
      } else {
        setError('Profile not found.');
      }

      setCaregiverTypes(ctJson.data || []);
      setQualifications(qJson.data || []);
      setAllSpecialities(spJson.data || []);
      if (stJson.status === 'success') setSpecialityTypes(stJson.data || []);
      if (bgJson.status === 'success') setBloodGroups(bgJson.data || []);
      if (bkJson.status === 'success') setBookings(bkJson.data || []);
      if (dtJson.status === 'success') setDiagnosticTypes(dtJson.data || []);
      if (dsJson.status === 'success') setAllDiagnosticServices(dsJson.data || []);
      if (ftJson.status === 'success') setFacilityTypes(ftJson.data || []);
      if (facJson.status === 'success') setFacilitiesMeta(facJson.data || []);
      if (docJson.status === 'success') setDoctorsMeta(docJson.data || []);
      if (cityJson.status === 'success') setCitiesMeta(cityJson.data || []);
      if (salJson.status === 'success') setSalutations(salJson.data || []);
      } catch {
      setError('Could not load your professional profile.');
      } finally {
      setLoading(false);
      }
  }, []);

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

    loadProfile();
  }, [loadProfile, navigate]);

  // Edit mode is rendered by the admin's real CaregiverForm (timeline variant).
  const editCaregiverId = Number(localStorage.getItem('caregiver_id')) || null;

  const handleEditClose = () => {
    setIsEditing(false);
    // Refresh the profile view with whatever the form just saved.
    loadProfile();
  };

  // Maps the admin form's showAlert(title, message, tone) onto this screen's toast banner.
  const handleFormAlert = (title: string, message: string, tone?: string) => {
    setToast({
      message: tone === 'danger' ? `${title}: ${message}` : message,
      type: tone === 'danger' ? 'error' : 'success',
    });
  };

  // Maps the admin form's showConfirm(title, message, onConfirm) onto a local dialog.
  const handleFormConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmState({ title, message, onConfirm });
  };

  const handlePasswordSave = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setToast({ message: 'Password must be at least 6 characters.', type: 'error' });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          userType: 'CAREGIVER',
          password: newPassword,
          auth_token: localStorage.getItem('auth_token')
        })
      });
      const json = await res.json();
      if (json.status === 'success') {
        setToast({ message: 'Login password updated.', type: 'success' });
        setNewPassword('');
        setShowPasswordSheet(false);
      } else {
        setToast({ message: json.message || 'Failed to update password.', type: 'error' });
      }
    } catch {
      setToast({ message: 'Network error.', type: 'error' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('caregiver_id');
    localStorage.removeItem('user_type');
    navigate('/login');
  };

  if (loading) {
    return (
      <div className="bg-slate-50 min-h-screen p-4 space-y-4">
        <div className="h-32 bg-white rounded-3xl animate-pulse" />
        <div className="h-44 bg-white rounded-3xl animate-pulse" />
        <div className="h-36 bg-white rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="p-8 text-center bg-slate-50 min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-slate-600 font-semibold text-sm">{error || 'Session expired'}</p>
        <Button onClick={() => navigate('/login')}>Sign In Again</Button>
      </div>
    );
  }

  const currentType = caregiverTypes.find(t => Number(t.id) === Number(profile.caregiver_type_id));
  const typeName: string = currentType?.name || '';
  const isBusinessType = typeName ? BUSINESS_TYPES.includes(typeName) : Boolean(profile.business_name);
  // Type gating mirrors the admin CaregiverForm's step visibility.
  const isDiagCenter = typeName.includes('Diagnostic');
  const isHospitalType = typeName.includes('Hospital') || typeName.includes('Clinic');
  const isAmbulanceType = typeName.includes('Ambulance') || typeName.includes('Mortuary');
  const showSpecialities = !isDiagCenter && !isAmbulanceType;
  const showQualifications = !isBusinessType;
  const displayName = profile.business_name || `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Caregiver';
  const avatarPhoto = profile.profile_photo || profile.logo || profile.banner_photo;
  const activeDays = (profile.availability || []).filter((a: any) => a.active);
  const salutationName = salutations.find(s => Number(s.id) === Number(profile.salutation_id))?.name || '';
  const bloodGroupName = bloodGroups.find(bg => Number(bg.id) === Number(profile.blood_group_id))?.name || '';

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {!isEditing || !editCaregiverId ? (
        <div className="p-4 space-y-4">
          {/* App Profile Hero Card */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs p-5 flex flex-col items-center text-center gap-3 lg:flex-row lg:items-center lg:text-left lg:gap-5">
            <div className="flex flex-col items-center gap-3 lg:flex-row lg:items-center lg:gap-5 lg:flex-1 lg:min-w-0">
            <div className="relative shrink-0">
              <div className="w-24 h-24 rounded-full bg-slate-100 border-4 border-white shadow-md overflow-hidden flex items-center justify-center">
                {avatarPhoto ? (
                  <img src={avatarPhoto} alt={displayName} className="w-full h-full object-cover" />
                ) : isBusinessType ? (
                  <Building2 className="w-10 h-10 text-slate-300" />
                ) : (
                  <Stethoscope className="w-10 h-10 text-slate-300" />
                )}
              </div>
              {profile.is_verified ? (
                <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-success text-white border-2 border-white flex items-center justify-center shadow-sm">
                  <ShieldCheck className="w-4 h-4" />
                </span>
              ) : null}
            </div>

            <div className="min-w-0">
              <h2 className="font-heading text-xl font-bold text-slate-900">{displayName}</h2>
              <p className="text-xs font-semibold text-primary mt-0.5">{currentType?.name || 'Healthcare Provider'}</p>
              <p className="text-xs text-slate-500 mt-0.5">+91 {profile.mobile}</p>
            </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 w-full pt-1 lg:w-auto lg:flex lg:flex-row lg:pt-0 lg:shrink-0 lg:justify-end">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="h-11 rounded-2xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shadow-primary/20 active:scale-95 transition-transform lg:px-5 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Profile
              </button>
              <button
                type="button"
                onClick={() => setShowPasswordSheet(true)}
                className="h-11 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 active:scale-95 transition-transform lg:px-5 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" /> Set Password
              </button>
            </div>
          </section>

          {/* Business Showcase Banner (business types) */}
          {isBusinessType && profile.banner_photo && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden">
              <img src={profile.banner_photo} alt="Business banner" className="w-full h-28 object-cover" />
            </section>
          )}

          {/* Practice & Credentials — section cards pair into two columns on large screens */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
            <div className="px-5 py-3.5 bg-primary text-white flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-white" />
              <h3 className="text-xs font-bold text-white">Practice &amp; Credentials</h3>
            </div>
            <AppListRow icon={Stethoscope} label="Category" value={currentType?.name || 'Not set'} />
            {!isBusinessType && (
              <>
                <AppListRow icon={Clock} label="Experience" value={profile.experience_years || 'Not set'} />
                <AppListRow icon={Building2} label="Profession" value={profile.profession || 'Not set'} />
                <AppListRow icon={ShieldCheck} label="Registration Number" value={profile.registration_number || 'Not set'} />
              </>
            )}
            {(() => {
              const mobileDigits = String(profile.mobile ?? '').replace(/\D/g, '');
              const whatsappDigits = String(profile.whatsapp ?? '').replace(/\D/g, '');
              const waHref = whatsappDigits
                ? `https://wa.me/${whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits}`
                : undefined;
              return (
                <>
                  <AppListRow
                    icon={Phone}
                    label="Mobile"
                    value={mobileDigits ? `+91 ${mobileDigits}` : 'Not set'}
                    href={mobileDigits ? `tel:+91${mobileDigits}` : undefined}
                  />
                  <AppListRow
                    icon={MessageCircle}
                    label="WhatsApp"
                    value={whatsappDigits ? `+91 ${whatsappDigits}` : 'Not set'}
                    href={waHref}
                    external
                  />
                  <AppListRow
                    icon={Mail}
                    label="Email"
                    value={profile.email || 'Not set'}
                    href={profile.email ? `mailto:${profile.email}` : undefined}
                  />
                </>
              );
            })()}
          </section>

          {/* Personal Details */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
            <div className="px-5 py-3.5 bg-sky-600 text-white flex items-center gap-2">
              <User className="w-4 h-4 text-white" />
              <h3 className="text-xs font-bold text-white">Personal Details</h3>
            </div>
            {!isBusinessType && (
              <AppListRow
                icon={User}
                label="Name"
                value={[salutationName, profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'Not set'}
              />
            )}
            <AppListRow icon={User} label="Gender" value={profile.gender || 'Not set'} />
            <AppListRow icon={Calendar} label="Date of Birth" value={profile.date_of_birth || 'Not set'} />
            <AppListRow icon={Droplets} label="Blood Group" value={bloodGroupName || 'Not set'} />
            {!isBusinessType && (profile.document_medical_license || profile.document_identity_evidence) && (
              <>
                {profile.document_medical_license && (
                  <div className="px-5 py-3.5 flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-2xs font-medium text-slate-500">Medical License</p>
                      <button
                        type="button"
                        onClick={() => openDocumentUrl(profile.document_medical_license)}
                        className="text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1"
                      >
                        View document <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
                {profile.document_identity_evidence && (
                  <div className="px-5 py-3.5 flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-2xs font-medium text-slate-500">Identity Evidence</p>
                      <button
                        type="button"
                        onClick={() => openDocumentUrl(profile.document_identity_evidence)}
                        className="text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1"
                      >
                        View document <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Business Profile (business types) */}
          {isBusinessType && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
              <div className="px-5 py-3.5 bg-indigo-600 text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Business Profile</h3>
              </div>
              <AppListRow icon={Building2} label="Business Name" value={profile.business_name || 'Not set'} />
              <AppListRow icon={ShieldCheck} label="GST Number" value={profile.gst_number || 'Not set'} />
              <AppListRow icon={ShieldCheck} label="Registration Number" value={profile.registration_number || 'Not set'} />
              <AppListRow icon={Building2} label="Registering Authority" value={profile.registering_authority || 'Not set'} />
              <AppListRow icon={ShieldCheck} label="National Accreditation" value={profile.national_accreditation || 'Not set'} />
              <AppListRow icon={ShieldCheck} label="Global Accreditation" value={profile.global_accreditation || 'Not set'} />
              <AppListRow icon={ShieldCheck} label="ISO Standards" value={profile.iso_standards || 'Not set'} />
            </section>
          )}

          {/* Specialities (individual / drugstore / hospital, as the admin form) */}
          {showSpecialities && profile.speciality_ids?.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-sky-600 text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Specialities</h3>
              </div>
              <div className="p-5 flex flex-wrap gap-2">
                {profile.speciality_ids.map((id: number) => {
                  const spec = allSpecialities.find(s => Number(s.id) === Number(id));
                  return spec ? (
                    <Badge key={id} variant="neutral" className="border-slate-200 text-slate-700 text-xs font-semibold">
                      {spec.name}
                    </Badge>
                  ) : null;
                })}
              </div>
            </section>
          )}

          {/* Diagnostic Services (diagnostic centers) */}
          {isDiagCenter && profile.diagnostic_service_ids?.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-cyan-600 text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Diagnostic Services</h3>
              </div>
              <div className="p-5 flex flex-wrap gap-2">
                {profile.diagnostic_service_ids.map((id: number) => {
                  const svc = allDiagnosticServices.find(s => Number(s.id) === Number(id));
                  return svc ? (
                    <Badge key={id} variant="neutral" className="border-slate-200 text-slate-700 text-xs font-semibold">
                      {svc.name}
                    </Badge>
                  ) : null;
                })}
              </div>
            </section>
          )}

          {/* Facilities (hospitals) */}
          {isHospitalType && profile.facility_ids?.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-teal-600 text-white flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Facilities</h3>
              </div>
              <div className="p-5 flex flex-wrap gap-2">
                {profile.facility_ids.map((id: number) => {
                  const fac = facilitiesMeta.find(f => Number(f.id) === Number(id));
                  return fac ? (
                    <Badge key={id} variant="neutral" className="border-slate-200 text-slate-700 text-xs font-semibold">
                      {fac.name}
                    </Badge>
                  ) : null;
                })}
              </div>
            </section>
          )}

          {/* Associated Doctors (hospitals) */}
          {isHospitalType && profile.doctor_ids?.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
              <div className="px-5 py-3.5 bg-violet-600 text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Associated Doctors</h3>
              </div>
              {profile.doctor_ids.map((id: number) => {
                const doc = doctorsMeta.find(d => Number(d.id) === Number(id));
                if (!doc) return null;
                return (
                  <div key={id} className="px-5 py-3 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                      {doc.profile_photo ? (
                        <img src={doc.profile_photo} alt={doc.first_name} className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-4 h-4 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">{doc.first_name} {doc.last_name}</p>
                      <p className="text-2xs text-slate-500">{doc.type_name}</p>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Vehicles (ambulance / mortuary van) */}
          {isAmbulanceType && (profile.vehicles || []).length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
              <div className="px-5 py-3.5 bg-rose-600 text-white flex items-center gap-2">
                <Truck className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Vehicles</h3>
              </div>
              {(profile.vehicles || []).map((v: any, idx: number) => (
                <div key={idx} className="px-5 py-3.5 flex items-center gap-3">
                  {v.vehicle_image ? (
                    <img src={v.vehicle_image} alt={v.vehicle_number} className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0" />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-300 flex items-center justify-center shrink-0">
                      <Truck className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900">{v.vehicle_number || '—'} · {v.type || 'Not set'}</p>
                    <p className="text-2xs text-slate-500 truncate">
                      {[v.model, v.city, v.contact_number ? `+91 ${v.contact_number}` : ''].filter(Boolean).join(' · ') || 'No details'}
                    </p>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Qualifications (individual) */}
          {showQualifications && (profile.qualifications_list || []).length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
              <div className="px-5 py-3.5 bg-emerald-600 text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Qualifications</h3>
              </div>
              {(profile.qualifications_list || []).map((q: any, idx: number) => {
                const qualName = qualifications.find(qm => Number(qm.id) === Number(q.qualification_id))?.name;
                return (
                  <div key={idx} className="px-5 py-3.5 flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{qualName || q.other || 'Qualification'}{q.year_of_passing ? ` · ${q.year_of_passing}` : ''}</p>
                      <p className="text-2xs text-slate-500 break-words">
                        {[q.institute_name, q.registration_number, q.registration_authority].filter(Boolean).join(' · ') || 'No details'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Location */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
            <div className="px-5 py-3.5 bg-success text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-white" />
              <h3 className="text-xs font-bold text-white">Practice Location</h3>
            </div>
            <AppListRow
              icon={MapPin}
              label="Address"
              value={[profile.address, profile.city, profile.district, profile.pincode, profile.state].filter(Boolean).join(', ') || 'Not set'}
            />
          </section>

          {/* Booking & Weekly Schedule */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
            <div className="px-5 py-3.5 bg-amber-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-white" />
                <h3 className="text-xs font-bold text-white">Booking &amp; Schedule</h3>
              </div>
              {activeDays.length > 0 && (
                <span className="text-2xs font-bold text-white bg-white/20 px-2.5 py-0.5 rounded-full">
                  {activeDays.length} {activeDays.length === 1 ? 'day' : 'days'}
                </span>
              )}
            </div>
            {(() => {
              const bookingPhoneDigits = String(profile.booking_phone ?? '').replace(/\D/g, '');
              const bookingWaDigits = String(profile.booking_whatsapp ?? '').replace(/\D/g, '');
              return (
                <>
                  <AppListRow
                    icon={Phone}
                    label="Booking Phone"
                    value={bookingPhoneDigits ? `+91 ${bookingPhoneDigits}` : 'Not set'}
                    href={bookingPhoneDigits ? `tel:+91${bookingPhoneDigits}` : undefined}
                  />
                  <AppListRow
                    icon={MessageCircle}
                    label="Booking WhatsApp"
                    value={bookingWaDigits ? `+91 ${bookingWaDigits}` : 'Not set'}
                    href={bookingWaDigits ? `https://wa.me/${bookingWaDigits.length === 10 ? `91${bookingWaDigits}` : bookingWaDigits}` : undefined}
                    external
                  />
                  <AppListRow
                    icon={ExternalLink}
                    label="Booking Form URL"
                    value={profile.booking_form_url || 'Not set'}
                    href={profile.booking_form_url || undefined}
                    external
                  />
                  {profile.special_attraction && (
                    <div className="px-5 py-3.5 flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                        <Zap className="w-4 h-4 fill-amber-500" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-2xs font-medium text-slate-500">Special Attraction</p>
                        <p className="text-sm font-semibold text-slate-900 break-words">
                          {renderAttractionText(profile.special_attraction)}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
            {activeDays.length > 0 ? (
              activeDays.map((a: any) => {
                const slots = Array.isArray(a.slots) && a.slots.length > 0 ? a.slots : ['09:00-13:00'];
                const is247 = slots.includes('Open 24/7');
                return (
                  <div key={a.day} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center justify-center min-w-[60px] px-3.5 py-2 rounded-2xl bg-gradient-to-br from-primary to-[#2DD4BF] text-white text-2xs font-extrabold uppercase tracking-wider shadow-sm shrink-0">
                      {a.day.slice(0, 3)}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {is247 ? (
                        <span className="inline-flex items-center gap-1 text-2xs font-bold text-success bg-success/10 border border-success/20 px-2.5 py-1 rounded-xl">
                          <Clock className="w-3 h-3 shrink-0" />
                          Open 24/7
                        </span>
                      ) : (
                        slots.map((slot: string, sIdx: number) => (
                          <span
                            key={sIdx}
                            className="inline-flex items-center gap-1 text-2xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-xl"
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            {formatSlot12Hour(slot)}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="px-5 py-4 text-xs text-slate-500">No schedule days set yet.</div>
            )}
          </section>

          {/* Patient Appointment Bookings */}
          {bookings.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
              <div className="px-5 py-3.5 bg-emergency text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-white" />
                  <h3 className="text-xs font-bold text-white">Patient Bookings</h3>
                </div>
                <span className="text-2xs font-bold text-white bg-white/20 px-2.5 py-0.5 rounded-full">{bookings.length}</span>
              </div>
              {bookings.slice(0, 6).map((b) => (
                <div key={b.id} className="px-5 py-3.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-success/10 text-success flex items-center justify-center shrink-0">
                    <CalendarCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{b.beneficiary_name || 'Patient'} · {b.beneficiary_mobile}</p>
                    <p className="text-2xs text-slate-500">{b.booking_day} · {b.time_slot}</p>
                  </div>
                </div>
              ))}
            </section>
          )}
          </div>

          {/* App Lock (biometric) — native app only */}
          <BiometricSettingRow />

          {/* Sign Out */}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-12 rounded-2xl bg-white border border-emergency/25 text-emergency text-xs font-bold flex items-center justify-center gap-2 hover:bg-emergency/5 active:scale-[0.98] transition-all"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      ) : (
        /* Edit mode: the admin's real CaregiverForm (timeline variant) —
           same vertical timeline rail of admin steps as registration on lg+,
           compact stepper on mobile. Saves progressively via the form itself. */
        <div className="p-4">
          <CaregiverForm
            variant="timeline"
            footerOffsetClass="bottom-24 lg:bottom-0"
            editingId={editCaregiverId}
            onClose={handleEditClose}
            showAlert={handleFormAlert}
            showConfirm={handleFormConfirm}
          />
        </div>
      )}

      {/* Confirm dialog for CaregiverForm's showConfirm */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[110] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmState(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={confirmState.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-3 shadow-2xl"
          >
            <h3 className="font-heading text-base font-bold text-slate-900">{confirmState.title}</h3>
            <p className="text-sm text-slate-600">{confirmState.message}</p>
            <div className="flex gap-3 pt-1">
              <Button variant="outline" fullWidth onClick={() => setConfirmState(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                fullWidth
                onClick={() => {
                  const onConfirm = confirmState.onConfirm;
                  setConfirmState(null);
                  onConfirm();
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Set Password Bottom Sheet */}
      {showPasswordSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Set Login Password"
          className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setShowPasswordSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-8 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-slate-900">Set Login Password</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowPasswordSheet(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Use this password to sign in anytime with your mobile number, WhatsApp, or email.
            </p>
            <form onSubmit={handlePasswordSave} className="space-y-3">
              <input
                type="password"
                aria-label="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (min 6 characters)"
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
              <Button fullWidth type="submit" loading={savingPassword} className="h-12 rounded-2xl text-xs font-bold">
                Save Password
              </Button>
            </form>
          </div>
        </div>
      )}

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function AppListRow({
  icon: Icon,
  label,
  value,
  highlight,
  href,
  external,
}: {
  icon: any;
  label: string;
  value: string;
  highlight?: boolean;
  href?: string;
  external?: boolean;
}) {
  return (
    <div className="px-5 py-3.5 flex items-center gap-3.5">
      <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-2xs font-semibold text-slate-500">{label}</p>
        {href ? (
          <a
            href={href}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="text-sm font-semibold text-primary hover:underline break-all"
          >
            {value}
          </a>
        ) : (
          <p className={cn("text-sm font-semibold break-words", highlight ? "text-primary font-bold" : "text-slate-900")}>
            {value}
          </p>
        )}
      </div>
    </div>
  );
}
