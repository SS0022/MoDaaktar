/**
 * CaregiverForm — full add/edit caregiver wizard (identity, professional, availability, locations).
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { Activity, Building2, Camera, Check, ChevronDown, ChevronRight, ChevronUp, Database, Droplets, ExternalLink, GraduationCap, LayoutGrid, Link2, Loader2, Mail, MapPin, Pencil, Plus, Search, ShieldCheck, Skull, Stethoscope, Trash2, Truck, Upload, UserCheck, UserCircle, UserPlus, Users, X, Zap, Image as ImageIcon } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent, caregiverTypeIcon, resolveTypeIcon } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';
import { motion, AnimatePresence } from 'motion/react';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { SmartAIAssistant } from '@/src/components/molecules/SmartAIAssistant';
import { useOrg } from '@/src/contexts/OrgContext';
import { mapCaregiverData, CAREGIVER_FALLBACK_IMAGE } from '@/src/lib/utils';
import { capturePhotoAsFile } from '@/src/lib/camera';

const AVAIL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const AVAIL_DAY_NAMES: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const AVAIL_PRESETS: { label: string; days: string[] }[] = [
  { label: 'Mon-Fri', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
  { label: 'Mon-Sat', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
  { label: 'Every Day', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
];

const availTimeToMinutes = (t?: string): number | null => {
  if (!t) return null;
  const parts = String(t).split(':').map(Number);
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  return parts[0] * 60 + parts[1];
};

// Returns indices of slots that are zero-length, duplicate, or overlap another slot on the same day
const findSlotConflicts = (slots: any[]): Set<number> => {
  const bad = new Set<number>();
  const list = slots || [];
  for (let i = 0; i < list.length; i++) {
    const s1 = availTimeToMinutes(list[i]?.start);
    const e1 = availTimeToMinutes(list[i]?.end);
    if (s1 === null || e1 === null || s1 >= e1) { bad.add(i); continue; }
    for (let j = i + 1; j < list.length; j++) {
      const s2 = availTimeToMinutes(list[j]?.start);
      const e2 = availTimeToMinutes(list[j]?.end);
      if (s2 === null || e2 === null || s2 >= e2) { bad.add(j); continue; }
      if (s1 < e2 && s2 < e1) { bad.add(i); bad.add(j); }
    }
  }
  return bad;
};

const weeklyHasConflict = (weekly: any): boolean => {
  if (!weekly) return false;
  return Object.values(weekly).some((w: any) => Number(w?.is247) !== 1 && findSlotConflicts(w?.slots).size > 0);
};

const availabilityHasConflict = (list: any[]): boolean =>
  (list || []).some(a => weeklyHasConflict(a?.weekly));

// Default for "Add Time Slot": starts right after the latest existing end so it never conflicts
const nextFreeSlot = (slots: any[]): { start: string; end: string } => {
  const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  if (!slots || slots.length === 0) return { start: '09:00', end: '17:00' };
  const maxEnd = slots.reduce((acc: number, s: any) => Math.max(acc, availTimeToMinutes(s?.end) ?? 0), 0);
  if (maxEnd <= 0 || maxEnd >= 22 * 60) {
    // Day is full late — try the gap before the earliest slot instead
    const minStart = slots.reduce((acc: number, s: any) => Math.min(acc, availTimeToMinutes(s?.start) ?? 24 * 60), 24 * 60);
    if (minStart >= 120) return { start: '00:00', end: fmt(minStart) };
    return { start: '09:00', end: '17:00' };
  }
  return { start: fmt(maxEnd), end: fmt(Math.min(maxEnd + 120, 23 * 60)) };
};

function parseAvailWeekdays(raw: any): string[] {
  let days: any = raw;
  if (typeof days === 'string') {
    try {
      const parsed = JSON.parse(days);
      days = Array.isArray(parsed) ? parsed : days.split(',');
    } catch {
      days = days.split(',');
    }
  }
  if (!Array.isArray(days)) return [];
  return days
    .map((d: any) => {
      const key = String(d).trim().slice(0, 3).toLowerCase();
      return AVAIL_DAYS.find(x => x.toLowerCase() === key) || '';
    })
    .filter(Boolean);
}

function parseAvailSlots(raw: any): { start: string; end: string }[] {
  let arr: any = raw;
  if (typeof arr === 'string') {
    try {
      arr = JSON.parse(arr);
    } catch {
      arr = arr.split(',');
    }
  }
  if (!Array.isArray(arr)) return [];
  const to24 = (h: string, mm: string, ap?: string) => {
    let n = parseInt(h, 10) % 24;
    if (ap) {
      const upper = ap.toUpperCase();
      if (upper === 'PM' && n !== 12) n += 12;
      if (upper === 'AM' && n === 12) n = 0;
    }
    return `${String(n).padStart(2, '0')}:${mm}`;
  };
  const fromRange = (s: any): { start: string; end: string } | null => {
    if (s && typeof s === 'object' && s.start && s.end) return { start: String(s.start), end: String(s.end) };
    const m = String(s || '').match(/(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\s*[-–]\s*(\d{1,2}):(\d{2})\s*([AaPp][Mm])?/);
    if (!m) return null;
    return { start: to24(m[1], m[2], m[3]), end: to24(m[4], m[5], m[6]) };
  };
  const out: { start: string; end: string }[] = [];
  for (const ts of arr) {
    // Legacy grouped shape: { day: 'Monday', slots: ['09:00-13:00', ...] }
    if (ts && typeof ts === 'object' && ts.day && Array.isArray(ts.slots)) {
      for (const s of ts.slots) {
        const parsed = fromRange(s);
        if (parsed) out.push(parsed);
      }
      continue;
    }
    const parsed = fromRange(ts);
    if (parsed) out.push(parsed);
  }
  return out;
}

// Groups saved availability rows (legacy shared-days rows or one-row-per-day
// records) into one card per service location with a per-day weekly schedule.
function groupAvailabilityForEdit(rows: any[]): any[] {
  const groups: any[] = [];
  const byKey: Record<string, any> = {};
  for (const avail of rows || []) {
    const key = JSON.stringify([avail.pincode || '', avail.address || '', avail.city || '', avail.district || '', avail.state || '', avail.latitude ?? '', avail.longitude ?? '']);
    let g = byKey[key];
    if (!g) {
      g = { ...avail, weekly: {} };
      byKey[key] = g;
      groups.push(g);
    }
    for (const f of ['booking_phone', 'booking_whatsapp', 'booking_form_url', 'special_attraction', 'booking_condition']) {
      if (!g[f] && avail[f]) g[f] = avail[f];
    }
    const days = parseAvailWeekdays(avail.weekdays);
    const slots = parseAvailSlots(avail.time_slots);
    const is247 = Number(avail.is_24_7) === 1;
    for (const day of days) {
      g.weekly[day] = { is247, slots };
    }
  }
  return groups;
}

// Expands per-location weekly schedules into the canonical one-row-per-day
// availability shape. Rows without a weekly map pass through untouched.
function flattenAvailabilityForSave(rows: any[]): any[] {
  const out: any[] = [];
  for (const row of rows || []) {
    if (!row.weekly || Object.keys(row.weekly).length === 0) {
      out.push(row);
      continue;
    }
    const loc = { ...row };
    delete loc.weekly;
    delete loc.id;
    delete loc.location_id;
    delete loc.weekdays;
    delete loc.time_slots;
    delete loc.is_24_7;
    for (const day of AVAIL_DAYS) {
      const w = row.weekly[day];
      if (!w) continue;
      out.push({ ...loc, weekdays: [day], time_slots: w.is247 ? [] : (w.slots || []), is_24_7: w.is247 ? 1 : 0 });
    }
  }
  return out;
}

function CaregiverForm({ onClose, editingId, showConfirm, showAlert, triggerEmail, variant = 'panel', footerOffsetClass, bare = false }: {
  onClose?: () => void,
  editingId: number | null,
  showConfirm?: any,
  showAlert?: any,
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>,
  /** 'panel' = admin stepper (horizontal pills). 'timeline' = public wizard with a vertical step rail on lg+. */
  variant?: 'panel' | 'timeline',
  /** timeline only: bottom offset for the sticky footer, e.g. to clear a fixed bottom nav dock */
  footerOffsetClass?: string,
  /** timeline only: app-embedded mode — no card box, no card header/close; the page supplies the title bar */
  bare?: boolean
}) {
  const isTimeline = variant === 'timeline';
  const { settings } = useOrg();
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [linkModal, setLinkModal] = useState<{
    idx: number;
    start: number;
    end: number;
    label: string;
    url: string;
    error?: string;
  } | null>(null);

  const validateCaregiverField = (field: string, value: any) => {
    const val = String(value ?? '').trim();
    let error = '';
    if (field === 'first_name' && !val) error = 'First name is required';
    else if (field === 'mobile') {
      if (!val) error = 'Mobile number is required';
      else if (!/^\d{10}$/.test(val)) error = 'Enter a valid 10-digit mobile number';
    } else if (field === 'whatsapp' && val && !/^\d{10}$/.test(val)) {
      error = 'Enter a valid 10-digit WhatsApp number';
    } else if (field === 'email' && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      error = 'Enter a valid email address';
    } else if (field === 'pincode' && val && !/^\d{6}$/.test(val)) {
      error = 'Enter a valid 6-digit pincode';
    } else if (field === 'business_name' && !val) {
      error = 'Business name is required';
    } else if (field === 'gst_number' && val && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(val)) {
      error = 'Enter a valid 15-character GSTIN';
    }

    setFieldErrors(prev => {
      if (!error) {
        const { [field]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [field]: error };
    });
    return !error;
  };

  // Fields that get an AJAX (server-side) re-validation on blur:
  // server checks type, required-ness (per caregiver type) and DB uniqueness.
  const CAREGIVER_AJAX_FIELDS = new Set(['first_name', 'mobile', 'whatsapp', 'email', 'pincode', 'business_name', 'gst_number', 'registration_number']);
  const caregiverAjaxSeqRef = useRef<Record<string, number>>({});

  const blurValidateCaregiverField = (field: string, value: any) => {
    const localOk = validateCaregiverField(field, value);
    if (!localOk || !CAREGIVER_AJAX_FIELDS.has(field)) return;

    const seq = (caregiverAjaxSeqRef.current[field] || 0) + 1;
    caregiverAjaxSeqRef.current[field] = seq;

    fetch('/api/caregivers/validate-field', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        field,
        value,
        excludeId: localId ?? editingId ?? null,
        caregiverTypeId: formData.caregiver_type_id ?? null
      })
    })
      .then(r => r.json())
      .then(res => {
        if (caregiverAjaxSeqRef.current[field] !== seq) return; // stale response
        setFieldErrors(prev => {
          if (res?.valid) {
            const { [field]: _, ...rest } = prev;
            return rest;
          }
          return { ...prev, [field]: res?.error || 'Invalid value' };
        });
      })
      .catch(() => { /* server unreachable — keep client-side result */ });
  };

  const clearCaregiverFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors(prev => {
        const { [field]: _, ...rest } = prev;
        return rest;
      });
    }
  };
  const [types, setTypes] = useState<any[]>([]);
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [specialityTypes, setSpecialityTypes] = useState<any[]>([]);
  const [allSpecialities, setAllSpecialities] = useState<any[]>([]);
  const [qualificationsMetadata, setQualificationsMetadata] = useState<any[]>([]);

  const [activeStep, setActiveStep] = useState(0);
  const [localId, setLocalId] = useState<number | null>(editingId);
  const [completedSteps, setCompletedSteps] = useState<boolean[]>([false, false, false, false, false]);
  const [activeTypeIds, setActiveTypeIds] = useState<number[]>([]);
  const [facilityTypes, setFacilityTypes] = useState<any[]>([]);
  const [activeFacilityTypeIds, setActiveFacilityTypeIds] = useState<number[]>([]);

  const [formData, setFormData] = useState<any>({
    mobile: '',
    caregiver_type_id: '',
    caregiver_type_name: '',
    is_active: 1,
    profile: {
      salutation_id: '',
      first_name: '',
      last_name: '',
      gender: '',
      email: '',
      whatsapp: '',
      date_of_birth: '',
      blood_group_id: '',
      pincode: '',
      city: '',
      district: '',
      state: '',
      address: '',
      experience_years: '',
      profession: '',
      profile_photo: '',
      // Business/Diagnostic specific
      business_name: '',
      registration_number: '',
      registering_authority: '',
      gst_number: '',
      national_accreditation: '',
      global_accreditation: '',
      iso_standards: '',
      banner_photo: '',
      document_medical_license: '',
      document_identity_evidence: ''
    },
    specialities: [],
    diagnostic_services: [],
    facilities: [],
    associated_doctors: [],
    vehicles: [],
    qualifications: [],
    availability: []
  });

  const [cropperOpen, setCropperOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<'profile' | 'banner'>('profile');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const processImageFile = (file: File, target: 'profile' | 'banner' = 'profile') => {
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
      setCropTarget(target);
      setCropperOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>, target: 'profile' | 'banner' = 'profile') => {
    const file = e.target.files?.[0];
    if (file) processImageFile(file, target);
  };

  const handleCameraCapture = async (target: 'profile' | 'banner' = 'profile') => {
    const file = await capturePhotoAsFile();
    if (file) processImageFile(file, target);
  };

  const [diagnosticTypes, setDiagnosticTypes] = useState<any[]>([]);
  const [allDiagnosticServices, setAllDiagnosticServices] = useState<any[]>([]);
  const [activeDiagnosticTypeIds, setActiveDiagnosticTypeIds] = useState<number[]>([]);

  const isDiagCenter = useMemo(() => {
    return formData.caregiver_type_name?.includes('Diagnostic');
  }, [formData.caregiver_type_name]);

  const isHospital = useMemo(() => {
    return formData.caregiver_type_name?.includes('Hospital') || formData.caregiver_type_name?.includes('Clinic');
  }, [formData.caregiver_type_name]);

  const isAmbulance = useMemo(() => {
    return formData.caregiver_type_name?.includes('Ambulance') || formData.caregiver_type_name?.includes('Mortuary');
  }, [formData.caregiver_type_name]);

  const isDrugStore = useMemo(() => {
    return formData.caregiver_type_name?.includes('Drug') || formData.caregiver_type_name?.includes('Pharmacy');
  }, [formData.caregiver_type_name]);

  const isIndividual = useMemo(() => {
    return formData.caregiver_type_name?.includes('Individual') || formData.caregiver_type_name === 'Individual Caregiver';
  }, [formData.caregiver_type_name]);

  const steps = useMemo(() => {
    if (isDiagCenter) return ['Select Type', 'POC Profile', 'Business Profile', 'Diagnostic Services', 'Availability'];
    if (isHospital) return ['Select Type', 'POC Profile', 'Business Profile', 'Specialities', 'Facilities', 'Doctors', 'Availability'];
    if (isAmbulance) return ['Select Type', 'POC Profile', 'Business Profile', 'Vehicles'];
    if (isDrugStore) return ['Select Type', 'POC Profile', 'Business Profile', 'Specialities', 'Availability'];
    return ['Select Type', 'Basic Profile', 'Specialities', 'Qualifications', 'Availability'];
  }, [isDiagCenter, isHospital, isAmbulance, isDrugStore]);

  /** Public-facing step labels (admin jargon like 'POC Profile' translated for users) */
  const displaySteps = useMemo(
    () => steps.map(s => (s === 'POC Profile' ? 'Contact Person' : s)),
    [steps]
  );

  /** Timeline (public) completion screen + welcome-email de-dupe */
  const [finished, setFinished] = useState(false);
  const welcomeSentRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  /** Smooth-scroll to the first field flagged invalid (inputs carry aria-invalid) */
  const scrollToFirstError = () => {
    requestAnimationFrame(() => {
      rootRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const [facilitiesMetadata, setFacilitiesMetadata] = useState<any[]>([]);
  const [doctorsMetadata, setDoctorsMetadata] = useState<any[]>([]);
  const [doctorSearch, setDoctorSearch] = useState('');

  const doctorDisplayName = (doc: any) =>
    [doc?.salutation_name || 'Dr.', doc?.first_name, doc?.last_name].filter(Boolean).join(' ').trim();

  // Secondary title line: specialization, falling back to profession
  const doctorSubtitle = (doc: any) =>
    doc?.specializations || doc?.profession || 'Doctor';

  // Doctors already associated to this hospital (only these are listed as cards)
  const associatedDoctorsList = ((formData.associated_doctors || []) as number[])
    .map((id: number) => doctorsMetadata.find((d: any) => d.id === id))
    .filter(Boolean);

  // Search results exclude doctors already associated
  const searchResultsDoctors = (() => {
    const q = doctorSearch.trim().toLowerCase();
    if (!q) return [];
    return doctorsMetadata.filter((doc: any) => {
      if ((formData.associated_doctors || []).includes(doc.id)) return false;
      const name = `${doc.first_name || ''} ${doc.last_name || ''}`.toLowerCase();
      const specs = (doc.specializations || '').toLowerCase();
      const profession = (doc.profession || '').toLowerCase();
      return name.includes(q) || specs.includes(q) || profession.includes(q);
    });
  })();
  const [citiesMetadata, setCitiesMetadata] = useState<any[]>([]);

  useEffect(() => {
    const d = formData;
    const newCompleted = new Array(steps.length).fill(false);

    steps.forEach((label, idx) => {
      if (label === 'Select Type') newCompleted[idx] = !!d.caregiver_type_id;
      if (label === 'POC Profile' || label === 'Basic Profile') newCompleted[idx] = !!d.profile?.first_name && !!d.mobile;
      if (label === 'Business Profile') newCompleted[idx] = !!d.profile?.business_name;
      if (label === 'Specialities') newCompleted[idx] = d.specialities && d.specialities.length > 0;
      if (label === 'Diagnostic Services') newCompleted[idx] = d.diagnostic_services && d.diagnostic_services.length > 0;
      if (label === 'Facilities') newCompleted[idx] = d.facilities && d.facilities.length > 0;
      if (label === 'Qualifications') newCompleted[idx] = d.qualifications && d.qualifications.length > 0;
      if (label === 'Availability') newCompleted[idx] = d.availability && d.availability.length > 0;
      if (label === 'Vehicles') newCompleted[idx] = d.vehicles && d.vehicles.length > 0;
      if (label === 'Doctors') newCompleted[idx] = true; // Optional
    });

    setCompletedSteps(newCompleted);
  }, [formData, steps]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [t, s, b, st, sp, q, dt, ds, fac, doc, cityRes, ft] = await Promise.all([
          fetch('/api/caregiver-types').then(r => r.json()),
          fetch('/api/salutations').then(r => r.json()),
          fetch('/api/blood-groups').then(r => r.json()),
          fetch('/api/speciality-types').then(r => r.json()),
          fetch('/api/specialities').then(r => r.json()),
          fetch('/api/qualifications').then(r => r.json()),
          fetch('/api/diagnostic-types').then(r => r.json()),
          fetch('/api/diagnostic-services').then(r => r.json()),
          fetch('/api/hospital-facilities').then(r => r.json()),
          fetch('/api/associatable-doctors').then(r => r.json()),
          fetch('/api/cities').then(r => r.json()),
          fetch('/api/facility-types').then(r => r.json())
        ]);
        if (t.status === 'success') setTypes(t.data);
        if (s.status === 'success') setSalutations(s.data);
        if (b.status === 'success') setBloodGroups(b.data);
        if (st.status === 'success') setSpecialityTypes(st.data);
        if (sp.status === 'success') setAllSpecialities(sp.data);
        if (q.status === 'success') setQualificationsMetadata(q.data);
        if (dt.status === 'success') setDiagnosticTypes(dt.data);
        if (ds.status === 'success') setAllDiagnosticServices(ds.data);
        if (fac.status === 'success') setFacilitiesMetadata(fac.data);
        if (doc.status === 'success') setDoctorsMetadata(doc.data);
        if (cityRes.status === 'success') setCitiesMetadata(cityRes.data);
        if (ft.status === 'success') setFacilityTypes(ft.data);

        if (editingId) {
          setLoading(true);
          const res = await fetch(`/api/caregivers/${editingId}`);
          const data = await res.json();
          if (data.status === 'success') {
            const d = data.data;
            const profile = d.profile || {};

            if (profile.date_of_birth) {
              const dob = new Date(profile.date_of_birth);
              if (!isNaN(dob.getTime())) {
                profile.date_of_birth = dob.toISOString().split('T')[0];
              } else {
                profile.date_of_birth = profile.date_of_birth.split('T')[0];
              }
            }

            setFormData({
              mobile: d.mobile,
              caregiver_type_id: d.caregiver_type_id,
              caregiver_type_name: d.type_name,
              is_active: d.is_active,
              profile: profile,
              specialities: d.specialities || [],
              diagnostic_services: d.diagnostic_services || [],
              facilities: d.facilities || [],
              associated_doctors: d.associated_doctors || [],
              vehicles: d.vehicles || [],
              qualifications: d.qualifications || [],
              availability: groupAvailabilityForEdit(d.availability || []).map((avail: any) => ({
                ...avail,
                booking_phone: avail.booking_phone || d.mobile || '',
                booking_whatsapp: avail.booking_whatsapp || profile.whatsapp || '',
                booking_form_url: avail.booking_form_url || ''
              }))
            });

            // Derive active speciality types
            if (d.specialities && d.specialities.length > 0 && sp.data) {
              const types = (sp.data as any[])
                .filter(s => d.specialities.includes(s.id))
                .map(s => s.speciality_type_id);
              setActiveTypeIds(Array.from(new Set(types)));
            }

            // Derive active diagnostic types
            if (d.diagnostic_services && d.diagnostic_services.length > 0 && ds.data) {
              const types = (ds.data as any[])
                .filter(s => d.diagnostic_services.includes(s.id))
                .map(s => s.diagnostic_type_id);
              setActiveDiagnosticTypeIds(Array.from(new Set(types)));
            }

            // Derive active facility types
            if (d.facilities && d.facilities.length > 0 && fac.data) {
              const types = (fac.data as any[])
                .filter(f => d.facilities.includes(f.id))
                .map(f => f.facility_type_id);
              setActiveFacilityTypeIds(Array.from(new Set(types)));
            }

            setActiveStep(1);
          }
          setLoading(false);
        }
      } catch (e) { console.error(e); }
    };
    fetchData();
  }, [editingId]);

  const handlePincodeLookup = async (pincode: string, index?: number) => {
    if (pincode.length === 6) {
      try {
        const res = await fetch(`/api/pincodes/${pincode}`);
        const json = await res.json();
        if (json.status === 'success') {
          const { city, district, state } = json.data;
          if (index !== undefined) {
            setFormData((prev: any) => {
              const newAvail = [...(prev.availability || [])];
              if (newAvail[index]) {
                newAvail[index] = {
                  ...newAvail[index],
                  pincode,
                  city,
                  district,
                  state
                };
              }
              return { ...prev, availability: newAvail };
            });
          } else {
            setFormData((prev: any) => ({
              ...prev,
              profile: {
                ...prev.profile,
                pincode,
                city,
                district,
                state
              }
            }));
          }
        }
      } catch (e) { console.error(e); }
    }
  };

  const handleSubmit = async () => {
    if (availabilityHasConflict(formData.availability)) {
      showAlert('Time Conflict', 'Some days have overlapping or duplicate time ranges. Please fix them in the Availability step before saving.', 'danger');
      return;
    }
    setLoading(true);
    try {
      const targetId = localId || editingId;
      const url = targetId ? `/api/caregivers/${targetId}` : '/api/caregivers';
      const method = targetId ? 'PUT' : 'POST';
      const shouldSendWelcome = Boolean(isTimeline && formData.profile?.email && !welcomeSentRef.current);
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          availability: flattenAvailabilityForSave(formData.availability),
          source: isTimeline ? 'website' : 'admin',
          send_welcome_email: shouldSendWelcome,
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        if (isTimeline) {
          // Public flow: server triggers caregiver_welcome_mail when send_welcome_email is true
          if (shouldSendWelcome) {
            welcomeSentRef.current = true;
          }
          const newCompleted = [...completedSteps];
          newCompleted[steps.length - 1] = true;
          setCompletedSteps(newCompleted);
          setFinished(true);
        } else {
          showAlert('Success', editingId ? 'Caregiver updated.' : 'Caregiver saved successfully.', 'success');
          onClose();
        }
      } else {
        showAlert('Error', data.message || 'Operation failed', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Network fault', 'danger');
    }
    setLoading(false);
  };

  const addQualification = () => {
    setFormData({
      ...formData,
      qualifications: [...formData.qualifications, {
        qualification_id: '',
        year_of_passing: '',
        institute_name: '',
        registration_number: '',
        registration_authority: '',
        other: ''
      }]
    });
  };

  const addAvailability = () => {
    setFormData({
      ...formData,
      availability: [...formData.availability, {
        pincode: '',
        address: '',
        city: '',
        district: '',
        state: '',
        weekly: {},
        special_attraction: '',
        booking_phone: formData.mobile || '',
        booking_whatsapp: formData.profile.whatsapp || '',
        booking_form_url: ''
      }]
    });
  };

  const moveAvailability = (idx: number, direction: 'up' | 'down') => {
    const newAvail = [...formData.availability];
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= newAvail.length) return;

    const [movedItem] = newAvail.splice(idx, 1);
    newAvail.splice(targetIdx, 0, movedItem);

    setFormData({ ...formData, availability: newAvail });
  };

  const timeOptions = Array.from({ length: 48 }, (_, i) => {
    const h = Math.floor(i / 2);
    const m = (i % 2) * 30;
    const ampm = h >= 12 ? 'pm' : 'am';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    const displayM = m === 0 ? '00' : m;
    const val = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    return { val, label: `${displayH}:${displayM}${ampm}` };
  });

  const removeQualification = (index: number) => {
    const newQuals = formData.qualifications.filter((_: any, i: number) => i !== index);
    setFormData({ ...formData, qualifications: newQuals });
  };

  const saveProgress = async (nextStep?: number, stayOnPage = false) => {
    // Validate mobile before first save — inline error + scroll, no blocking dialog
    if (!localId && !formData.mobile) {
      validateCaregiverField('mobile', formData.mobile);
      if (activeStep !== 1) setActiveStep(1);
      scrollToFirstError();
      return;
    }

    setLoading(true);
    try {
      const url = localId ? `/api/caregivers/${localId}` : '/api/caregivers';
      const method = localId ? 'PUT' : 'POST';

      const isFinalWebsiteStep = Boolean(isTimeline && nextStep === undefined && !stayOnPage);
      const shouldSendWelcome = Boolean(isFinalWebsiteStep && formData.profile?.email && !welcomeSentRef.current);
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          availability: flattenAvailabilityForSave(formData.availability),
          source: isTimeline ? 'website' : 'admin',
          send_welcome_email: shouldSendWelcome,
        })
      });
      const data = await res.json();

      if (data.status === 'success') {
        if (!localId && data.id) {
          setLocalId(data.id);
        }
        if (shouldSendWelcome) {
          welcomeSentRef.current = true;
        }

        // Update completed status for the current step
        const newCompleted = [...completedSteps];
        newCompleted[activeStep] = true;
        setCompletedSteps(newCompleted);

        if (nextStep !== undefined) {
          setActiveStep(nextStep);
        } else if (stayOnPage) {
          showAlert('Saved', 'Caregiver details saved successfully.', 'success');
        } else if (isTimeline) {
          setFinished(true);
        } else {
          showAlert('Success', 'Profile finalized successfully.', 'success');
          onClose();
        }
      } else {
        showAlert('Error', data.message || 'Saving failed', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Network fault while saving', 'danger');
    }
    setLoading(false);
  };

  const maxCaregiverDob = useMemo(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const handlePOCProfileSave = () => {
    const okName = validateCaregiverField('first_name', formData.profile.first_name);
    const okMobile = validateCaregiverField('mobile', formData.mobile);
    if (!okName || !okMobile) {
      scrollToFirstError();
      return;
    }
    if (formData.profile.date_of_birth && formData.profile.date_of_birth > maxCaregiverDob) {
      showAlert('Minimum Age Required', 'Caregiver must be at least 18 years old.', 'danger');
      return;
    }
    saveProgress(2);
  };

  const handleBusinessProfileSave = () => {
    if (!validateCaregiverField('business_name', formData.profile.business_name)) {
      scrollToFirstError();
      return;
    }
    saveProgress(3);
  };

  const handleDiagnosticServicesSave = () => {
    if (!formData.diagnostic_services || formData.diagnostic_services.length === 0) {
      showAlert('Required', 'Please select at least one diagnostic service.', 'danger');
      return;
    }
    saveProgress(4);
  };

  const currentStepLabel = steps[activeStep];

  /** Close button: warn before discarding unsaved input (public flow only) */
  const handleCloseRequest = () => {
    const hasUnsavedInput = !localId && !editingId && !!(
      formData.caregiver_type_id || formData.mobile || formData.profile?.first_name || formData.profile?.business_name
    );
    if (isTimeline && hasUnsavedInput) {
      showConfirm?.('Discard registration?', 'Your entered details have not been saved yet. Closing now will lose them.', () => onClose?.());
    } else {
      onClose?.();
    }
  };

  /** Public flow: in-place completion screen (no silent redirect, explains OTP sign-in) */
  if (isTimeline && finished) {
    return (
      <div className={cn("p-8 md:p-12 text-center space-y-4 animate-in fade-in duration-300", !bare && "bg-white border border-slate-200/70 rounded-2xl shadow-xs")}>
        <div className="w-16 h-16 rounded-full bg-success/10 text-success flex items-center justify-center mx-auto">
          <Check className="w-8 h-8" />
        </div>
        <h3 className="font-heading text-xl md:text-2xl font-bold text-slate-900 tracking-tight">Registration complete!</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
          Your {formData.caregiver_type_name || 'caregiver'} profile has been registered successfully.
          {formData.mobile && (
            <> Sign in with your mobile number <span className="font-bold text-slate-700">+91 {formData.mobile}</span> using the OTP to manage your profile.</>
          )}
        </p>
        {welcomeSentRef.current && formData.profile?.email && (
          <p className="text-2xs text-slate-400">A welcome email has been sent to {formData.profile.email}.</p>
        )}
        <div className="pt-2">
          <Button variant="primary" className="h-10 px-6 text-xs mx-auto" onClick={() => onClose?.()}>Sign In Now</Button>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className={cn("animate-in fade-in duration-300", bare ? "bg-transparent" : "bg-white border border-slate-200/70 rounded-2xl shadow-xs", !bare && (isTimeline ? "overflow-visible" : "overflow-hidden"))}>
      {!bare && (
      <div className={cn("sticky bg-white border-b border-slate-100", isTimeline ? "top-16 z-30 rounded-t-2xl" : "top-0 z-40")}>
        <div className="px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight italic">
                {editingId
                  ? (formData.caregiver_type_name ? `Edit ${formData.caregiver_type_name}` : 'Edit Provider')
                  : isTimeline
                    ? (formData.caregiver_type_name ? `${formData.caregiver_type_name} Registration` : 'Caregiver Registration')
                    : (formData.caregiver_type_name ? `Onboarding ${formData.caregiver_type_name}` : 'Onboard Caregiver')
                }
              </h3>
              <p className="text-2xs font-semibold text-slate-400">
                {isTimeline
                  ? `Step ${activeStep + 1} of ${steps.length} · ${displaySteps[activeStep]}`
                  : 'Provider registry onboarding'}
              </p>
            </div>
          </div>
          {onClose && (
            <button type="button" aria-label="Close onboarding" onClick={handleCloseRequest} className="p-2 hover:bg-slate-100 rounded-xl transition-all">
              <X className="w-4 h-4 text-slate-500" />
            </button>
          )}
        </div>

        {activeStep > 0 && !isTimeline && (
          <div className="px-5 py-3 flex items-center gap-2.5 overflow-x-auto whitespace-nowrap scrollbar-hide border-t border-slate-100 bg-slate-50/50">
            {steps.slice(1).map((label, idx) => {
              const actualIdx = idx + 1;
              return (
                <div key={idx} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all",
                      activeStep === actualIdx
                        ? "bg-primary text-white shadow-xs"
                        : completedSteps[actualIdx]
                          ? "bg-success/10 text-success border border-success/20"
                          : editingId
                            ? "bg-white text-slate-600 border border-slate-200"
                            : "bg-white text-slate-500 border border-slate-200"
                    )}
                    onClick={() => (editingId || completedSteps[actualIdx] || actualIdx < activeStep) && saveProgress(actualIdx)}
                  >
                    <span className={cn(
                      "w-5 h-5 rounded-md flex items-center justify-center text-2xs font-bold leading-none",
                      activeStep === actualIdx ? "bg-white/20 text-white" : completedSteps[actualIdx] ? "bg-success text-white" : "bg-slate-200 text-slate-500"
                    )}>
                      {completedSteps[actualIdx] && activeStep !== actualIdx ? <ShieldCheck className="w-3 h-3" /> : idx + 1}
                    </span>
                    {label && <span className="text-2xs font-bold">{label}</span>}
                  </button>
                  {idx < steps.length - 2 && <ChevronRight className="w-3.5 h-3.5 text-slate-300" />}
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      <div className={cn("p-5 md:p-6", bare && "p-0 md:p-0")}>
        {/* Approach A: Focused App-First Progress Header (Mobile/Tablet slim bar + Desktop step pills) */}
        {isTimeline && (
          <div className="mb-4 space-y-3">
            {/* Mobile & Tablet Progress Bar */}
            <div className="lg:hidden bg-white border border-slate-200/70 rounded-2xl px-4 py-3 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-slate-800 truncate">
                  Step {activeStep + 1} of {steps.length} · {displaySteps[activeStep]}
                </span>
                <span className="text-xs font-extrabold text-primary shrink-0">
                  {Math.round(((activeStep + 1) / steps.length) * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${Math.round(((activeStep + 1) / steps.length) * 100)}%` }}
                />
              </div>
            </div>

            {/* Desktop Horizontal Step Pills */}
            <div className="hidden lg:flex items-center justify-center flex-wrap gap-1.5 bg-white border border-slate-200/70 rounded-2xl px-4 py-2.5 shadow-xs">
              {displaySteps.map((label, idx) => {
                const isDone = completedSteps[idx] && activeStep !== idx;
                const isActive = activeStep === idx;
                const clickable = !!editingId || !!localId || completedSteps[idx] || idx < activeStep;
                return (
                  <Fragment key={idx}>
                    <button
                      type="button"
                      disabled={!clickable && !isActive}
                      onClick={() => clickable && saveProgress(idx)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all",
                        isActive
                          ? "bg-primary text-white shadow-xs"
                          : isDone
                            ? "bg-success/15 text-success hover:bg-success/20"
                            : clickable
                              ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              : "bg-slate-50 text-slate-400 cursor-default"
                      )}
                    >
                      <span>{isDone ? '✓' : `${idx + 1}.`}</span>
                      <span>{label}</span>
                    </button>
                    {idx < displaySteps.length - 1 && (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                  </Fragment>
                );
              })}
            </div>
          </div>
        )}

        <div className={cn(
          isTimeline && "w-full caregiver-wizard-app",
          bare && currentStepLabel !== 'Select Type' && "bg-white border border-slate-200/70 rounded-3xl shadow-sm p-4 sm:p-6 md:p-7"
        )}>
        {isTimeline && activeStep > 0 && (
          <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
            <div className="min-w-0">
              {formData.caregiver_type_name && (
                <span className="inline-block text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full mb-1">
                  {formData.caregiver_type_name}
                </span>
              )}
              <h2 className="font-heading text-lg font-bold text-slate-900 tracking-tight truncate">
                {displaySteps[activeStep]}
              </h2>
            </div>
            <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full shrink-0">
              Step {activeStep + 1} / {steps.length}
            </span>
          </div>
        )}
        {currentStepLabel === 'Select Type' && (
          <div className="space-y-4">
            {isTimeline && (
              <div className="px-1">
                <h2 className="font-heading text-lg sm:text-xl font-bold text-slate-900">
                  Choose your caregiver or facility type
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Tap an option below to begin your registration.
                </p>
              </div>
            )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 animate-in fade-in duration-300">
            {types.map(type => {
              const TypeIconImg = type.icon_image;
              const IconComp = resolveTypeIcon(type);

              const description = type.desc || (
                type.name.toLowerCase().includes('nurse') ? "Specialized medical care and monitoring for clinical recovery." :
                  type.name.toLowerCase().includes('physio') ? "Physical rehabilitation and movement therapy for mobility." :
                    type.name.toLowerCase().includes('hospital') ? "Specialized healthcare institutional services." :
                      type.name.toLowerCase().includes('ambulance') ? "Emergency medical transport and on-road response." :
                        "Comprehensive professional assistance and support services."
              );

              return (
                <button
                  type="button"
                  key={type.id}
                  onClick={() => {
                    setFormData({ ...formData, caregiver_type_id: type.id, caregiver_type_name: type.name });
                    setActiveStep(1);
                  }}
                  className={cn(
                    "group relative p-4 bg-white border rounded-2xl text-left transition-all",
                    formData.caregiver_type_id === type.id
                      ? "border-primary bg-primary/5 text-primary shadow-sm"
                      : "border-slate-200 text-slate-700 hover:border-primary/40 hover:shadow-sm"
                  )}
                >
                  {formData.caregiver_type_id === type.id && (
                    <span className="absolute top-3 right-3 flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary text-white text-2xs font-bold">
                      <Check className="w-3 h-3" /> Selected
                    </span>
                  )}
                  {TypeIconImg ? (
                    <img src={TypeIconImg} alt="" className="w-6 h-6 mb-2.5 object-contain" />
                  ) : (
                    <IconComp className={cn(
                      "w-6 h-6 mb-2.5 transition-all",
                      formData.caregiver_type_id === type.id ? "text-primary" : "text-slate-400 group-hover:text-primary"
                    )} />
                  )}
                  <div className="text-sm font-black tracking-tight mb-1">{type.name}</div>
                  <p className="text-2xs text-slate-500 leading-relaxed">
                    {description}
                  </p>
                </button>
              );
            })}
          </div>
          </div>
        )}

        {(currentStepLabel === 'POC Profile' || currentStepLabel === 'Basic Profile') && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            {/* Section Header + Borderless Account Visibility Switch */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <span className="w-2 h-2 bg-primary rounded-full" />
                {isDiagCenter ? 'Point of Contact (POC) Profile' : 'Basic Profile'}
              </h3>
              <VerifySwitch
                checked={formData.is_active === 1 || formData.is_active === true}
                onChange={() => setFormData({ ...formData, is_active: (formData.is_active === 1 || formData.is_active === true) ? 0 : 1 })}
                label={(formData.is_active === 1 || formData.is_active === true) ? 'Active' : 'On-Hold'}
                color="primary"
              />
            </div>

            {/* Band 1: Photo + Core Identity */}
            <div className="flex flex-col md:flex-row items-start gap-5">
              <div className="flex items-center gap-3.5 md:flex-col md:items-center md:w-28 shrink-0">
                <div className="relative">
                  <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                    {formData.profile.profile_photo ? (
                      <img src={formData.profile.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle className="w-8 h-8 text-slate-300" />
                    )}
                  </div>
                  <Tooltip content={formData.profile.profile_photo ? 'Change photo' : 'Upload photo'}>
                    <label className="absolute -bottom-1.5 -right-1.5 w-6 h-6 bg-primary text-white rounded-lg flex items-center justify-center shadow-sm cursor-pointer hover:scale-105 transition-transform">
                      <Pencil className="w-3 h-3" />
                      <input
                        type="file"
                        ref={fileInputRef}
                        className="hidden"
                        accept="image/*"
                        onChange={handleImageSelect}
                      />
                    </label>
                  </Tooltip>
                  <Tooltip content="Take photo">
                    <button
                      type="button"
                      onClick={() => void handleCameraCapture('profile')}
                      className="absolute -bottom-1.5 -left-1.5 w-6 h-6 bg-slate-800 text-white rounded-lg flex items-center justify-center shadow-sm hover:scale-105 transition-transform"
                    >
                      <Camera className="w-3 h-3" />
                    </button>
                  </Tooltip>
                </div>
                <div className="md:text-center">
                  <p className="text-2xs font-bold text-slate-700">{isDiagCenter ? 'POC Photo' : 'Photo'}</p>
                  {formData.profile.profile_photo ? (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, profile: { ...formData.profile, profile_photo: '' } })}
                      className="text-2xs font-semibold text-emergency hover:underline"
                    >
                      Remove
                    </button>
                  ) : (
                    <p className="text-2xs text-slate-400">Optional</p>
                  )}
                </div>
              </div>

              <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-2xs font-bold text-slate-500">Salutation</label>
                  <select
                    value={formData.profile.salutation_id || ''}
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, salutation_id: e.target.value } })}
                    className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-2.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                  >
                    <option value="">Select</option>
                    {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="text-2xs font-bold text-slate-500">First Name <span className="text-emergency">*</span></label>
                  <input
                    type="text"
                    value={formData.profile.first_name || ''}
                    placeholder="Legal first name"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, first_name: e.target.value } }); clearCaregiverFieldError('first_name'); }}
                    onBlur={e => blurValidateCaregiverField('first_name', e.target.value)}
                    aria-invalid={!!fieldErrors.first_name}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.first_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.first_name && <p className="text-2xs font-semibold text-emergency">{fieldErrors.first_name}</p>}
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="text-2xs font-bold text-slate-500">Last Name</label>
                  <input
                    type="text"
                    value={formData.profile.last_name || ''}
                    placeholder="Legal surname"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, last_name: e.target.value } })}
                    className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-2xs font-bold text-slate-500">Gender</label>
                  <select
                    value={formData.profile.gender || ''}
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, gender: e.target.value } })}
                    className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                  >
                    <option value="">Select Gender...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-2xs font-bold text-slate-500">Date of Birth</label>
                  <DatePicker
                    value={formData.profile.date_of_birth || ''}
                    maxDate={maxCaregiverDob}
                    onChange={val => setFormData({ ...formData, profile: { ...formData.profile, date_of_birth: val } })}
                    placeholder="Select birth date (18+)"
                    clearable
                  />
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-2xs font-bold text-slate-500">Blood Group</label>
                  <div className="relative">
                    <Droplets className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-primary/60" />
                    <select
                      value={formData.profile.blood_group_id || ''}
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, blood_group_id: e.target.value } })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                    >
                      <option value="">Select...</option>
                      {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Band 2: Contact Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-3 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">Contact Mobile <span className="text-emergency">*</span></label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                    <span className="text-xs font-bold text-slate-500">+91</span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.mobile || ''}
                    placeholder="10 digit mobile"
                    onChange={e => { const v = e.target.value.replace(/\D/g, '').substring(0, 10); setFormData({ ...formData, mobile: v }); clearCaregiverFieldError('mobile'); }}
                    onBlur={e => blurValidateCaregiverField('mobile', e.target.value)}
                    aria-invalid={!!fieldErrors.mobile}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-13 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.mobile ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.mobile && <p className="text-2xs font-semibold text-emergency">{fieldErrors.mobile}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">WhatsApp No</label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                    <span className="text-xs font-bold text-success">+91</span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.profile.whatsapp || ''}
                    placeholder="WhatsApp for business"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, whatsapp: e.target.value.replace(/\D/g, '').substring(0, 10) } })}
                    onBlur={e => blurValidateCaregiverField('whatsapp', e.target.value)}
                    aria-invalid={!!fieldErrors.whatsapp}
                    className={cn("w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-13 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.whatsapp ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.whatsapp && <p className="text-2xs font-semibold text-emergency">{fieldErrors.whatsapp}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="email"
                    pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                    value={formData.profile.email || ''}
                    placeholder="Caregiver identity"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, email: e.target.value } }); clearCaregiverFieldError('email'); }}
                    onBlur={e => blurValidateCaregiverField('email', e.target.value)}
                    aria-invalid={!!fieldErrors.email}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.email ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.email && <p className="text-2xs font-semibold text-emergency">{fieldErrors.email}</p>}
              </div>
            </div>

            {/* Band 3: Location */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-3 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">Area Pincode</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    maxLength={6} minLength={6} pattern="\d{6}"
                    value={formData.profile.pincode || ''}
                    placeholder="6-digit PIN"
                    onChange={e => {
                      const val = e.target.value.replace(/\D/g, '').substring(0, 6);
                      setFormData((prev: any) => ({ ...prev, profile: { ...prev.profile, pincode: val } }));
                      if (val.length === 6) handlePincodeLookup(val);
                    }}
                    onBlur={e => blurValidateCaregiverField('pincode', e.target.value)}
                    aria-invalid={!!fieldErrors.pincode}
                    className={cn("w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 tracking-wider", fieldErrors.pincode ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.pincode && <p className="text-2xs font-semibold text-emergency">{fieldErrors.pincode}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">City</label>
                <input
                  type="text"
                  value={formData.profile.city || ''}
                  readOnly
                  placeholder="Autofilled"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, city: e.target.value } })}
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">District</label>
                <input
                  type="text"
                  value={formData.profile.district || ''}
                  readOnly
                  placeholder="Autofilled"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, district: e.target.value } })}
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">State / Province</label>
                <input
                  type="text"
                  value={formData.profile.state || ''}
                  readOnly
                  placeholder="Autofilled"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, state: e.target.value } })}
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="col-span-2 sm:col-span-4 space-y-1">
                <label className="text-2xs font-bold text-slate-500">Residential House/Street Address</label>
                <textarea
                  value={formData.profile.address || ''}
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, address: e.target.value } })}
                  placeholder="Flat No, Wing, Building Name, Landmark, Street"
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 resize-none"
                />
              </div>
            </div>

            {/* Band 4: Professional Details & Documents (Individual only) */}
            {isIndividual && (
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-500">Profession</label>
                    <input
                      type="text"
                      value={formData.profile.profession || ''}
                      placeholder="e.g. Doctor, Pharmacist, Nurse"
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, profession: e.target.value } })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-500">Registration Number</label>
                    <input
                      type="text"
                      value={formData.profile.registration_number || ''}
                      placeholder="Medical Registration No"
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registration_number: e.target.value } })}
                      onBlur={e => blurValidateCaregiverField('registration_number', e.target.value)}
                      aria-invalid={!!fieldErrors.registration_number}
                      className={cn("w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.registration_number ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                    />
                    {fieldErrors.registration_number && <p className="text-2xs font-semibold text-emergency">{fieldErrors.registration_number}</p>}
                  </div>
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-500">Professional Experience</label>
                    <div className="relative">
                      <Activity className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      <select
                        value={formData.profile.experience_years || ''}
                        onChange={e => setFormData({ ...formData, profile: { ...formData.profile, experience_years: e.target.value } })}
                        className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                      >
                        <option value="">Select Level...</option>
                        {EXPERIENCE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-500">Medical License</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 truncate">
                          {formData.profile.document_medical_license ? 'License attached' : 'No document attached'}
                        </span>
                        {formData.profile.document_medical_license && (
                          <Tooltip content="View document">
                            <button
                              type="button"
                              aria-label="View medical license"
                              onClick={() => openDocumentUrl(formData.profile.document_medical_license)}
                              className="text-primary hover:text-primary/70 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                      <Tooltip content="Upload medical license">
                        <label className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-500 hover:text-primary hover:border-primary/30 cursor-pointer transition-all shrink-0">
                          <Upload className="w-4 h-4" />
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*,application/pdf"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = () => {
                                  setFormData({
                                    ...formData,
                                    profile: { ...formData.profile, document_medical_license: reader.result as string }
                                  });
                                };
                                reader.readAsDataURL(file);
                              }
                            }}
                          />
                        </label>
                      </Tooltip>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-500">Identity Evidence</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 truncate">
                          {formData.profile.document_identity_evidence ? 'Identity attached' : 'No document attached'}
                        </span>
                        {formData.profile.document_identity_evidence && (
                          <Tooltip content="View document">
                            <button
                              type="button"
                              aria-label="View identity evidence"
                              onClick={() => openDocumentUrl(formData.profile.document_identity_evidence)}
                              className="text-primary hover:text-primary/70 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                      <Tooltip content="Upload identity evidence">
                        <label className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-500 hover:text-primary hover:border-primary/30 cursor-pointer transition-all shrink-0">
                          <Upload className="w-4 h-4" />
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*,application/pdf"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = () => {
                                  setFormData({
                                    ...formData,
                                    profile: { ...formData.profile, document_identity_evidence: reader.result as string }
                                  });
                                };
                                reader.readAsDataURL(file);
                              }
                            }}
                          />
                        </label>
                      </Tooltip>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        {currentStepLabel === 'Business Profile' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-100 space-y-4">
              <div className="flex items-center gap-4">
                <div className="relative group">
                  <div className="w-44 h-24 rounded-xl bg-white border-2 border-dashed border-slate-200 overflow-hidden flex items-center justify-center shadow-inner group-hover:border-primary/30 transition-all">
                    {formData.profile.banner_photo ? (
                      <img src={formData.profile.banner_photo} alt="Banner" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center space-y-2 opacity-50">
                        <ImageIcon className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="text-3xs font-bold uppercase tracking-widest text-slate-400">Banner Photo (Min 1200x500)</p>
                      </div>
                    )}
                  </div>
                  <label className="absolute -bottom-3 -right-3 w-12 h-12 bg-white text-slate-900 rounded-2xl flex items-center justify-center shadow-xl border border-slate-100 cursor-pointer hover:bg-primary hover:text-white transition-all scale-90 group-hover:scale-100">
                    <Pencil className="w-5 h-5" />
                    <input
                      type="file"
                      ref={bannerInputRef}
                      className="hidden"
                      accept="image/*"
                      onChange={(e) => handleImageSelect(e, 'banner')}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label="Take photo for banner"
                    onClick={() => void handleCameraCapture('banner')}
                    className="absolute -bottom-3 -left-3 w-12 h-12 bg-white text-slate-900 rounded-2xl flex items-center justify-center shadow-xl border border-slate-100 hover:bg-slate-800 hover:text-white transition-all scale-90 group-hover:scale-100"
                  >
                    <Camera className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-1 flex-1">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 italic">Business Showcase Banner</h4>
                  <p className="text-2xs text-slate-400 font-bold leading-relaxed max-w-md">This banner will be the primary visual identity for your business on mobile devices. Upload a high-quality landscape image for optimal presentation.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-6 border-t border-slate-100">
                <div className="space-y-1.5">
                  <label className="text-2xs font-bold text-slate-500">Business Name <span className="text-emergency">*</span></label>
                  <input
                    type="text"
                    value={formData.profile.business_name || ''}
                    placeholder="Enter legal business name"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, business_name: e.target.value } }); clearCaregiverFieldError('business_name'); }}
                    onBlur={e => blurValidateCaregiverField('business_name', e.target.value)}
                    aria-invalid={!!fieldErrors.business_name}
                    className={cn("w-full h-10 bg-white border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.business_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.business_name && <p className="text-2xs font-semibold text-emergency">{fieldErrors.business_name}</p>}
                </div>
                <div className="space-y-1.5">
                  <label className="text-2xs font-bold text-slate-500">GST Number</label>
                  <input
                    type="text"
                    maxLength={15}
                    pattern="^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$"
                    value={formData.profile.gst_number || ''}
                    placeholder="Enter 15-digit GSTIN"
                    title="Please enter a valid 15-digit GSTIN"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, gst_number: e.target.value.toUpperCase() } }); clearCaregiverFieldError('gst_number'); }}
                    onBlur={e => blurValidateCaregiverField('gst_number', e.target.value)}
                    aria-invalid={!!fieldErrors.gst_number}
                    className={cn("w-full h-10 bg-white border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 uppercase placeholder:normal-case", fieldErrors.gst_number ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.gst_number && <p className="text-2xs font-semibold text-emergency">{fieldErrors.gst_number}</p>}
                </div>
                <div className="space-y-2">
                  <label className="text-2xs font-bold text-slate-500">Registration Number</label>
                  <input
                    type="text"
                    value={formData.profile.registration_number || ''}
                    placeholder="Govt. registration ID"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registration_number: e.target.value } })}
                    onBlur={e => blurValidateCaregiverField('registration_number', e.target.value)}
                    aria-invalid={!!fieldErrors.registration_number}
                    className={cn("w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 shadow-sm", fieldErrors.registration_number ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.registration_number && <p className="text-2xs font-semibold text-emergency">{fieldErrors.registration_number}</p>}
                </div>
                <div className="space-y-2">
                  <label className="text-2xs font-bold text-slate-500">Registering Authority</label>
                  <input
                    type="text"
                    value={formData.profile.registering_authority || ''}
                    placeholder="Issuing authority name"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registering_authority: e.target.value } })}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              </div>

              <div className="pt-10 border-t border-slate-100">
                <h5 className="text-2xs font-bold uppercase tracking-[0.5em] text-slate-400 mb-8 italic">Accreditation & Certifications</h5>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="text-2xs font-bold text-slate-500">National Accreditation</label>
                    <textarea
                      value={formData.profile.national_accreditation || ''}
                      placeholder="NABL, NABH etc."
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, national_accreditation: e.target.value } })}
                      rows={3}
                      className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-2xs font-bold text-slate-500">Global Accreditation</label>
                    <textarea
                      value={formData.profile.global_accreditation || ''}
                      placeholder="CAP, JCI etc."
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, global_accreditation: e.target.value } })}
                      rows={3}
                      className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-2xs font-bold text-slate-500">ISO Standards</label>
                    <textarea
                      value={formData.profile.iso_standards || ''}
                      placeholder="ISO 9001, ISO 15189"
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, iso_standards: e.target.value } })}
                      rows={3}
                      className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}


        {currentStepLabel === 'Specialities' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            {/* Type Selection Header */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <Stethoscope className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Clinical Specialisations</h4>
                <p className="text-2xs text-slate-400 font-bold uppercase tracking-widest mt-1">Select speciality categories to define expertise</p>
              </div>
              <div className="w-full md:w-72">
                <select
                  className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold uppercase tracking-widest text-slate-600 focus:outline-none shadow-sm cursor-pointer"
                  onChange={(e) => {
                    const id = parseInt(e.target.value);
                    if (id && !activeTypeIds.includes(id)) {
                      setActiveTypeIds([...activeTypeIds, id]);
                    }
                  }}
                  value={""}
                >
                  <option value="">+ Add Speciality Group</option>
                  {specialityTypes.filter(t => !activeTypeIds.includes(t.id)).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Selected Type Sections */}
            <div className="space-y-4">
              {activeTypeIds.length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
                  <Activity className="w-12 h-12" />
                  <p className="text-3xs font-bold uppercase tracking-[0.3em]">Select a speciality group above to begin</p>
                </div>
              )}
              {activeTypeIds.map(typeId => {
                const type = specialityTypes.find(t => t.id === typeId);
                const specs = allSpecialities.filter(s => s.speciality_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
                    <div className="flex items-center justify-between">
                      <h5 className="text-2xs font-bold uppercase tracking-[0.4em] text-slate-900 italic flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-primary" />
                        {type?.name}
                      </h5>
                      <button
                        onClick={() => {
                          setActiveTypeIds(activeTypeIds.filter(id => id !== typeId));
                          const specsInType = specs.map(s => s.id);
                          setFormData({
                            ...formData,
                            specialities: formData.specialities.filter((id: number) => !specsInType.includes(id))
                          });
                        }}
                        className="p-2 hover:bg-emergency/10 rounded-xl text-slate-300 hover:text-emergency transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {specs.map(spec => {
                        const isSelected = formData.specialities.includes(spec.id);
                        return (
                          <button
                            key={spec.id}
                            onClick={() => {
                              const current = formData.specialities;
                              if (isSelected) {
                                setFormData({ ...formData, specialities: current.filter((id: number) => id !== spec.id) });
                              } else {
                                setFormData({ ...formData, specialities: [...current, spec.id] });
                              }
                            }}
                            className={cn(
                              "px-5 py-3 rounded-2xl text-2xs font-bold uppercase tracking-widest transition-all duration-300 group relative",
                              isSelected
                                ? "bg-primary text-white shadow-xl translate-y-[-2px]"
                                : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {spec.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentStepLabel === 'Diagnostic Services' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <Activity className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Diagnostic Specialisations</h4>
                <p className="text-2xs text-slate-400 font-bold uppercase tracking-widest mt-1">Select speciality categories to define your diagnostic expertise</p>
              </div>
              <div className="w-full md:w-72">
                <select
                  className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold uppercase tracking-widest text-slate-600 focus:outline-none shadow-sm cursor-pointer hover:border-primary/30 transition-all"
                  onChange={(e) => {
                    const id = parseInt(e.target.value);
                    if (id && !activeDiagnosticTypeIds.includes(id)) {
                      setActiveDiagnosticTypeIds([...activeDiagnosticTypeIds, id]);
                    }
                  }}
                  value=""
                >
                  <option value="">+ Add Speciality Group</option>
                  {diagnosticTypes.filter(t => !activeDiagnosticTypeIds.includes(t.id)).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-4">
              {activeDiagnosticTypeIds.length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
                  <Database className="w-12 h-12" />
                  <p className="text-3xs font-bold uppercase tracking-[0.3em]">Select a speciality group above to begin</p>
                </div>
              )}
              {activeDiagnosticTypeIds.map(typeId => {
                const type = diagnosticTypes.find(t => t.id === typeId);
                const services = allDiagnosticServices.filter(s => s.diagnostic_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
                    <div className="flex items-center justify-between">
                      <h5 className="text-2xs font-bold uppercase tracking-[0.4em] text-slate-900 italic flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-primary" />
                        {type?.name}
                      </h5>
                      <button
                        onClick={() => {
                          setActiveDiagnosticTypeIds(activeDiagnosticTypeIds.filter(id => id !== typeId));
                          const servicesInType = services.map(s => s.id);
                          setFormData({
                            ...formData,
                            diagnostic_services: formData.diagnostic_services.filter((id: number) => !servicesInType.includes(id))
                          });
                        }}
                        className="p-2 hover:bg-emergency/10 rounded-xl text-slate-300 hover:text-emergency transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {services.map(service => {
                        const isSelected = formData.diagnostic_services.includes(service.id);
                        return (
                          <button
                            key={service.id}
                            id={`diag-svc-${service.id}`}
                            onClick={() => {
                              const current = formData.diagnostic_services;
                              if (isSelected) {
                                setFormData({ ...formData, diagnostic_services: current.filter((id: number) => id !== service.id) });
                              } else {
                                setFormData({ ...formData, diagnostic_services: [...current, service.id] });
                              }
                            }}
                            className={cn(
                              "px-5 py-3 rounded-2xl text-2xs font-bold uppercase tracking-widest transition-all duration-300 group relative",
                              isSelected
                                ? "bg-primary text-white shadow-xl translate-y-[-2px]"
                                : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {service.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentStepLabel === 'Qualifications' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-6 mb-4">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <GraduationCap className="w-8 h-8" />
              </div>
              <div className="flex-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Academic Records</h4>
                <p className="text-2xs text-slate-400 font-bold uppercase tracking-widest mt-1">Professional certifications and medical registrations</p>
              </div>
            </div>
            {formData.qualifications.map((q: any, idx: number) => (
              <div key={idx} className="p-6 bg-slate-50/50 rounded-3xl border border-slate-100 relative group grid grid-cols-1 md:grid-cols-3 gap-4">
                <button type="button" aria-label={`Remove qualification ${idx + 1}`} onClick={() => removeQualification(idx)} className="absolute -top-2 -right-2 w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center text-slate-400 hover:text-emergency transition-all shadow-md">
                  <X className="w-4 h-4" />
                </button>
                <div className="space-y-1">
                  <label className="text-3xs font-bold text-slate-400 uppercase tracking-widest">Qualification</label>
                  <select
                    value={q.qualification_id || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].qualification_id = e.target.value;
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  >
                    <option value="">Select</option>
                    {qualificationsMetadata.map(qm => <option key={qm.id} value={qm.id}>{qm.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1 relative">
                  <label className="text-3xs font-bold text-slate-400 uppercase tracking-widest">Passing Year</label>
                  <input
                    type="text"
                    list="yearList"
                    pattern="\d{4}"
                    placeholder="YYYY"
                    value={q.year_of_passing || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].year_of_passing = e.target.value.replace(/\D/g, '').substring(0, 4);
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                  <datalist id="yearList">
                    {Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i).map(year => (
                      <option key={year} value={year} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <label className="text-3xs font-bold text-slate-400 uppercase tracking-widest">Reg Number</label>
                  <input
                    type="text"
                    value={q.registration_number || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].registration_number = e.target.value;
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1 md:col-span-3">
                  <label className="text-3xs font-bold text-slate-400 uppercase tracking-widest">Institute</label>
                  <input
                    type="text"
                    value={q.institute_name || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].institute_name = e.target.value;
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                </div>
              </div>
            ))}
            <button onClick={addQualification} className="w-full h-10 border-2 border-dashed border-slate-200 rounded-2xl flex items-center justify-center gap-2 text-3xs font-bold uppercase tracking-widest text-slate-400 hover:text-primary transition-all">
              <UserPlus className="w-4 h-4" />
              Add Professional Certification
            </button>
          </div>
        )}

        {currentStepLabel === 'Facilities' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <LayoutGrid className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Hospital Facilities</h4>
                <p className="text-2xs text-slate-400 font-bold uppercase tracking-widest mt-1">Select facility categories to define hospital infrastructure</p>
              </div>
              <div className="w-full md:w-72">
                <select
                  className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold uppercase tracking-widest text-slate-600 focus:outline-none shadow-sm cursor-pointer hover:border-primary/30 transition-all"
                  onChange={(e) => {
                    const id = parseInt(e.target.value);
                    if (id && !activeFacilityTypeIds.includes(id)) {
                      setActiveFacilityTypeIds([...activeFacilityTypeIds, id]);
                    }
                  }}
                  value=""
                >
                  <option value="">+ Add Facility Group</option>
                  {facilityTypes.filter(t => !activeFacilityTypeIds.includes(t.id)).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-4">
              {activeFacilityTypeIds.length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
                  <Building2 className="w-12 h-12" />
                  <p className="text-3xs font-bold uppercase tracking-[0.3em]">Select a facility group above to begin</p>
                </div>
              )}
              {activeFacilityTypeIds.map(typeId => {
                const type = facilityTypes.find(t => t.id === typeId);
                const facilities = facilitiesMetadata.filter(f => f.facility_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
                    <div className="flex items-center justify-between">
                      <h5 className="text-2xs font-bold uppercase tracking-[0.4em] text-slate-900 italic flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-primary" />
                        {type?.name}
                      </h5>
                      <button
                        onClick={() => {
                          setActiveFacilityTypeIds(activeFacilityTypeIds.filter(id => id !== typeId));
                          const facilitiesInType = facilities.map(f => f.id);
                          setFormData({
                            ...formData,
                            facilities: formData.facilities.filter((id: number) => !facilitiesInType.includes(id))
                          });
                        }}
                        className="p-2 hover:bg-emergency/10 rounded-xl text-slate-300 hover:text-emergency transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {facilities.map(facility => {
                        const isSelected = formData.facilities.includes(facility.id);
                        return (
                          <button
                            key={facility.id}
                            onClick={() => {
                              const current = formData.facilities;
                              if (isSelected) {
                                setFormData({ ...formData, facilities: current.filter((id: number) => id !== facility.id) });
                              } else {
                                setFormData({ ...formData, facilities: [...current, facility.id] });
                              }
                            }}
                            className={cn(
                              "px-5 py-3 rounded-2xl text-2xs font-bold uppercase tracking-widest transition-all duration-300 group relative",
                              isSelected
                                ? "bg-primary text-white shadow-xl translate-y-[-2px]"
                                : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {facility.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentStepLabel === 'Doctors' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <UserCheck className="w-8 h-8" />
              </div>
              <div className="flex-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Associated Doctors</h4>
                <p className="text-2xs text-slate-400 font-bold uppercase tracking-widest mt-1">Search a doctor by name or specialization to associate. Remove a doctor to de-associate.</p>
              </div>
            </div>

            {/* Search to associate */}
            <div>
              <label className="block text-3xs font-bold uppercase tracking-widest text-slate-400 mb-2 ml-1">Search doctors to associate</label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  placeholder="Search by doctor name or specialization..."
                  value={doctorSearch}
                  onChange={e => setDoctorSearch(e.target.value)}
                  className="w-full bg-white border border-slate-200 focus:outline-primary/50 shadow-sm rounded-xl pl-11 pr-4 py-3.5 text-xs font-bold"
                />
              </div>
              {doctorSearch.trim() !== '' && (
                <div className="mt-3 space-y-2 max-h-[260px] overflow-y-auto pr-1 custom-scrollbar">
                  {searchResultsDoctors.length === 0 && (
                    <div className="p-6 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                      <p className="text-2xs font-bold text-slate-400 uppercase tracking-widest">No doctors match your search</p>
                    </div>
                  )}
                  {searchResultsDoctors.map(doc => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        const current = formData.associated_doctors || [];
                        if (!current.includes(doc.id)) {
                          setFormData({ ...formData, associated_doctors: [...current, doc.id] });
                        }
                        setDoctorSearch('');
                      }}
                      className="w-full p-4 rounded-2xl border-2 border-slate-100 bg-white hover:border-primary/40 transition-all flex items-center gap-4 text-left group"
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-slate-100 flex-shrink-0">
                        {doc.profile_photo ? (
                          <img src={doc.profile_photo} alt={doctorDisplayName(doc)} className="w-full h-full object-cover" />
                        ) : (
                          <UserCircle className="w-full h-full p-2 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold uppercase tracking-widest truncate text-slate-800">{doctorDisplayName(doc)}</p>
                        <p className="text-2xs font-bold text-slate-400 uppercase tracking-widest mt-0.5 truncate">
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

            {/* Associated doctors list */}
            <div>
              <label className="block text-3xs font-bold uppercase tracking-widest text-slate-400 mb-2 ml-1">
                Associated Doctors {associatedDoctorsList.length > 0 && `(${associatedDoctorsList.length})`}
              </label>
              {associatedDoctorsList.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                  <p className="text-2xs font-bold text-slate-400 uppercase tracking-widest">No doctors associated yet. Search above to associate a doctor.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {associatedDoctorsList.map(doc => (
                    <div
                      key={doc.id}
                      className="p-5 rounded-3xl border-2 border-primary bg-primary text-white shadow-xl transition-all flex items-center gap-4"
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-white/20 flex-shrink-0">
                        {doc.profile_photo ? (
                          <img src={doc.profile_photo} alt={doctorDisplayName(doc)} className="w-full h-full object-cover" />
                        ) : (
                          <UserCircle className="w-full h-full p-2 text-white/70" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold uppercase tracking-widest truncate">{doctorDisplayName(doc)}</p>
                        <p className="text-2xs font-bold text-white/70 uppercase tracking-widest mt-0.5 truncate">
                          {doctorSubtitle(doc)}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="De-associate doctor"
                        title="De-associate doctor"
                        onClick={() => {
                          const current = formData.associated_doctors || [];
                          setFormData({ ...formData, associated_doctors: current.filter((id: number) => id !== doc.id) });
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
          </div>
        )}

        {currentStepLabel === 'Vehicles' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Fleet Management</h4>
                <p className="text-2xs text-slate-400 font-bold uppercase tracking-widest mt-1">Register vehicles and their specific registration details</p>
              </div>
              <Button
                onClick={() => setFormData({
                  ...formData,
                  vehicles: [...(formData.vehicles || []), { vehicle_number: '', type: '', model: '' }]
                })}
                variant="primary" className="px-6 h-12 text-2xs uppercase tracking-widest hover:brightness-110 flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Add Vehicle
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-6">
              {(formData.vehicles || []).map((v: any, vIdx: number) => (
                <div key={vIdx} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative group">
                  <button
                    onClick={() => {
                      const newVehs = [...formData.vehicles];
                      newVehs.splice(vIdx, 1);
                      setFormData({ ...formData, vehicles: newVehs });
                    }}
                    className="absolute -top-3 -right-3 w-10 h-10 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-300 hover:text-emergency transition-all shadow-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-400 uppercase tracking-widest">Vehicle Reg No</label>
                      <input
                        type="text"
                        value={v.vehicle_number}
                        placeholder="WB 01 AB 1234"
                        onChange={e => {
                          const newVehs = [...formData.vehicles];
                          newVehs[vIdx].vehicle_number = e.target.value.toUpperCase();
                          setFormData({ ...formData, vehicles: newVehs });
                        }}
                        className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold font-mono"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-400 uppercase tracking-widest">Vehicle Type</label>
                      <select
                        value={v.type}
                        onChange={e => {
                          const newVehs = [...formData.vehicles];
                          newVehs[vIdx].type = e.target.value;
                          setFormData({ ...formData, vehicles: newVehs });
                        }}
                        className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold"
                      >
                        <option value="">Select Type</option>
                        <option value="Basic Life Support">BLS (Basic Life Support)</option>
                        <option value="Advanced Life Support">ALS (Advanced Life Support)</option>
                        <option value="Patient Transport">Patient Transport</option>
                        <option value="Hearse">Hearse / Mortuary</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-400 uppercase tracking-widest">Model / Make</label>
                      <input
                        type="text"
                        value={v.model}
                        placeholder="Force Traveler, Omni, etc."
                        onChange={e => {
                          const newVehs = [...formData.vehicles];
                          newVehs[vIdx].model = e.target.value;
                          setFormData({ ...formData, vehicles: newVehs });
                        }}
                        className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-500">Contact <span className="text-emergency">*</span></label>
                      <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-100 rounded-l-xl flex items-center justify-center px-4 w-14">
                          <span className="text-xs font-black text-slate-500">+91</span>
                        </div>
                        <input
                          type="tel"
                          maxLength={10} minLength={10} pattern="\d{10}"
                          value={v.contact_number}
                          placeholder="10 digit mobile"
                          onChange={e => {
                            const newVehs = [...formData.vehicles];
                            newVehs[vIdx].contact_number = e.target.value.replace(/\D/g, '').substring(0, 10);
                            setFormData({ ...formData, vehicles: newVehs });
                          }}
                          className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl pl-16 pr-4 text-xs font-bold font-mono"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-400 uppercase tracking-widest">City operation</label>
                      <select
                        value={v.city}
                        onChange={e => {
                          const newVehs = [...formData.vehicles];
                          newVehs[vIdx].city = e.target.value;
                          setFormData({ ...formData, vehicles: newVehs });
                        }}
                        className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold"
                      >
                        <option value="">Select City</option>
                        {citiesMetadata?.map((c: any) => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-400 uppercase tracking-widest">Image</label>
                      <div className="flex items-center gap-4">
                        {v.vehicle_image ? (
                          <img src={v.vehicle_image} alt="" className="w-12 h-12 object-cover rounded-xl border border-slate-200" />
                        ) : (
                          <div className="w-12 h-12 border border-slate-200 rounded-xl flex items-center justify-center text-slate-300">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                        <label className="flex-1 text-center py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-2xs font-bold uppercase tracking-widest rounded-xl transition-colors cursor-pointer">
                          Upload
                          <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => {
                                const newVehs = [...formData.vehicles];
                                newVehs[vIdx].vehicle_image = reader.result as string;
                                setFormData({ ...formData, vehicles: newVehs });
                              };
                              reader.readAsDataURL(file);
                            }
                          }} />
                        </label>
                        <button
                          type="button"
                          aria-label="Take photo of vehicle"
                          onClick={() => void (async () => {
                            const file = await capturePhotoAsFile();
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => {
                                const newVehs = [...formData.vehicles];
                                newVehs[vIdx].vehicle_image = reader.result as string;
                                setFormData({ ...formData, vehicles: newVehs });
                              };
                              reader.readAsDataURL(file);
                            }
                          })()}
                          className="flex-1 text-center py-3 bg-slate-800 hover:bg-slate-900 text-white text-2xs font-bold uppercase tracking-widest rounded-xl transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Camera
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {(formData.vehicles || []).length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
                  <Truck className="w-12 h-12" />
                  <p className="text-3xs font-bold uppercase tracking-[0.3em]">No vehicles registered yet</p>
                </div>
              )}
            </div>
          </div>
        )}

        {currentStepLabel === 'Availability' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            {formData.availability.map((a: any, idx: number) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm relative group">
                <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Service Location {idx + 1}</h4>
                      <p className="text-3xs text-slate-400 font-bold uppercase tracking-widest mt-1">Location &amp; Timing Settings</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mr-2">
                      <button
                        type="button"
                        onClick={() => moveAvailability(idx, 'up')}
                        disabled={idx === 0}
                        className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-primary disabled:opacity-30 border-r border-slate-100 transition-colors"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveAvailability(idx, 'down')}
                        disabled={idx === formData.availability.length - 1}
                        className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-primary disabled:opacity-30 transition-colors"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      onClick={() => setFormData({ ...formData, availability: formData.availability.filter((_: any, i: number) => i !== idx) })}
                      className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-400 hover:text-emergency hover:border-emergency/20 transition-all shadow-sm"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-4">
                  {/* Location Info */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-500">Pincode</label>
                      <input
                        type="text"
                        maxLength={6} minLength={6} pattern="\d{6}"
                        placeholder="6 Digit PIN"
                        value={a.pincode || ''}
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '').substring(0, 6);
                          setFormData((prev: any) => {
                            const newAvail = [...(prev.availability || [])];
                            if (newAvail[idx]) {
                              newAvail[idx] = { ...newAvail[idx], pincode: val };
                            }
                            return { ...prev, availability: newAvail };
                          });
                          if (val.length === 6) handlePincodeLookup(val, idx);
                        }}
                        className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 tracking-widest text-left focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-2">
                      <label className="text-2xs font-bold text-slate-500">Serviceable Address / Landmarks</label>
                      <input
                        type="text"
                        placeholder="Specific street, region or hub name"
                        value={a.address || ''}
                        onChange={e => {
                          const newAvail = [...formData.availability];
                          newAvail[idx].address = e.target.value;
                          setFormData({ ...formData, availability: newAvail });
                        }}
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Regional Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="space-y-1">
                      <span className="text-3xs font-bold text-slate-500 uppercase tracking-widest block">City</span>
                      <p className="text-sm font-bold text-slate-600">{a.city || '---'}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-3xs font-bold text-slate-500 uppercase tracking-widest block">District</span>
                      <p className="text-sm font-bold text-slate-600">{a.district || '---'}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-3xs font-bold text-slate-500 uppercase tracking-widest block">State</span>
                      <p className="text-sm font-bold text-slate-600">{a.state || '---'}</p>
                    </div>
                  </div>

                  {/* Geo-Coordinates Info */}
                  <div className="flex items-center justify-between mt-2 mb-4">
                    <h5 className="font-black text-slate-900 text-sm italic">Geo-Coordinates Info</h5>
                    <button
                      type="button"
                      onClick={() => {
                        if ('geolocation' in navigator) {
                          navigator.geolocation.getCurrentPosition(
                            (pos) => {
                              const newAvail = [...formData.availability];
                              newAvail[idx].latitude = pos.coords.latitude;
                              newAvail[idx].longitude = pos.coords.longitude;
                              setFormData({ ...formData, availability: newAvail });
                            },
                            (err) => {
                              console.error("Geolocation error:", err);
                              showAlert?.('Location Unavailable', 'Unable to retrieve your location. Please check browser permissions.', 'danger');
                            },
                            { timeout: 10000, enableHighAccuracy: true }
                          );
                        } else {
                          showAlert?.('Location Unsupported', 'Geolocation is not supported by your browser.', 'danger');
                        }
                      }}
                      className="flex items-center gap-2 bg-primary/10 text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer"
                    >
                      <MapPin className="w-4 h-4" /> Capture Current Location
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-500 flex items-center gap-2">Latitude <MapPin className="w-3 h-3 text-primary" /></label>
                      <input
                        type="number" step="any"
                        placeholder="e.g. 28.6139"
                        value={a.latitude || ''}
                        onChange={e => {
                          const newAvail = [...formData.availability];
                          newAvail[idx].latitude = e.target.value;
                          setFormData({ ...formData, availability: newAvail });
                        }}
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-500 flex items-center gap-2">Longitude <MapPin className="w-3 h-3 text-primary" /></label>
                      <input
                        type="number" step="any"
                        placeholder="e.g. 77.2090"
                        value={a.longitude || ''}
                        onChange={e => {
                          const newAvail = [...formData.availability];
                          newAvail[idx].longitude = e.target.value;
                          setFormData({ ...formData, availability: newAvail });
                        }}
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Booking Contact Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-500">Booking Phone No</label>
                      <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                          <span className="text-xs font-black text-slate-500">+91</span>
                        </div>
                        <input
                          type="tel"
                          maxLength={10} minLength={10} pattern="\d{10}"
                          placeholder="10 digit mobile"
                          value={a.booking_phone || ''}
                          onChange={e => {
                            const newAvail = [...formData.availability];
                            newAvail[idx].booking_phone = e.target.value.replace(/\D/g, '').substring(0, 10);
                            setFormData({ ...formData, availability: newAvail });
                          }}
                          className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-14 pr-3 text-xs font-semibold text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-2xs font-bold text-slate-500">Booking WhatsApp No</label>
                      <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                          <span className="text-xs font-black text-success">+91</span>
                        </div>
                        <input
                          type="tel"
                          maxLength={10} minLength={10} pattern="\d{10}"
                          placeholder="WhatsApp Bookings"
                          value={a.booking_whatsapp || ''}
                          onChange={e => {
                            const newAvail = [...formData.availability];
                            newAvail[idx].booking_whatsapp = e.target.value.replace(/\D/g, '').substring(0, 10);
                            setFormData({ ...formData, availability: newAvail });
                          }}
                          className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-14 pr-3 text-xs font-semibold text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-2xs font-bold text-slate-500">Booking Form URL</label>
                    <input
                      type="url"
                      placeholder="https://example.com/booking-form"
                      value={a.booking_form_url || ''}
                      onChange={e => {
                        const newAvail = [...formData.availability];
                        newAvail[idx].booking_form_url = e.target.value;
                        setFormData({ ...formData, availability: newAvail });
                      }}
                      className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-2xs font-bold text-slate-500">Booking Condition (Optional)</label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Advance payment required. Walk-in tokens from 8 AM."
                      value={a.booking_condition || ''}
                      onChange={e => {
                        const newAvail = [...formData.availability];
                        newAvail[idx].booking_condition = e.target.value;
                        setFormData({ ...formData, availability: newAvail });
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs font-semibold text-slate-700 focus:outline-none resize-none"
                    />
                  </div>

                  {/* Weekly Schedule */}
                  <div className="space-y-3 pt-2">
                    <div>
                      <h5 className="text-sm font-bold text-slate-800">Weekly Schedule</h5>
                      <p className="text-2xs text-slate-400 font-medium">Tap days you are available, then pick start &amp; end times</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {AVAIL_PRESETS.map(preset => {
                        const presetActive = preset.days.every(d => !!(a.weekly && a.weekly[d]));
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            aria-pressed={presetActive}
                            title={presetActive ? `Remove ${preset.label} days` : `Add ${preset.label} days`}
                            onClick={() => {
                              const newAvail = [...formData.availability];
                              const weekly: any = { ...(newAvail[idx].weekly || {}) };
                              if (presetActive) {
                                preset.days.forEach(day => { delete weekly[day]; });
                              } else {
                                preset.days.forEach(day => {
                                  if (!weekly[day]) weekly[day] = { is247: 0, slots: [{ start: '09:00', end: '17:00' }] };
                                });
                              }
                              newAvail[idx] = { ...newAvail[idx], weekly };
                              setFormData({ ...formData, availability: newAvail });
                            }}
                            className={cn(
                              "px-4 py-2 rounded-full text-2xs font-bold transition-colors",
                              presetActive
                                ? "bg-primary text-white shadow-xs"
                                : "bg-white border border-slate-200 text-slate-500 hover:border-primary/40 hover:text-primary"
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {AVAIL_DAYS.map(day => {
                        const active = !!(a.weekly && a.weekly[day]);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              const newAvail = [...formData.availability];
                              const weekly: any = { ...(newAvail[idx].weekly || {}) };
                              if (active) {
                                delete weekly[day];
                              } else {
                                weekly[day] = { is247: 0, slots: [{ start: '09:00', end: '17:00' }] };
                              }
                              newAvail[idx] = { ...newAvail[idx], weekly };
                              setFormData({ ...formData, availability: newAvail });
                            }}
                            className={cn(
                              "px-4 py-2.5 rounded-full text-2xs font-bold uppercase tracking-widest transition-all",
                              active ? "bg-slate-900 text-white shadow-lg" : "bg-white text-slate-400 border border-slate-200 hover:bg-slate-50"
                            )}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>

                    {AVAIL_DAYS.filter(day => a.weekly && a.weekly[day]).map(day => {
                      const w = a.weekly[day];
                      const updateDay = (patch: any) => {
                        const newAvail = [...formData.availability];
                        const weekly: any = { ...(newAvail[idx].weekly || {}) };
                        weekly[day] = { ...weekly[day], ...patch };
                        newAvail[idx] = { ...newAvail[idx], weekly };
                        setFormData({ ...formData, availability: newAvail });
                      };
                      const removeDay = () => {
                        const newAvail = [...formData.availability];
                        const weekly: any = { ...(newAvail[idx].weekly || {}) };
                        delete weekly[day];
                        newAvail[idx] = { ...newAvail[idx], weekly };
                        setFormData({ ...formData, availability: newAvail });
                      };
                      return (
                        <div key={day} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <h6 className="text-sm font-bold text-slate-800">{AVAIL_DAY_NAMES[day]}</h6>
                            <div className="flex items-center gap-3">
                              <span className="text-2xs font-bold text-slate-400">24/7</span>
                              <button
                                type="button"
                                onClick={() => updateDay({ is247: w.is247 ? 0 : 1 })}
                                className={cn("w-10 h-6 rounded-full relative transition-colors", w.is247 ? "bg-primary" : "bg-slate-200")}
                                aria-label={`Toggle 24/7 for ${AVAIL_DAY_NAMES[day]}`}
                              >
                                <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all", w.is247 ? "left-[18px]" : "left-0.5")} />
                              </button>
                              <button
                                type="button"
                                onClick={removeDay}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-emergency hover:bg-emergency/5 transition-colors"
                                aria-label={`Remove ${AVAIL_DAY_NAMES[day]}`}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {w.is247 ? (
                            <p className="text-2xs font-semibold text-slate-400 bg-slate-50 rounded-xl px-3 py-2">Open around the clock</p>
                          ) : (
                            (() => {
                              const badSlots = findSlotConflicts(w.slots);
                              return (w.slots || []).map((ts: any, tsIdx: number) => (
                                <div key={tsIdx} className="space-y-1">
                                  <div className="flex items-center gap-3">
                                    <div className="flex-1 grid grid-cols-2 gap-3">
                                      <div className="space-y-1">
                                        <span className="text-3xs font-bold text-slate-400 uppercase tracking-widest ml-1">From</span>
                                        <TimePicker
                                          value={ts.start || '09:00'}
                                          onChange={val => {
                                            const slots = [...(w.slots || [])];
                                            slots[tsIdx] = { ...slots[tsIdx], start: val };
                                            updateDay({ slots });
                                          }}
                                          aria-label={`${AVAIL_DAY_NAMES[day]} start time`}
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <span className="text-3xs font-bold text-slate-400 uppercase tracking-widest ml-1">To</span>
                                        <TimePicker
                                          value={ts.end || '17:00'}
                                          onChange={val => {
                                            const slots = [...(w.slots || [])];
                                            slots[tsIdx] = { ...slots[tsIdx], end: val };
                                            updateDay({ slots });
                                          }}
                                          aria-label={`${AVAIL_DAY_NAMES[day]} end time`}
                                        />
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => updateDay({ slots: (w.slots || []).filter((_: any, i: number) => i !== tsIdx) })}
                                      className="w-9 h-9 rounded-xl border border-slate-100 flex items-center justify-center text-slate-300 hover:text-emergency hover:border-emergency/20 transition-colors"
                                      aria-label="Remove time slot"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                  {badSlots.has(tsIdx) && (
                                    <p className="text-2xs font-semibold text-emergency pl-1">
                                      {(availTimeToMinutes(ts.start) ?? 0) >= (availTimeToMinutes(ts.end) ?? 0)
                                        ? 'End time must be after start time.'
                                        : 'Overlaps or duplicates another time range on this day.'}
                                    </p>
                                  )}
                                </div>
                              ));
                            })()
                          )}

                          {!w.is247 && (
                            <button
                              type="button"
                              onClick={() => updateDay({ slots: [...(w.slots || []), nextFreeSlot(w.slots)] })}
                              className="text-2xs font-bold text-primary flex items-center gap-1.5 hover:brightness-90"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Time Slot
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Highlighted Special Attraction */}
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <label className="text-2xs font-bold text-slate-500 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        Regional USP / Highlight
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const textarea = document.getElementById(`special-attr-${idx}`) as HTMLTextAreaElement | null;
                          const start = textarea?.selectionStart ?? (a.special_attraction || '').length;
                          const end = textarea?.selectionEnd ?? (a.special_attraction || '').length;
                          const selected = textarea ? textarea.value.substring(start, end) : '';
                          setLinkModal({ idx, start, end, label: selected, url: '' });
                        }}
                        className="flex items-center gap-1 text-2xs font-bold text-primary hover:underline transition-colors"
                      >
                        <Link2 className="w-3 h-3" /> Add Link
                      </button>
                    </label>
                    <div className="relative group/attr">
                      <div className="absolute inset-0 bg-amber-500/5 rounded-2xl blur-xl opacity-0 group-hover/attr:opacity-100 transition-opacity" />
                      <textarea
                        id={`special-attr-${idx}`}
                        value={a.special_attraction || ''}
                        placeholder="Explain what makes this service node special (e.g. specialized equipment, emergency backup available)"
                        onChange={e => {
                          const newAvail = [...formData.availability];
                          newAvail[idx].special_attraction = e.target.value;
                          setFormData({ ...formData, availability: newAvail });
                        }}
                        rows={2}
                        className="w-full bg-white border-2 border-amber-100 rounded-xl py-2.5 px-3.5 text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-400 relative transition-all placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <button
              onClick={addAvailability}
              className="w-full h-16 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-2 text-slate-400 hover:border-primary hover:text-primary transition-all group bg-slate-50/20"
            >
              <div className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm">
                <Plus className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold tracking-tight">Add New Location &amp; Time</span>
            </button>
          </div>
        )}
      </div>

      {!(isTimeline && activeStep === 0) && (
      <div className={cn(
        "border-t border-slate-100 bg-white/95 backdrop-blur-sm sticky flex items-center justify-between gap-3 shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.06)]",
        isTimeline ? cn("px-4 py-3.5 sm:px-6 mt-4 rounded-2xl sm:rounded-3xl border border-slate-200/70 z-30", footerOffsetClass || "bottom-2") : "p-5 bottom-0"
      )}>
        <button
          onClick={() => activeStep > 0 && setActiveStep(prev => prev - 1)}
          disabled={activeStep === 0}
          className={cn(
            "border border-slate-200 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-30 transition-all shrink-0",
            isTimeline ? "px-5 h-11" : "px-8 h-9 rounded-xl"
          )}
        >
          Back
        </button>
        <div className={cn("flex items-center gap-3", isTimeline && "flex-1 sm:flex-initial justify-end")}>
          {editingId && (
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                if (currentStepLabel === 'Availability' && availabilityHasConflict(formData.availability)) {
                  showAlert('Time Conflict', 'Some days have overlapping or duplicate time ranges. Please fix them before saving.', 'danger');
                  return;
                }
                saveProgress(undefined, true);
              }}
              className="h-9 px-4 bg-white border border-slate-200 rounded-xl text-xs font-bold hover:border-primary hover:text-primary transition-all shadow-sm disabled:opacity-50"
            >
              Save
            </button>
          )}
          <Button
            onClick={() => {
              if (activeStep === steps.length - 1) {
                handleSubmit();
              } else {
                const label = steps[activeStep];
                if (label === 'Select Type' && !formData.caregiver_type_id) {
                  showAlert('Selection Required', 'Please select a caregiver type to proceed.', 'danger');
                  return;
                }
                if (label === 'POC Profile' || label === 'Basic Profile') {
                  handlePOCProfileSave();
                } else if (label === 'Business Profile') {
                  handleBusinessProfileSave();
                } else if (label === 'Diagnostic Services') {
                  handleDiagnosticServicesSave();
                } else if (label === 'Facilities' && isHospital && (!formData.facilities || formData.facilities.length === 0)) {
                  showAlert('Required', 'Please select at least one facility.', 'danger');
                } else {
                  if (label === 'Availability' && availabilityHasConflict(formData.availability)) {
                    showAlert('Time Conflict', 'Some days have overlapping or duplicate time ranges. Please fix them before continuing.', 'danger');
                    return;
                  }
                  saveProgress(activeStep + 1);
                }
              }
            }}
            disabled={loading}
            variant="primary"
            className={cn(isTimeline ? "flex-1 sm:flex-initial px-6 h-11 rounded-2xl text-xs font-bold shadow-md shadow-primary/20" : "px-5 h-9 text-xs")}
          >
            {loading ? (
              <span className="flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…</span>
            ) : (
              activeStep === steps.length - 1 ? 'Save & Finish' : 'Save and Continue'
            )}
          </Button>
        </div>
      </div>
      )}
        </div>

      {cropperOpen && selectedImage && (
        <ImageCropperModal
          image={selectedImage}
          aspectRatio={cropTarget === 'banner' ? 1200 / 500 : 1}
          outputSize={cropTarget === 'banner' ? { width: 1200, height: 500 } : { width: 512, height: 512 }}
          onCropComplete={base64 => {
            if (cropTarget === 'banner') {
              setFormData({ ...formData, profile: { ...formData.profile, banner_photo: base64 } });
            } else {
              setFormData({ ...formData, profile: { ...formData.profile, profile_photo: base64 } });
            }
            setCropperOpen(false);
          }}
          onCancel={() => setCropperOpen(false)}
        />
      )}

      {linkModal && (
        <FocusTrap onClose={() => setLinkModal(null)}>
        <div
          className="fixed inset-0 z-[100] bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setLinkModal(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Link2 className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Insert Hyperlink</h4>
                  <p className="text-2xs text-slate-500">Add a clickable link to Regional USP / Highlight.</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close link dialog"
                onClick={() => setLinkModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-600">Link Text</label>
                <input
                  type="text"
                  value={linkModal.label}
                  onChange={e => setLinkModal(prev => prev ? { ...prev, label: e.target.value } : null)}
                  placeholder="e.g. View accreditation"
                  className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-600">
                  Destination URL <span className="text-emergency">*</span>
                </label>
                <input
                  type="url"
                  autoFocus
                  value={linkModal.url}
                  onChange={e => setLinkModal(prev => prev ? { ...prev, url: e.target.value, error: undefined } : null)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') setLinkModal(null);
                  }}
                  placeholder="https://example.com"
                  className={cn(
                    "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                    linkModal.error ? "border-emergency focus:border-emergency" : "border-slate-200 focus:border-primary"
                  )}
                />
                {linkModal.error && <p className="text-2xs font-medium text-emergency">{linkModal.error}</p>}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/40 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkModal(null)}
                className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const rawUrl = linkModal.url.trim();
                  if (!rawUrl) {
                    setLinkModal(prev => prev ? { ...prev, error: 'Destination URL is required.' } : null);
                    return;
                  }
                  const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
                  const newAvail = [...formData.availability];
                  const text = newAvail[linkModal.idx]?.special_attraction || '';
                  const before = text.substring(0, linkModal.start);
                  const after = text.substring(linkModal.end);
                  const label = linkModal.label.trim() || 'link text';
                  newAvail[linkModal.idx].special_attraction = `${before}[${label}](${safeUrl})${after}`;
                  setFormData({ ...formData, availability: newAvail });
                  setLinkModal(null);
                }}
                className="px-5 h-9 bg-primary text-twhite rounded-xl font-bold text-xs shadow-xs hover:brightness-110 transition-all"
              >
                Insert Link
              </button>
            </div>
          </div>
        </div>
        </FocusTrap>
      )}
    </div>
  );
}

export { CaregiverForm };
