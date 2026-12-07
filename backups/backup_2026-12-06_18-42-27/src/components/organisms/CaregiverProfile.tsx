import { useState, useEffect, useRef, ChangeEvent, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Mail, Phone, MapPin, Pencil, Check, X, Camera, LogOut,
  Stethoscope, GraduationCap, Clock, ShieldCheck, Lock, CalendarCheck, Building2,
  Plus, Trash2, Copy, Calendar, MessageCircle, Upload, ExternalLink, Activity,
  LayoutGrid, UserCheck, Truck, Image as ImageIcon, Droplets, Zap, Navigation
} from 'lucide-react';
import { Button, Badge } from '@/src/components/atoms/Components';
import { cn } from '@/src/lib/utils';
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

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const BUSINESS_TYPES = [
  'Diagnostic Center',
  'Hospital',
  'Hospital / Nursing Home / Clinic',
  'Drug Store',
  'Ambulance',
  'Mortuary Van'
];

const VEHICLE_TYPES = [
  'Basic Life Support',
  'Advanced Life Support',
  'Patient Transport',
  'Hearse'
];

const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5MB client-side limit for document uploads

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

function parseSlotRange(slot: string): { start: string; end: string } {
  const match = String(slot || '').match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
  if (match) return { start: match[1], end: match[2] };
  return { start: '09:00', end: '13:00' };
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

function toMinutes(hhmm: string): number {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function minutesToHHMM(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function getSlotValidationError(slots: string[], slotIdx: number): string | null {
  const { start, end } = parseSlotRange(slots[slotIdx]);
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === e) return 'Start and end time cannot be the same.';
  if (e < s) return 'End time must be after start time.';

  for (let j = 0; j < slots.length; j++) {
    if (j === slotIdx) continue;
    const other = parseSlotRange(slots[j]);
    const os = toMinutes(other.start);
    const oe = toMinutes(other.end);
    if (os < oe && s < oe && os < e) {
      return 'Overlaps with another time slot on this day.';
    }
  }
  return null;
}

function suggestNextSlot(existingSlots: string[]): string {
  let latestEnd = 0;
  existingSlots.forEach((sl) => {
    const { end } = parseSlotRange(sl);
    latestEnd = Math.max(latestEnd, toMinutes(end));
  });
  if (latestEnd > 0 && latestEnd < 16 * 60) {
    return '16:00-20:00';
  }
  if (latestEnd > 0 && latestEnd + 60 < 23 * 60 + 30) {
    const nextStart = minutesToHHMM(latestEnd + 60);
    const nextEnd = minutesToHHMM(Math.min(23 * 60 + 59, latestEnd + 180));
    return `${nextStart}-${nextEnd}`;
  }
  return '09:00-13:00';
}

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
  const [allSpecialities, setAllSpecialities] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);

  // Master data used by the admin CaregiverForm, reused for parity here.
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [specialityTypes, setSpecialityTypes] = useState<any[]>([]);
  const [diagnosticTypes, setDiagnosticTypes] = useState<any[]>([]);
  const [allDiagnosticServices, setAllDiagnosticServices] = useState<any[]>([]);
  const [facilityTypes, setFacilityTypes] = useState<any[]>([]);
  const [facilitiesMeta, setFacilitiesMeta] = useState<any[]>([]);
  const [doctorsMeta, setDoctorsMeta] = useState<any[]>([]);
  const [citiesMeta, setCitiesMeta] = useState<any[]>([]);

  const [tempImage, setTempImage] = useState<string | null>(null);
  const [showCropper, setShowCropper] = useState(false);
  const [cropTarget, setCropTarget] = useState<'profile' | 'banner'>('profile');
  // Raw caregiver record as loaded from the API — used to preserve server-side values on update.
  const loadedCaregiverRef = useRef<any>(null);

  // Password sheet state
  const [showPasswordSheet, setShowPasswordSheet] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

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
        const [pRes, ctRes, qRes, spRes, stRes, bgRes, bkRes, dtRes, dsRes, ftRes, facRes, docRes, cityRes, salRes] = await Promise.all([
          fetch(`/api/caregivers/${caregiverId}?includeInactive=true`),
          fetch('/api/caregiver-types'),
          fetch('/api/qualifications'),
          fetch('/api/specialities'),
          fetch('/api/speciality-types'),
          fetch('/api/blood-groups'),
          fetch(`/api/bookings?caregiver_id=${caregiverId}`),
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
          loadedCaregiverRef.current = data;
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
    };

    fetchData();
  }, [navigate]);

  const pincodeRequestRef = useRef('');

  const handlePincodeChange = async (pin: string) => {
    const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
    setProfile((prev: any) => ({ ...prev, pincode: cleanPin }));
    if (cleanPin.length === 6) {
      pincodeRequestRef.current = cleanPin;
      try {
        const res = await fetch(`/api/pincodes/${cleanPin}`);
        const json = await res.json();
        if (pincodeRequestRef.current !== cleanPin) return; // stale response for an older pincode
        if (json.status === 'success' && json.data) {
          setProfile((prev: any) => ({
            ...prev,
            city: json.data.city,
            district: json.data.district,
            state: json.data.state,
          }));
        }
      } catch {
        // ignore
      }
    }
  };

  const handleUpdate = async (e?: FormEvent) => {
    if (e) e.preventDefault();

    for (const a of (profile?.availability || []).filter((item: any) => item.active)) {
      const is247 = Array.isArray(a.slots) && a.slots.includes('Open 24/7');
      if (is247) continue;
      const daySlots = a.slots || [];
      for (let i = 0; i < daySlots.length; i++) {
        const slotErr = getSlotValidationError(daySlots, i);
        if (slotErr) {
          setToast({ message: `${a.day}: ${slotErr}`, type: 'error' });
          return;
        }
      }
    }

    // Light-touch validation, consistent with the admin CaregiverForm requirements.
    const mobileDigits = String(profile.mobile || '').replace(/\D/g, '');
    if (!mobileDigits || mobileDigits.length !== 10) {
      setToast({ message: 'Enter a valid 10-digit mobile number.', type: 'error' });
      return;
    }
    if (!String(profile.first_name || '').trim()) {
      setToast({ message: 'First name is required.', type: 'error' });
      return;
    }
    if (isBusinessType && !String(profile.business_name || '').trim()) {
      setToast({ message: 'Business name is required.', type: 'error' });
      return;
    }
    const waDigits = String(profile.whatsapp || '').replace(/\D/g, '');
    if (waDigits && waDigits.length !== 10) {
      setToast({ message: 'Enter a valid 10-digit WhatsApp number.', type: 'error' });
      return;
    }
    if (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) {
      setToast({ message: 'Enter a valid email address.', type: 'error' });
      return;
    }

    setSaving(true);
    try {
      const loaded = loadedCaregiverRef.current || {};
      const loadedProfile = loaded.profile || {};

      const availabilityPayload = (profile.availability || [])
        .filter((a: any) => a.active)
        .map((a: any) => {
          const is247 = Array.isArray(a.slots) && a.slots.includes('Open 24/7');
          return {
            // AdminPanel stores day abbreviations ('Mon'...'Sun'); match that.
            weekdays: [WEEKDAYS.find(d => d === a.day)?.slice(0, 3) || String(a.day).slice(0, 3)],
            time_slots: is247 ? [] : (a.slots || []).filter(Boolean),
            is_24_7: is247 ? 1 : 0,
            pincode: profile.pincode,
            address: profile.address,
            city: profile.city,
            district: profile.district,
            state: profile.state,
            latitude: profile.latitude || null,
            longitude: profile.longitude || null,
            booking_phone: profile.booking_phone || '',
            booking_whatsapp: profile.booking_whatsapp || '',
            booking_form_url: profile.booking_form_url || '',
            special_attraction: profile.special_attraction || '',
          };
        });

      const vehiclesPayload = (profile.vehicles || []).map((v: any) => ({
        vehicle_number: v.vehicle_number || '',
        type: v.type || '',
        model: v.model || '',
        contact_number: v.contact_number || '',
        city: v.city || '',
        vehicle_image: v.vehicle_image || null,
      }));

      const qualificationsPayload = (profile.qualifications_list || []).map((q: any) => ({
        qualification_id: q.qualification_id || null,
        year_of_passing: q.year_of_passing || '',
        institute_name: q.institute_name || '',
        registration_number: q.registration_number || '',
        registration_authority: q.registration_authority || '',
        other: q.other || '',
      }));

      const payload = {
        auth_token: localStorage.getItem('auth_token'),
        caregiver_type_id: profile.caregiver_type_id,
        profile_type: isBusinessType ? 'BUSINESS' : 'INDIVIDUAL',
        business_name: profile.business_name,
        is_active: profile.is_active ?? loaded.is_active ?? 1,
        mobile: profile.mobile,
        // Send back every loaded profile field plus the edited ones so nothing
        // stored on the server is lost (the server COALESCEs anyway).
        profile: {
          ...loadedProfile,
          salutation_id: profile.salutation_id ?? loadedProfile.salutation_id ?? null,
          first_name: profile.first_name,
          last_name: profile.last_name,
          gender: profile.gender ?? loadedProfile.gender ?? null,
          date_of_birth: profile.date_of_birth ?? loadedProfile.date_of_birth ?? null,
          blood_group_id: profile.blood_group_id ?? loadedProfile.blood_group_id ?? null,
          mobile: profile.mobile ?? loadedProfile.mobile ?? loaded.mobile,
          email: profile.email,
          whatsapp: profile.whatsapp,
          profession: profile.profession,
          registration_number: profile.registration_number,
          license_number: profile.license_number,
          experience_years: profile.experience_years,
          profile_photo: profile.profile_photo,
          logo: profile.logo,
          banner_photo: profile.banner_photo,
          business_name: profile.business_name,
          gst_number: profile.gst_number,
          registering_authority: profile.registering_authority,
          national_accreditation: profile.national_accreditation,
          global_accreditation: profile.global_accreditation,
          iso_standards: profile.iso_standards,
          document_medical_license: profile.document_medical_license,
          document_identity_evidence: profile.document_identity_evidence,
          address: profile.address,
          pincode: profile.pincode,
          city: profile.city,
          district: profile.district,
          state: profile.state,
        },
        specialities: profile.speciality_ids || [],
        diagnostic_services: profile.diagnostic_service_ids || [],
        facilities: profile.facility_ids || [],
        associated_doctors: profile.doctor_ids || [],
        vehicles: vehiclesPayload,
        qualifications: qualificationsPayload,
        availability: availabilityPayload
      };

      const res = await fetch(`/api/caregivers/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (json.status === 'success') {
        if (profile.pincode) {
          localStorage.setItem('user_location_value', profile.pincode);
          localStorage.setItem('user_location_type', 'pincode');
          localStorage.setItem('user_location_name', profile.city ? `${profile.city} (${profile.pincode})` : profile.pincode);
        }
        setIsEditing(false);
        setToast({ message: 'Your profile has been updated.', type: 'success' });
      } else {
        setToast({ message: json.message || 'Update failed.', type: 'error' });
      }
    } catch {
      setToast({ message: 'Network error. Please try again.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>, target: 'profile' | 'banner' = 'profile') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCropTarget(target);
        setTempImage(reader.result as string);
        setShowCropper(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = (croppedBase64: string) => {
    if (!croppedBase64) return;
    if (cropTarget === 'banner') {
      setProfile((prev: any) => ({ ...prev, banner_photo: croppedBase64 }));
    } else {
      setProfile((prev: any) => ({
        ...prev,
        profile_photo: croppedBase64,
        logo: croppedBase64,
      }));
    }
    setShowCropper(false);
    setTempImage(null);
  };

  // Non-image evidence / document upload (medical license, identity evidence,
  // vehicle photo): base64 like the admin form, with a 5MB client-side limit.
  const handleDocFileChange = (e: ChangeEvent<HTMLInputElement>, field: string) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_DOC_BYTES) {
      setToast({ message: 'File is too large. Please upload a file under 5 MB.', type: 'error' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Support dot-paths into vehicle rows, e.g. "vehicles.0.vehicle_image".
      if (field.startsWith('vehicles.')) {
        const [, idxStr, ...rest] = field.split('.');
        const vIdx = parseInt(idxStr, 10);
        const vField = rest.join('.');
        setProfile((prev: any) => {
          const vehicles = [...(prev.vehicles || [])];
          if (vehicles[vIdx]) vehicles[vIdx] = { ...vehicles[vIdx], [vField]: result };
          return { ...prev, vehicles };
        });
        return;
      }
      setProfile((prev: any) => ({ ...prev, [field]: result }));
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureLocation = () => {
    if (!('geolocation' in navigator)) {
      setToast({ message: 'Geolocation is not supported by your browser.', type: 'error' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProfile((prev: any) => ({
          ...prev,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }));
        setToast({ message: 'Current location captured.', type: 'success' });
      },
      () => {
        setToast({ message: 'Unable to retrieve your location. Please check browser permissions.', type: 'error' });
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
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
      {showCropper && tempImage && (
        <ImageCropperModal
          image={tempImage}
          aspectRatio={cropTarget === 'banner' ? 1200 / 500 : 1}
          outputSize={cropTarget === 'banner' ? { width: 1200, height: 500 } : { width: 512, height: 512 }}
          onCropComplete={handleCropComplete}
          onCancel={() => setShowCropper(false)}
        />
      )}

      {!isEditing ? (
        <div className="p-4 space-y-4">
          {/* App Profile Hero Card */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs p-5 flex flex-col items-center text-center gap-3">
            <div className="relative">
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

            <div>
              <h2 className="font-heading text-xl font-bold text-slate-900">{displayName}</h2>
              <p className="text-xs font-semibold text-primary mt-0.5">{currentType?.name || 'Healthcare Provider'}</p>
              <p className="text-xs text-slate-500 mt-0.5">+91 {profile.mobile}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 w-full pt-1">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="h-11 rounded-2xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shadow-primary/20 active:scale-95 transition-transform"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Profile
              </button>
              <button
                type="button"
                onClick={() => setShowPasswordSheet(true)}
                className="h-11 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 active:scale-95 transition-transform"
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

          {/* Practice & Credentials */}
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
                      <p className="text-[11px] font-medium text-slate-500">Medical License</p>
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
                      <p className="text-[11px] font-medium text-slate-500">Identity Evidence</p>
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
                      <p className="text-[11px] text-slate-500">{doc.type_name}</p>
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
                    <p className="text-[11px] text-slate-500 truncate">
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
                      <p className="text-[11px] text-slate-500 break-words">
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
                <span className="text-[11px] font-bold text-white bg-white/20 px-2.5 py-0.5 rounded-full">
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
                        <p className="text-[11px] font-medium text-slate-500">Special Attraction</p>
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
                    <span className="inline-flex items-center justify-center min-w-[60px] px-3.5 py-2 rounded-2xl bg-slate-900 text-white text-[11px] font-extrabold uppercase tracking-wider shadow-sm shrink-0">
                      {a.day.slice(0, 3)}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {is247 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-success bg-success/10 border border-success/20 px-2.5 py-1 rounded-xl">
                          <Clock className="w-3 h-3 shrink-0" />
                          Open 24/7
                        </span>
                      ) : (
                        slots.map((slot: string, sIdx: number) => (
                          <span
                            key={sIdx}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-xl"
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
                <span className="text-[11px] font-bold text-white bg-white/20 px-2.5 py-0.5 rounded-full">{bookings.length}</span>
              </div>
              {bookings.slice(0, 6).map((b) => (
                <div key={b.id} className="px-5 py-3.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-success/10 text-success flex items-center justify-center shrink-0">
                    <CalendarCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{b.beneficiary_name || 'Patient'} · {b.beneficiary_mobile}</p>
                    <p className="text-[11px] text-slate-500">{b.booking_day} · {b.time_slot}</p>
                  </div>
                </div>
              ))}
            </section>
          )}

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
        /* Mobile-App Single-Column Edit Mode */
        <form onSubmit={handleUpdate} className="p-4 space-y-4">
          <div className="flex items-center justify-between bg-white rounded-2xl border border-slate-200/70 px-4 py-3">
            <h2 className="font-heading text-base font-bold text-slate-900">Edit Profile</h2>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3 h-9 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          </div>

          {/* Photo Picker */}
          <div className="bg-white rounded-3xl border border-slate-200/70 p-5 flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="w-20 h-20 rounded-full bg-slate-100 border-2 border-slate-200 overflow-hidden flex items-center justify-center">
                {avatarPhoto ? (
                  <img src={avatarPhoto} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-8 h-8 text-slate-300" />
                )}
              </div>
              <label className="absolute -bottom-1 -right-1 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center cursor-pointer shadow-md border-2 border-white">
                <Camera className="w-4 h-4" />
                <input type="file" accept="image/*" className="hidden" onChange={e => handleImageSelect(e, 'profile')} />
              </label>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">{isBusinessType ? 'Facility Photo / Logo' : 'Profile Photo'}</p>
              <p className="text-[11px] text-slate-500">Tap the camera icon to update your photo.</p>
            </div>
          </div>

          {/* Business Banner Picker (business types) */}
          {isBusinessType && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="w-32 h-16 rounded-xl bg-slate-50 border-2 border-dashed border-slate-200 overflow-hidden flex items-center justify-center">
                  {profile.banner_photo ? (
                    <img src={profile.banner_photo} alt="Banner" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-300" />
                  )}
                </div>
                <label className="absolute -bottom-1.5 -right-1.5 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center cursor-pointer shadow-md border-2 border-white">
                  <Camera className="w-4 h-4" />
                  <input type="file" accept="image/*" className="hidden" onChange={e => handleImageSelect(e, 'banner')} />
                </label>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">Business Banner</p>
                <p className="text-[11px] text-slate-500">Landscape image, ideally 1200&times;500.</p>
              </div>
            </div>
          )}

          {/* Provider Category + Personal / POC Fields */}
          <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Provider Category</label>
              <select
                value={profile.caregiver_type_id || ''}
                disabled
                className="w-full h-12 bg-slate-100 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-500 cursor-not-allowed appearance-none"
              >
                {caregiverTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="col-span-1">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Salutation</label>
                <select
                  value={String(profile.salutation_id ?? '')}
                  onChange={e => setProfile({ ...profile, salutation_id: e.target.value ? Number(e.target.value) : '' })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-2 text-sm font-medium text-slate-800"
                >
                  <option value="">Select</option>
                  {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">First Name</label>
                <input
                  type="text"
                  required
                  value={profile.first_name || ''}
                  onChange={e => setProfile({ ...profile, first_name: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Last Name</label>
              <input
                type="text"
                value={profile.last_name || ''}
                onChange={e => setProfile({ ...profile, last_name: e.target.value })}
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Gender</label>
                <select
                  value={profile.gender || ''}
                  onChange={e => setProfile({ ...profile, gender: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-3 text-sm font-medium text-slate-800"
                >
                  <option value="">Select Gender...</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Date of Birth</label>
                <input
                  type="date"
                  value={profile.date_of_birth || ''}
                  onChange={e => setProfile({ ...profile, date_of_birth: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-3 text-sm font-medium text-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Blood Group</label>
              <select
                value={String(profile.blood_group_id ?? '')}
                onChange={e => setProfile({ ...profile, blood_group_id: e.target.value ? Number(e.target.value) : '' })}
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              >
                <option value="">Select...</option>
                {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Mobile Number</label>
              <input
                type="tel"
                maxLength={10}
                required
                value={profile.mobile || ''}
                onChange={e => setProfile({ ...profile, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                placeholder="10-digit mobile number"
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">WhatsApp Number</label>
              <input
                type="tel"
                maxLength={10}
                value={profile.whatsapp || ''}
                onChange={e => setProfile({ ...profile, whatsapp: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                placeholder="10-digit WhatsApp number"
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
              <input
                type="email"
                value={profile.email || ''}
                onChange={e => setProfile({ ...profile, email: e.target.value })}
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>

            {showQualifications && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Profession</label>
                  <input
                    type="text"
                    value={profile.profession || ''}
                    placeholder="e.g. Doctor, Pharmacist, Nurse"
                    onChange={e => setProfile({ ...profile, profession: e.target.value })}
                    className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Medical Registration Number</label>
                  <input
                    type="text"
                    value={profile.registration_number || ''}
                    placeholder="Medical Registration No"
                    onChange={e => setProfile({ ...profile, registration_number: e.target.value })}
                    className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Experience</label>
                  <div className="flex flex-wrap gap-2">
                    {EXPERIENCE_OPTIONS.map(opt => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setProfile({ ...profile, experience_years: opt })}
                        className={cn(
                          "px-3 h-10 rounded-xl text-xs font-bold border transition-all",
                          profile.experience_years === opt
                            ? "bg-primary text-white border-primary"
                            : "bg-slate-50 text-slate-600 border-slate-200"
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Documents: medical license + identity evidence */}
                <div className="grid grid-cols-1 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Medical License</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-500 truncate">
                          {profile.document_medical_license ? 'License attached' : 'No document attached'}
                        </span>
                        {profile.document_medical_license && (
                          <button
                            type="button"
                            aria-label="View medical license"
                            onClick={() => openDocumentUrl(profile.document_medical_license)}
                            className="text-primary hover:text-primary/70 transition-colors shrink-0"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <label className="w-12 h-12 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-500 hover:text-primary cursor-pointer transition-all shrink-0">
                        <Upload className="w-4 h-4" />
                        <input
                          type="file"
                          className="hidden"
                          accept="image/*,application/pdf"
                          onChange={e => handleDocFileChange(e, 'document_medical_license')}
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Identity Evidence</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-500 truncate">
                          {profile.document_identity_evidence ? 'Identity attached' : 'No document attached'}
                        </span>
                        {profile.document_identity_evidence && (
                          <button
                            type="button"
                            aria-label="View identity evidence"
                            onClick={() => openDocumentUrl(profile.document_identity_evidence)}
                            className="text-primary hover:text-primary/70 transition-colors shrink-0"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <label className="w-12 h-12 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-500 hover:text-primary cursor-pointer transition-all shrink-0">
                        <Upload className="w-4 h-4" />
                        <input
                          type="file"
                          className="hidden"
                          accept="image/*,application/pdf"
                          onChange={e => handleDocFileChange(e, 'document_identity_evidence')}
                        />
                      </label>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400">Documents can be images or PDF, up to 5 MB.</p>
                </div>
              </>
            )}

            {isBusinessType && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Facility / Business Name</label>
                <input
                  type="text"
                  required
                  value={profile.business_name || ''}
                  onChange={e => setProfile({ ...profile, business_name: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                />
              </div>
            )}
          </div>

          {/* Business Details (business types) */}
          {isBusinessType && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
              <p className="text-xs font-black uppercase tracking-widest text-slate-400">Business Details</p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">GST Number</label>
                <input
                  type="text"
                  maxLength={15}
                  value={profile.gst_number || ''}
                  placeholder="15-digit GSTIN"
                  onChange={e => setProfile({ ...profile, gst_number: e.target.value.toUpperCase() })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800 uppercase placeholder:normal-case"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Registration Number</label>
                <input
                  type="text"
                  value={profile.registration_number || ''}
                  placeholder="Govt. registration ID"
                  onChange={e => setProfile({ ...profile, registration_number: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Registering Authority</label>
                <input
                  type="text"
                  value={profile.registering_authority || ''}
                  placeholder="Issuing authority name"
                  onChange={e => setProfile({ ...profile, registering_authority: e.target.value })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">National Accreditation</label>
                <textarea
                  rows={2}
                  value={profile.national_accreditation || ''}
                  placeholder="NABL, NABH etc."
                  onChange={e => setProfile({ ...profile, national_accreditation: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Global Accreditation</label>
                <textarea
                  rows={2}
                  value={profile.global_accreditation || ''}
                  placeholder="CAP, JCI etc."
                  onChange={e => setProfile({ ...profile, global_accreditation: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">ISO Standards</label>
                <textarea
                  rows={2}
                  value={profile.iso_standards || ''}
                  placeholder="ISO 9001, ISO 15189"
                  onChange={e => setProfile({ ...profile, iso_standards: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 resize-none"
                />
              </div>
            </div>
          )}

          {/* Specialities (individual / drugstore / hospital) */}
          {showSpecialities && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">Specialities</label>
                <p className="text-[11px] text-slate-400">Tap to select your areas of expertise</p>
              </div>
              {specialityTypes.map(st => {
                const specs = allSpecialities.filter(s => Number(s.speciality_type_id) === Number(st.id));
                if (specs.length === 0) return null;
                return (
                  <div key={st.id} className="space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{st.name}</p>
                    <div className="flex flex-wrap gap-2">
                      {specs.map(spec => {
                        const isSelected = (profile.speciality_ids || []).includes(spec.id);
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            onClick={() => {
                              const current = profile.speciality_ids || [];
                              setProfile({
                                ...profile,
                                speciality_ids: isSelected
                                  ? current.filter((id: number) => id !== spec.id)
                                  : [...current, spec.id],
                              });
                            }}
                            className={cn(
                              "px-3 h-10 rounded-xl text-xs font-bold border transition-all",
                              isSelected
                                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                                : "bg-slate-50 text-slate-600 border-slate-200"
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
            </div>
          )}

          {/* Diagnostic Services (diagnostic centers) */}
          {isDiagCenter && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">Diagnostic Services</label>
                <p className="text-[11px] text-slate-400">Tap to select the services you offer</p>
              </div>
              {diagnosticTypes.map(dt => {
                const services = allDiagnosticServices.filter(s => Number(s.diagnostic_type_id) === Number(dt.id));
                if (services.length === 0) return null;
                return (
                  <div key={dt.id} className="space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{dt.name}</p>
                    <div className="flex flex-wrap gap-2">
                      {services.map(service => {
                        const isSelected = (profile.diagnostic_service_ids || []).includes(service.id);
                        return (
                          <button
                            key={service.id}
                            type="button"
                            onClick={() => {
                              const current = profile.diagnostic_service_ids || [];
                              setProfile({
                                ...profile,
                                diagnostic_service_ids: isSelected
                                  ? current.filter((id: number) => id !== service.id)
                                  : [...current, service.id],
                              });
                            }}
                            className={cn(
                              "px-3 h-10 rounded-xl text-xs font-bold border transition-all",
                              isSelected
                                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                                : "bg-slate-50 text-slate-600 border-slate-200"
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
          )}

          {/* Facilities (hospitals) */}
          {isHospitalType && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">Facilities</label>
                <p className="text-[11px] text-slate-400">Tap to select the facilities available at your hospital</p>
              </div>
              {facilityTypes.map(ft => {
                const facilities = facilitiesMeta.filter(f => Number(f.facility_type_id) === Number(ft.id));
                if (facilities.length === 0) return null;
                return (
                  <div key={ft.id} className="space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{ft.name}</p>
                    <div className="flex flex-wrap gap-2">
                      {facilities.map(facility => {
                        const isSelected = (profile.facility_ids || []).includes(facility.id);
                        return (
                          <button
                            key={facility.id}
                            type="button"
                            onClick={() => {
                              const current = profile.facility_ids || [];
                              setProfile({
                                ...profile,
                                facility_ids: isSelected
                                  ? current.filter((id: number) => id !== facility.id)
                                  : [...current, facility.id],
                              });
                            }}
                            className={cn(
                              "px-3 h-10 rounded-xl text-xs font-bold border transition-all",
                              isSelected
                                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                                : "bg-slate-50 text-slate-600 border-slate-200"
                            )}
                          >
                            {facility.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Associated Doctors (hospitals) */}
          {isHospitalType && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">Associated Doctors</label>
                <p className="text-[11px] text-slate-400">Tap doctors who practice at your facility</p>
              </div>
              {doctorsMeta.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  No doctors available to associate yet.
                </div>
              ) : (
                doctorsMeta.map(doc => {
                  const isSelected = (profile.doctor_ids || []).includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        const current = profile.doctor_ids || [];
                        setProfile({
                          ...profile,
                          doctor_ids: isSelected
                            ? current.filter((id: number) => id !== doc.id)
                            : [...current, doc.id],
                        });
                      }}
                      className={cn(
                        "w-full p-3 rounded-2xl border transition-all flex items-center gap-3 text-left",
                        isSelected
                          ? "bg-slate-900 border-slate-900 text-white shadow-sm"
                          : "bg-white border-slate-200 text-slate-700"
                      )}
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-100 shrink-0 flex items-center justify-center">
                        {doc.profile_photo ? (
                          <img src={doc.profile_photo} alt={doc.first_name} className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-5 h-5 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-xs font-bold truncate", isSelected && "text-white")}>
                          {doc.first_name} {doc.last_name}
                        </p>
                        <p className={cn("text-[11px] truncate", isSelected ? "text-white/60" : "text-slate-400")}>
                          {doc.type_name}
                        </p>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Vehicles (ambulance / mortuary van) */}
          {isAmbulanceType && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Vehicles</label>
                  <p className="text-[11px] text-slate-400">Register the vehicles in your fleet</p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfile({
                    ...profile,
                    vehicles: [...(profile.vehicles || []), normalizeVehicleRow({})],
                  })}
                  className="px-3 h-9 rounded-xl bg-primary text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Vehicle
                </button>
              </div>

              {(profile.vehicles || []).length === 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  No vehicles added yet.
                </div>
              )}

              {(profile.vehicles || []).map((v: any, vIdx: number) => (
                <div key={vIdx} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/70 space-y-3 relative">
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...profile.vehicles];
                      next.splice(vIdx, 1);
                      setProfile({ ...profile, vehicles: next });
                    }}
                    aria-label="Remove vehicle"
                    className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-rose-500 flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Reg No</label>
                      <input
                        type="text"
                        value={v.vehicle_number || ''}
                        placeholder="WB 01 AB 1234"
                        onChange={e => {
                          const next = [...profile.vehicles];
                          next[vIdx] = { ...next[vIdx], vehicle_number: e.target.value.toUpperCase() };
                          setProfile({ ...profile, vehicles: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Type</label>
                      <select
                        value={v.type || ''}
                        onChange={e => {
                          const next = [...profile.vehicles];
                          next[vIdx] = { ...next[vIdx], type: e.target.value };
                          setProfile({ ...profile, vehicles: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-2 text-xs font-bold"
                      >
                        <option value="">Select Type</option>
                        {VEHICLE_TYPES.map(vt => (
                          <option key={vt} value={vt}>
                            {vt === 'Hearse' ? 'Hearse / Mortuary' : vt === 'Basic Life Support' ? 'BLS (Basic Life Support)' : vt === 'Advanced Life Support' ? 'ALS (Advanced Life Support)' : vt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Model / Make</label>
                      <input
                        type="text"
                        value={v.model || ''}
                        placeholder="Force Traveler, Omni"
                        onChange={e => {
                          const next = [...profile.vehicles];
                          next[vIdx] = { ...next[vIdx], model: e.target.value };
                          setProfile({ ...profile, vehicles: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Contact</label>
                      <input
                        type="tel"
                        maxLength={10}
                        value={v.contact_number || ''}
                        placeholder="10 digit mobile"
                        onChange={e => {
                          const next = [...profile.vehicles];
                          next[vIdx] = { ...next[vIdx], contact_number: e.target.value.replace(/\D/g, '').slice(0, 10) };
                          setProfile({ ...profile, vehicles: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">City Operation</label>
                      <select
                        value={v.city || ''}
                        onChange={e => {
                          const next = [...profile.vehicles];
                          next[vIdx] = { ...next[vIdx], city: e.target.value };
                          setProfile({ ...profile, vehicles: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      >
                        <option value="">Select City</option>
                        {(citiesMeta || []).map((c: any) => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Image</label>
                      <div className="flex items-center gap-3">
                        {v.vehicle_image ? (
                          <img src={v.vehicle_image} alt="" className="w-12 h-12 object-cover rounded-xl border border-slate-200" />
                        ) : (
                          <div className="w-12 h-12 border border-slate-200 rounded-xl flex items-center justify-center text-slate-300 bg-white">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                        <label className="flex-1 text-center py-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold rounded-xl transition-colors cursor-pointer">
                          {v.vehicle_image ? 'Change Image' : 'Upload Image'}
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*"
                            onChange={e => handleDocFileChange(e, `vehicles.${vIdx}.vehicle_image`)}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Qualifications (individual) */}
          {showQualifications && (
            <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Qualifications</label>
                  <p className="text-[11px] text-slate-400">Add your degrees and medical registrations</p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfile({
                    ...profile,
                    qualifications_list: [...(profile.qualifications_list || []), normalizeQualRow({})],
                  })}
                  className="px-3 h-9 rounded-xl bg-primary text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>

              {(profile.qualifications_list || []).length === 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  No qualifications added yet.
                </div>
              )}

              {(profile.qualifications_list || []).map((q: any, qIdx: number) => (
                <div key={qIdx} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/70 space-y-3 relative">
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...profile.qualifications_list];
                      next.splice(qIdx, 1);
                      setProfile({ ...profile, qualifications_list: next });
                    }}
                    aria-label="Remove qualification"
                    className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-rose-500 flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Qualification</label>
                      <select
                        value={String(q.qualification_id ?? '')}
                        onChange={e => {
                          const next = [...profile.qualifications_list];
                          next[qIdx] = { ...next[qIdx], qualification_id: e.target.value ? Number(e.target.value) : '' };
                          setProfile({ ...profile, qualifications_list: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      >
                        <option value="">Select</option>
                        {qualifications.map(qm => <option key={qm.id} value={qm.id}>{qm.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Passing Year</label>
                      <input
                        type="text"
                        list="cgYearList"
                        pattern="\d{4}"
                        placeholder="YYYY"
                        value={q.year_of_passing || ''}
                        onChange={e => {
                          const next = [...profile.qualifications_list];
                          next[qIdx] = { ...next[qIdx], year_of_passing: e.target.value.replace(/\D/g, '').slice(0, 4) };
                          setProfile({ ...profile, qualifications_list: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Reg Number</label>
                      <input
                        type="text"
                        value={q.registration_number || ''}
                        onChange={e => {
                          const next = [...profile.qualifications_list];
                          next[qIdx] = { ...next[qIdx], registration_number: e.target.value };
                          setProfile({ ...profile, qualifications_list: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Institute</label>
                      <input
                        type="text"
                        value={q.institute_name || ''}
                        onChange={e => {
                          const next = [...profile.qualifications_list];
                          next[qIdx] = { ...next[qIdx], institute_name: e.target.value };
                          setProfile({ ...profile, qualifications_list: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Registration Authority</label>
                      <input
                        type="text"
                        value={q.registration_authority || ''}
                        onChange={e => {
                          const next = [...profile.qualifications_list];
                          next[qIdx] = { ...next[qIdx], registration_authority: e.target.value };
                          setProfile({ ...profile, qualifications_list: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Other</label>
                      <input
                        type="text"
                        value={q.other || ''}
                        onChange={e => {
                          const next = [...profile.qualifications_list];
                          next[qIdx] = { ...next[qIdx], other: e.target.value };
                          setProfile({ ...profile, qualifications_list: next });
                        }}
                        className="w-full h-11 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>
              ))}
              <datalist id="cgYearList">
                {Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i).map(year => (
                  <option key={year} value={year} />
                ))}
              </datalist>
            </div>
          )}

          {/* Location Card */}
          <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Pincode</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={profile.pincode || ''}
                onChange={e => handlePincodeChange(e.target.value)}
                placeholder="6-digit pincode"
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">City / Village</label>
              <input
                type="text"
                value={profile.city || ''}
                onChange={e => setProfile({ ...profile, city: e.target.value })}
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Practice Address</label>
              <textarea
                rows={2}
                value={profile.address || ''}
                onChange={e => setProfile({ ...profile, address: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 resize-none"
              />
            </div>
          </div>

          {/* Weekly Schedule Card */}
          <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">Weekly Schedule</label>
                <p className="text-[11px] text-slate-400">Tap days you are available, then pick start & end times</p>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Mon–Fri', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
                { label: 'Mon–Sat', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] },
                { label: 'Every Day', days: WEEKDAYS },
              ].map((preset) => {
                const isExactMatch = (profile.availability || []).every((a: any) =>
                  preset.days.includes(a.day) ? a.active : !a.active
                );
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      const next = (profile.availability || []).map((a: any) => ({
                        ...a,
                        active: preset.days.includes(a.day),
                        slots: a.slots?.length ? a.slots : ['09:00-13:00'],
                      }));
                      setProfile({ ...profile, availability: next });
                    }}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all',
                      isExactMatch
                        ? 'bg-primary/10 border-primary/40 text-primary'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* 7 Day Toggle Pills */}
            <div className="grid grid-cols-7 gap-1.5">
              {(profile.availability || []).map((item: any, idx: number) => (
                <button
                  key={item.day}
                  type="button"
                  onClick={() => {
                    const next = [...profile.availability];
                    next[idx] = {
                      ...next[idx],
                      active: !next[idx].active,
                      slots: next[idx].slots?.length ? next[idx].slots : ['09:00-13:00'],
                    };
                    setProfile({ ...profile, availability: next });
                  }}
                  aria-label={`Toggle ${item.day}`}
                  className={cn(
                    'h-10 rounded-2xl text-[11px] font-extrabold uppercase tracking-wider transition-all flex items-center justify-center border',
                    item.active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  )}
                >
                  {item.day.slice(0, 3)}
                </button>
              ))}
            </div>

            {/* Active Day Time Range Pickers */}
            {(() => {
              const activeItems = (profile.availability || [])
                .map((item: any, idx: number) => ({ item, idx }))
                .filter(({ item }: any) => item.active);

              if (activeItems.length === 0) {
                return (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    Tap one or more days above to set your visiting hours.
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {activeItems.map(({ item, idx }: any, activeOrder: number) => {
                    const is247 = Array.isArray(item.slots) && item.slots.includes('Open 24/7');
                    const timeSlots = is247 ? [] : (item.slots?.length ? item.slots : ['09:00-13:00']);

                    return (
                      <div key={item.day} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/70 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">{item.day}</span>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={is247}
                              aria-label={`Open 24/7 on ${item.day}`}
                              onClick={() => {
                                const next = [...profile.availability];
                                next[idx] = {
                                  ...next[idx],
                                  slots: is247 ? ['09:00-13:00'] : ['Open 24/7'],
                                };
                                setProfile({ ...profile, availability: next });
                              }}
                              className="inline-flex items-center gap-2 cursor-pointer select-none"
                            >
                              <span className={cn('text-[11px] font-bold', is247 ? 'text-success' : 'text-slate-600')}>
                                24/7
                              </span>
                              <span
                                className={cn(
                                  'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200',
                                  is247 ? 'bg-success' : 'bg-slate-300'
                                )}
                              >
                                <span
                                  className={cn(
                                    'inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200',
                                    is247 ? 'translate-x-4.5' : 'translate-x-0.5'
                                  )}
                                />
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...profile.availability];
                                next[idx] = { ...next[idx], active: false };
                                setProfile({ ...profile, availability: next });
                              }}
                              aria-label={`Remove ${item.day}`}
                              className="w-7 h-7 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-rose-500 flex items-center justify-center"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {!is247 && (
                          <div className="space-y-2">
                            {timeSlots.map((slot: string, slotIdx: number) => {
                              const { start, end } = parseSlotRange(slot);
                              const slotError = getSlotValidationError(timeSlots, slotIdx);
                              return (
                                <div key={slotIdx} className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <div className="flex-1 grid grid-cols-2 gap-2">
                                      <div className={cn(
                                        'bg-white border rounded-xl px-2.5 py-1.5 transition-colors',
                                        slotError ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
                                      )}>
                                        <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">From</span>
                                        <input
                                          type="time"
                                          value={start}
                                          onChange={(e) => {
                                            const newStart = e.target.value || '09:00';
                                            const newStartMins = toMinutes(newStart);
                                            const endMins = toMinutes(end);
                                            const adjustedEnd = newStartMins >= endMins && newStartMins < 23 * 60 + 59
                                              ? minutesToHHMM(newStartMins + 60)
                                              : end;
                                            const next = [...profile.availability];
                                            const updatedSlots = [...timeSlots];
                                            updatedSlots[slotIdx] = `${newStart}-${adjustedEnd}`;
                                            next[idx] = { ...next[idx], slots: updatedSlots };
                                            setProfile({ ...profile, availability: next });
                                          }}
                                          className="w-full text-xs font-bold text-slate-800 bg-transparent focus:outline-none"
                                        />
                                      </div>
                                      <div className={cn(
                                        'bg-white border rounded-xl px-2.5 py-1.5 transition-colors',
                                        slotError ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
                                      )}>
                                        <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">To</span>
                                        <input
                                          type="time"
                                          min={start}
                                          value={end}
                                          onChange={(e) => {
                                            const newEnd = e.target.value || '13:00';
                                            const next = [...profile.availability];
                                            const updatedSlots = [...timeSlots];
                                            updatedSlots[slotIdx] = `${start}-${newEnd}`;
                                            next[idx] = { ...next[idx], slots: updatedSlots };
                                            setProfile({ ...profile, availability: next });
                                          }}
                                          className="w-full text-xs font-bold text-slate-800 bg-transparent focus:outline-none"
                                        />
                                      </div>
                                    </div>
                                    {timeSlots.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = [...profile.availability];
                                          next[idx] = {
                                            ...next[idx],
                                            slots: timeSlots.filter((_: string, i: number) => i !== slotIdx),
                                          };
                                          setProfile({ ...profile, availability: next });
                                        }}
                                        aria-label="Remove time slot"
                                        className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-rose-500 flex items-center justify-center shrink-0"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  {slotError && (
                                    <p className="text-[11px] font-semibold text-rose-600 px-1">{slotError}</p>
                                  )}
                                </div>
                              );
                            })}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...profile.availability];
                                  const newSlot = suggestNextSlot(timeSlots);
                                  next[idx] = { ...next[idx], slots: [...timeSlots, newSlot] };
                                  setProfile({ ...profile, availability: next });
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Time Slot
                              </button>

                              {activeOrder === 0 && activeItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const hasErr = timeSlots.some((_: string, i: number) => getSlotValidationError(timeSlots, i));
                                    if (hasErr) {
                                      setToast({ message: `Fix ${item.day}'s time range before copying`, type: 'error' });
                                      return;
                                    }
                                    const sourceSlots = [...(item.slots || ['09:00-13:00'])];
                                    const next = (profile.availability || []).map((a: any) =>
                                      a.active ? { ...a, slots: [...sourceSlots] } : a
                                    );
                                    setProfile({ ...profile, availability: next });
                                    setToast({ message: `Copied ${item.day}'s hours to all active days`, type: 'success' });
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-primary"
                                >
                                  <Copy className="w-3 h-3" /> Apply to all active days
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}

          </div>

          {/* Booking Contact & Special Attraction */}
          <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Booking & Promotions</p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Booking Phone</label>
              <input
                type="tel"
                maxLength={10}
                value={profile.booking_phone || ''}
                onChange={e => setProfile({ ...profile, booking_phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                placeholder="10-digit booking number"
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Booking WhatsApp</label>
              <input
                type="tel"
                maxLength={10}
                value={profile.booking_whatsapp || ''}
                onChange={e => setProfile({ ...profile, booking_whatsapp: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                placeholder="10-digit WhatsApp number"
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Booking Form URL</label>
              <input
                type="url"
                value={profile.booking_form_url || ''}
                onChange={e => setProfile({ ...profile, booking_form_url: e.target.value })}
                placeholder="https://..."
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500" /> Special Attraction
              </label>
              <textarea
                rows={3}
                value={profile.special_attraction || ''}
                onChange={e => setProfile({ ...profile, special_attraction: e.target.value })}
                placeholder="e.g. Free health checkup camp every Sunday. Links like [text](url) are clickable."
                className="w-full bg-amber-50/50 border border-amber-200 rounded-2xl p-4 text-sm font-medium text-slate-800 resize-none placeholder:text-amber-400/70"
              />
            </div>
          </div>

          {/* Geo Coordinates */}
          <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Geo-Coordinates</p>
            <button
              type="button"
              onClick={handleCaptureLocation}
              className="w-full h-12 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-800 active:scale-[0.98] transition-all"
            >
              <Navigation className="w-4 h-4" /> Capture Current Location
            </button>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={profile.latitude ?? ''}
                  onChange={e => setProfile({ ...profile, latitude: e.target.value === '' ? '' : Number(e.target.value) })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={profile.longitude ?? ''}
                  onChange={e => setProfile({ ...profile, longitude: e.target.value === '' ? '' : Number(e.target.value) })}
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
                />
              </div>
            </div>
          </div>

          <Button fullWidth type="submit" loading={saving} className="h-12 rounded-2xl text-xs font-bold">
            <Check className="w-4 h-4" /> Save Changes
          </Button>
        </form>
      )}

      {/* Set Password Bottom Sheet */}
      {showPasswordSheet && (
        <div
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
                onClick={() => setShowPasswordSheet(false)}
                className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500"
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
        <p className="text-[11px] font-medium text-slate-500">{label}</p>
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
