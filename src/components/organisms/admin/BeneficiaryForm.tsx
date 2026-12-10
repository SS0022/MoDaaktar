/**
 * BeneficiaryForm — self-contained add/edit form for a beneficiary account.
 *
 * Extracted from BeneficiaryManager so it can be reused standalone.
 * Owns its masters fetch (salutations + blood groups), formData, field
 * validation, pincode lookup, photo cropper and submit; loads the existing
 * beneficiary via GET /api/beneficiaries/:id when `editingId` is set.
 *
 * variant:
 *  - 'panel'    — the original manager layout: live-preview sidebar + form.
 *  - 'timeline' — single-page vertical timeline: numbered sections become
 *                 nodes on a rail (lg+) / inline dots on a subtle left
 *                 border (mobile). Styling mirrors VerticalTimelineRail.
 */
import { useState, useEffect, useRef, ChangeEvent, FormEvent, ReactNode } from 'react';
import { useOrg } from '@/src/contexts/OrgContext';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { CalendarCheck, Camera, Check, CheckCircle, Droplets, Mail, MapPin, Pencil, UserCircle, UserPlus, X } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { capturePhotoAsFile } from '@/src/lib/camera';
import { Badge, Button, VerifySwitch } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized } from './shared';

const EMPTY_FORM = {
  salutation_id: '',
  first_name: '',
  last_name: '',
  gender: '',
  mobile: '',
  whatsapp: '',
  email: '',
  dob: '',
  blood_group_id: '',
  pincode: '',
  address: '',
  city: '',
  district: '',
  state: '',
  profile_photo: '',
  is_active: 1
};

export function BeneficiaryForm({
  editingId,
  onClose,
  onSaved,
  showConfirm,
  showAlert,
  triggerEmail,
  variant = 'panel',
  footerOffsetClass,
  bare = false
}: {
  editingId: number | null;
  onClose?: () => void;
  onSaved?: (id: number, wasEdit: boolean) => void;
  showConfirm?: any;
  showAlert?: any;
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>;
  variant?: 'panel' | 'timeline';
  /** timeline only: bottom offset for the sticky save bar, e.g. to clear a fixed bottom nav dock */
  footerOffsetClass?: string;
  /** timeline only: app-embedded mode — hide the internal card header/close; the page supplies the title bar */
  bare?: boolean;
}) {
  const { settings } = useOrg();
  const isTimeline = variant === 'timeline';

  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [submitting, setSubmitting] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const wizardSteps = ['Personal Details', 'Contact Info', 'Residential Address'];
  /** Public (timeline) completion screen state */
  const [finished, setFinished] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);
  const emailSentRef = useRef(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [cropperConfig, setCropperConfig] = useState<{
    show: boolean;
    image: string | null;
  }>({ show: false, image: null });

  // Live-preview sidebar: total bookings for the beneficiary being edited
  const [previewBookings, setPreviewBookings] = useState<number | null>(null);

  // Masters: salutations + blood groups (same endpoints as the manager)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [salutationsRes, bloodGroupsRes] = await Promise.all([
          fetch('/api/salutations'),
          fetch('/api/blood-groups')
        ]);
        if (salutationsRes.status === 401 || bloodGroupsRes.status === 401) {
          handleAdminUnauthorized();
          return;
        }
        const [salutationsJson, bloodGroupsJson] = await Promise.all([
          salutationsRes.json(),
          bloodGroupsRes.json()
        ]);
        if (cancelled) return;
        if (salutationsJson.status === 'success') setSalutations(salutationsJson.data);
        if (bloodGroupsJson.status === 'success') setBloodGroups(bloodGroupsJson.data);
      } catch (e) {
        console.error(e);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Load (or reset) the form whenever the record being edited changes.
  // Population mirrors the manager's startEdit exactly.
  useEffect(() => {
    setFieldErrors({});
    if (!editingId) {
      setFormData({ ...EMPTY_FORM });
      setPreviewBookings(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/beneficiaries/${editingId}`);
        if (res.status === 401) {
          handleAdminUnauthorized();
          return;
        }
        const json = await res.json();
        if (cancelled || json.status !== 'success' || !json.data) return;
        const item = json.data;
        let dobValue = '';
        if (item.dob) {
          const parsedDob = new Date(item.dob);
          if (!isNaN(parsedDob.getTime())) {
            dobValue = parsedDob.toISOString().split('T')[0];
          }
        }
        setFormData({
          salutation_id: item.salutation_id || '',
          first_name: item.first_name || '',
          last_name: item.last_name || '',
          gender: item.gender || '',
          mobile: item.mobile || '',
          whatsapp: item.whatsapp || '',
          email: item.email || '',
          dob: dobValue,
          blood_group_id: item.blood_group_id || '',
          pincode: item.pincode || '',
          address: item.address || '',
          city: item.city || '',
          district: item.district || '',
          state: item.state || '',
          profile_photo: item.profile_photo || '',
          is_active: item.is_active
        });
      } catch (e) {
        console.error(e);
      }
    })();
    return () => { cancelled = true; };
  }, [editingId]);

  // Live-preview sidebar: total bookings for the beneficiary being edited
  useEffect(() => {
    if (!editingId) { setPreviewBookings(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/bookings?beneficiary_id=${editingId}`);
        const json = await res.json();
        if (!cancelled && json.status === 'success' && Array.isArray(json.data)) setPreviewBookings(json.data.length);
      } catch { /* preview stat is non-critical */ }
    })();
    return () => { cancelled = true; };
  }, [editingId]);

  const validateField = (field: string, value: any) => {
    const val = String(value ?? '').trim();
    let error = '';
    if (field === 'salutation_id' && !val) error = 'Salutation is required';
    else if (field === 'first_name' && !val) error = 'First name is required';
    else if (field === 'last_name' && !val) error = 'Last name is required';
    else if (field === 'gender' && !val) error = 'Gender is required';
    else if (field === 'mobile') {
      if (!val) error = 'Mobile number is required';
      else if (!/^\d{10}$/.test(val)) error = 'Enter a valid 10-digit mobile number';
    } else if (field === 'whatsapp' && val && !/^\d{10}$/.test(val)) {
      error = 'Enter a valid 10-digit WhatsApp number';
    } else if (field === 'email' && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      error = 'Enter a valid email address';
    } else if (field === 'dob' && !val) error = 'Date of birth is required';
    else if (field === 'blood_group_id' && !val) error = 'Blood group is required';
    else if (field === 'pincode') {
      if (!val) error = 'PIN code is required';
      else if (!/^\d{6}$/.test(val)) error = 'Enter a valid 6-digit PIN code';
    } else if (field === 'address' && !val) error = 'Residential address is required';

    setFieldErrors(prev => {
      if (!error) {
        const { [field]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [field]: error };
    });
    return !error;
  };

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors(prev => {
        const { [field]: _, ...rest } = prev;
        return rest;
      });
    }
  };

  const handlePincodeChange = async (pincode: string) => {
    const cleanPin = pincode.replace(/\D/g, '').substring(0, 6);
    setFormData(prev => ({ ...prev, pincode: cleanPin }));
    if (cleanPin.length === 6) {
      try {
        const res = await fetch(`/api/pincodes/${cleanPin}`);
        const json = await res.json();
        if (json.status === 'success') {
          setFormData(prev => ({
            ...prev,
            city: json.data.city,
            district: json.data.district,
            state: json.data.state
          }));
        }
      } catch (e) {
        console.error("Pincode lookup failed", e);
      }
    }
  };

  const processImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      setCropperConfig({
        show: true,
        image: reader.result as string
      });
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  };

  const handleCameraCapture = async () => {
    const file = await capturePhotoAsFile();
    if (file) processImageFile(file);
  };

  const handleCropComplete = (croppedBase64: string) => {
    setFormData(prev => ({ ...prev, profile_photo: croppedBase64 }));
    setCropperConfig({ show: false, image: null });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const wasEdit = !!editingId;
    try {
      const method = wasEdit ? 'PUT' : 'POST';
      const url = wasEdit ? `/api/beneficiaries/${editingId}` : '/api/beneficiaries';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, source: isTimeline ? 'website' : 'admin' })
      });
      const data = await res.json();
      if (data.status === 'success') {
        // Trigger welcome email notice ONLY for website registrations (never admin panel registrations)
        if (isTimeline && !wasEdit && data.id && formData.email) {
          emailSentRef.current = true;
        }

        if (variant === 'timeline') {
          // Public flow: in-place completion screen instead of navigating away
          setSavedId(data.id ?? null);
          setFinished(true);
        } else {
          showAlert?.('Success', wasEdit ? 'Beneficiary record updated.' : 'Beneficiary saved successfully.', 'success');
          onSaved?.(data.id, wasEdit);
          onClose?.();
        }
      } else {
        showAlert?.('Error', 'Action failed: ' + (data.message || 'Unknown error'), 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert?.('Error', 'Network error', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    setFormData({ ...EMPTY_FORM });
    setFieldErrors({});
    onClose?.();
  };

  const salutationName = salutations.find(s => String(s.id) === String(formData.salutation_id))?.name || '';
  const previewName = [salutationName, formData.first_name, formData.last_name].filter(Boolean).join(' ');
  const bloodGroupName = bloodGroups.find(bg => String(bg.id) === String(formData.blood_group_id))?.name || '';
  const previewAge = (() => {
    if (!formData.dob) return null;
    const d = new Date(formData.dob);
    if (isNaN(d.getTime())) return null;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / 31557600000));
  })();

  // Required-fields checklist (shared by both variants)
  const missingPersonal: string[] = [];
  const missingContact: string[] = [];
  const missingAddress: string[] = [];
  if (!String(formData.salutation_id ?? '').trim()) missingPersonal.push('title');
  if (!String(formData.first_name ?? '').trim()) missingPersonal.push('first name');
  if (!String(formData.last_name ?? '').trim()) missingPersonal.push('last name');
  if (!String(formData.gender ?? '').trim()) missingPersonal.push('gender');
  if (!String(formData.dob ?? '').trim()) missingPersonal.push('date of birth');
  if (!String(formData.blood_group_id ?? '').trim()) missingPersonal.push('blood group');
  if (String(formData.mobile ?? '').length !== 10) missingContact.push('mobile');
  if (String(formData.pincode ?? '').length !== 6) missingAddress.push('pincode');
  if (!String(formData.address ?? '').trim()) missingAddress.push('address');
  const unmet = [...missingPersonal, ...missingContact, ...missingAddress];
  const ready = unmet.length === 0;
  const sectionDone = [missingPersonal.length === 0, missingContact.length === 0, missingAddress.length === 0];
  const currentSection = sectionDone.findIndex(done => !done);

  // Section shell — numbered header in panel; focused step card in timeline (Approach A) variant.
  const renderSection = (idx: number, title: string, body: ReactNode) => {
    if (!isTimeline) {
      return (
        <div key={idx}>
          <div className="flex items-center gap-3">
            <span className="w-6 h-6 rounded-lg bg-primary text-white text-2xs font-black flex items-center justify-center shrink-0">{idx + 1}</span>
            <h4 className="text-[13px] font-bold text-slate-900">{title}</h4>
            <span className="flex-1 h-px bg-slate-100" />
          </div>
          {body}
        </div>
      );
    }
    if (idx !== activeStep) return null;
    return (
      <section key={idx} className="animate-in fade-in duration-200">
        {body}
      </section>
    );
  };

  const handleWizardNext = () => {
    if (activeStep === 0 && missingPersonal.length > 0) {
      showAlert('Required Fields', `Please complete: ${missingPersonal.join(', ')}.`, 'danger');
      return;
    }
    if (activeStep === 1 && missingContact.length > 0) {
      showAlert('Required Fields', `Please complete: ${missingContact.join(', ')}.`, 'danger');
      return;
    }
    setActiveStep((prev) => Math.min(2, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Public (timeline) completion screen — no silent redirect, explains OTP sign-in
  if (isTimeline && finished) {
    return (
      <div className="bg-white p-8 md:p-12 rounded-2xl border border-slate-200/70 shadow-xs text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-success/10 text-success flex items-center justify-center mx-auto">
          <Check className="w-8 h-8" />
        </div>
        <h3 className="font-heading text-xl md:text-2xl font-bold text-slate-900 tracking-tight">Registration complete!</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
          Your beneficiary profile has been registered successfully.
          {formData.mobile && (
            <> Sign in with your mobile number <span className="font-bold text-slate-700">+91 {formData.mobile}</span> using the OTP to manage your profile.</>
          )}
        </p>
        {emailSentRef.current && formData.email && (
          <p className="text-2xs text-slate-400">A welcome email has been sent to {formData.email}.</p>
        )}
        <div className="pt-2">
          <Button
            variant="primary"
            className="h-10 px-6 text-xs mx-auto"
            onClick={() => { onSaved?.(savedId ?? 0, false); onClose?.(); }}
          >
            Sign In Now
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(bare ? "bg-transparent" : "bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs")}>
      {cropperConfig.show && cropperConfig.image && (
        <ImageCropperModal
          image={cropperConfig.image}
          onCropComplete={handleCropComplete}
          onCancel={() => setCropperConfig({ show: false, image: null })}
        />
      )}
      {!bare && (
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 border-b border-slate-100 pb-3.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
          <span className="w-2 h-2 bg-primary rounded-full" />
          {editingId ? 'Edit Beneficiary' : 'New Beneficiary'}
        </h3>
        <div className="flex items-center gap-3">
          <VerifySwitch
            checked={!!formData.is_active}
            onChange={() => setFormData({ ...formData, is_active: formData.is_active ? 0 : 1 })}
            label={formData.is_active ? 'Active' : 'Archived'}
            color="primary"
          />
          <Tooltip content="Close form">
            <button
              type="button"
              aria-label="Close beneficiary form"
              onClick={handleCancel}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>
      )}

      <div className={cn('items-start gap-6', isTimeline ? 'block' : 'flex flex-col lg:flex-row')}>
        {!isTimeline && (
          /* Live Preview Sidebar (Idea B) */
          <aside className="w-full lg:w-[264px] shrink-0 rounded-2xl border border-blue-100 bg-gradient-to-b from-sky-50 to-blue-50/50 p-4 space-y-3">
            <p className="text-2xs font-bold uppercase tracking-widest text-primary">Live Preview</p>

            <div className="flex flex-col items-center text-center">
              <div className="relative">
                <div className="w-24 h-24 rounded-3xl bg-white border border-blue-100 shadow-sm overflow-hidden flex items-center justify-center">
                  {formData.profile_photo ? (
                    <img src={formData.profile_photo} alt="Profile preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <UserCircle className="w-10 h-10 text-slate-300" />
                  )}
                </div>
                <Tooltip content={formData.profile_photo ? 'Change photo' : 'Upload photo'}>
                  <label className="absolute -bottom-1 -right-1 w-7 h-7 bg-primary text-white rounded-xl flex items-center justify-center shadow-sm cursor-pointer hover:scale-105 transition-transform">
                    <Pencil className="w-3 h-3" />
                    <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                  </label>
                </Tooltip>
                <Tooltip content="Take photo">
                  <button
                    type="button"
                    aria-label="Take photo"
                    onClick={() => void handleCameraCapture()}
                    className="absolute -bottom-1 -left-1 w-7 h-7 bg-slate-800 text-white rounded-xl flex items-center justify-center shadow-sm hover:scale-105 transition-transform"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </Tooltip>
              </div>
              {formData.profile_photo ? (
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, profile_photo: '' })}
                  className="mt-2 text-2xs font-semibold text-emergency hover:underline"
                >
                  Remove photo
                </button>
              ) : (
                <p className="mt-2 text-2xs text-slate-400">Photo is optional</p>
              )}
            </div>

            <div className="text-center">
              <p className="text-sm font-bold text-slate-900 truncate">{previewName || 'New Beneficiary'}</p>
              <p className="text-2xs text-slate-500 mt-0.5">
                {editingId ? `Beneficiary · ID #B-${String(editingId).padStart(4, '0')}` : 'New record — not saved yet'}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-1.5">
              <Badge variant={formData.is_active ? 'success' : 'neutral'}>
                {formData.is_active ? 'Active' : 'Archived'}
              </Badge>
              {bloodGroupName && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-3xs font-black bg-slate-100 text-slate-800">
                  <Droplets className="w-3 h-3 text-emergency" /> {bloodGroupName}
                </span>
              )}
              {previewAge !== null && (
                <span className="px-2 py-0.5 rounded-full text-3xs font-black bg-amber-100 text-amber-700">{previewAge} years</span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                <p className="text-3xs font-bold uppercase tracking-wide text-slate-500">Mobile</p>
                <p className={cn('text-2xs font-semibold truncate', formData.mobile ? 'text-slate-700' : 'text-slate-400 font-normal')}>
                  {formData.mobile ? `+91 ${formData.mobile}` : 'Mobile not set'}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                <p className="text-3xs font-bold uppercase tracking-wide text-slate-500">WhatsApp</p>
                <p className={cn('text-2xs font-semibold truncate', formData.whatsapp ? 'text-success' : 'text-slate-400 font-normal')}>
                  {formData.whatsapp ? `+91 ${formData.whatsapp}` : 'WhatsApp not set'}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                <p className="text-3xs font-bold uppercase tracking-wide text-slate-500">Email</p>
                <p className={cn('text-2xs font-semibold truncate', formData.email ? 'text-slate-700' : 'text-slate-400 font-normal')}>
                  {formData.email || 'Email not set'}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                <p className="text-3xs font-bold uppercase tracking-wide text-slate-500">Address</p>
                <p className={cn('text-2xs font-semibold truncate', formData.address ? 'text-slate-700' : 'text-slate-400 font-normal')}>
                  {formData.address || 'Address not set'}
                </p>
                {(formData.city || formData.district || formData.pincode) && (
                  <p className="text-2xs text-slate-400 truncate">
                    {[formData.city, formData.district, formData.pincode].filter(Boolean).join(', ')}
                  </p>
                )}
              </div>
            </div>

            {editingId !== null && (
              <div className="rounded-xl bg-white border border-blue-100 px-3 py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-3xs font-bold uppercase tracking-wide text-slate-500">Total Bookings</p>
                  <p className="text-lg font-black text-slate-900 leading-tight">{previewBookings ?? '—'}</p>
                </div>
                <CalendarCheck className="w-5 h-5 text-primary/40" />
              </div>
            )}
          </aside>
        )}

        <form
          onSubmit={handleSubmit}
          className={cn(
            'min-w-0 w-full',
            isTimeline
              ? 'caregiver-wizard-app space-y-4'
              : 'flex-1 space-y-5'
          )}
        >
          {/* Approach A: Focused App-First Progress Header (Mobile/Tablet slim bar + Desktop step pills) */}
          {isTimeline && (
            <div className="space-y-3">
              {/* Mobile & Tablet Progress Bar */}
              <div className="lg:hidden bg-white border border-slate-200/70 rounded-2xl px-4 py-3 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-slate-800 truncate">
                    Step {activeStep + 1} of {wizardSteps.length} · {wizardSteps[activeStep]}
                  </span>
                  <span className="text-xs font-extrabold text-primary shrink-0">
                    {Math.round(((activeStep + 1) / wizardSteps.length) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-300"
                    style={{ width: `${Math.round(((activeStep + 1) / wizardSteps.length) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Desktop Horizontal Step Pills */}
              <div className="hidden lg:flex items-center justify-center gap-2 bg-white border border-slate-200/70 rounded-2xl px-4 py-2.5 shadow-xs">
                {wizardSteps.map((label, idx) => {
                  const isDone = sectionDone[idx] && activeStep !== idx;
                  const isActive = activeStep === idx;
                  return (
                    <div key={label} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveStep(idx)}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all",
                          isActive
                            ? "bg-primary text-white shadow-xs"
                            : isDone
                              ? "bg-success/15 text-success hover:bg-success/20"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        )}
                      >
                        <span>{isDone ? '✓' : `${idx + 1}.`}</span>
                        <span>{label}</span>
                      </button>
                      {idx < wizardSteps.length - 1 && (
                        <span className="text-slate-300 text-xs">›</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className={cn(isTimeline && "bg-white border border-slate-200/70 rounded-3xl shadow-sm p-4 sm:p-6 md:p-7")}>
            {isTimeline && (
              <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
                <div className="min-w-0">
                  <span className="inline-block text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full mb-1">
                    Beneficiary Profile
                  </span>
                  <h2 className="font-heading text-lg font-bold text-slate-900 tracking-tight truncate">
                    {wizardSteps[activeStep]}
                  </h2>
                </div>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full shrink-0">
                  Step {activeStep + 1} / {wizardSteps.length}
                </span>
              </div>
            )}
          {renderSection(0, 'Personal Details', (
            <div className={cn('grid grid-cols-1 sm:grid-cols-12 gap-3.5', isTimeline && 'mt-4')}>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-2xs font-bold text-slate-500">Title <span className="text-emergency">*</span></label>
                <select
                  required
                  value={formData.salutation_id || ''}
                  onChange={e => { setFormData({ ...formData, salutation_id: e.target.value }); clearFieldError('salutation_id'); }}
                  onBlur={e => validateField('salutation_id', e.target.value)}
                  aria-invalid={!!fieldErrors.salutation_id}
                  className={cn("w-full h-10 bg-slate-50 border rounded-xl px-2.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.salutation_id ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                >
                  <option value="">Select</option>
                  {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {fieldErrors.salutation_id && <p className="text-2xs font-semibold text-emergency">{fieldErrors.salutation_id}</p>}
              </div>

              <div className="sm:col-span-5 space-y-1">
                <label className="text-2xs font-bold text-slate-500">First Name <span className="text-emergency">*</span></label>
                <input
                  type="text" required value={formData.first_name || ''}
                  onChange={e => { setFormData({ ...formData, first_name: e.target.value }); clearFieldError('first_name'); }}
                  onBlur={e => validateField('first_name', e.target.value)}
                  aria-invalid={!!fieldErrors.first_name}
                  placeholder="First name"
                  className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.first_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                />
                {fieldErrors.first_name && <p className="text-2xs font-semibold text-emergency">{fieldErrors.first_name}</p>}
              </div>

              <div className="sm:col-span-5 space-y-1">
                <label className="text-2xs font-bold text-slate-500">Last Name <span className="text-emergency">*</span></label>
                <input
                  type="text" required value={formData.last_name || ''}
                  onChange={e => { setFormData({ ...formData, last_name: e.target.value }); clearFieldError('last_name'); }}
                  onBlur={e => validateField('last_name', e.target.value)}
                  aria-invalid={!!fieldErrors.last_name}
                  placeholder="Last name"
                  className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.last_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                />
                {fieldErrors.last_name && <p className="text-2xs font-semibold text-emergency">{fieldErrors.last_name}</p>}
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label className="text-2xs font-bold text-slate-500">Gender <span className="text-emergency">*</span></label>
                <select
                  required
                  value={formData.gender || ''}
                  onChange={e => { setFormData({ ...formData, gender: e.target.value }); clearFieldError('gender'); }}
                  onBlur={e => validateField('gender', e.target.value)}
                  aria-invalid={!!fieldErrors.gender}
                  className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.gender ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                >
                  <option value="">Select Gender...</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
                {fieldErrors.gender && <p className="text-2xs font-semibold text-emergency">{fieldErrors.gender}</p>}
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label className="text-2xs font-bold text-slate-500">Date of Birth <span className="text-emergency">*</span></label>
                <DatePicker
                  value={formData.dob || ''}
                  onChange={val => { setFormData({ ...formData, dob: val }); clearFieldError('dob'); validateField('dob', val); }}
                  onBlur={() => validateField('dob', formData.dob)}
                  error={!!fieldErrors.dob}
                  aria-invalid={!!fieldErrors.dob}
                  placeholder="Select birth date"
                />
                {fieldErrors.dob && <p className="text-2xs font-semibold text-emergency">{fieldErrors.dob}</p>}
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label className="text-2xs font-bold text-slate-500">Blood Group <span className="text-emergency">*</span></label>
                <div className="relative">
                  <Droplets className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-primary/60" />
                  <select
                    required
                    value={formData.blood_group_id || ''}
                    onChange={e => { setFormData({ ...formData, blood_group_id: e.target.value }); clearFieldError('blood_group_id'); }}
                    onBlur={e => validateField('blood_group_id', e.target.value)}
                    aria-invalid={!!fieldErrors.blood_group_id}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.blood_group_id ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  >
                    <option value="">Select...</option>
                    {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                  </select>
                </div>
                {fieldErrors.blood_group_id && <p className="text-2xs font-semibold text-emergency">{fieldErrors.blood_group_id}</p>}
              </div>
            </div>
          ))}

          {renderSection(1, 'Contact Details', (
            <div className={cn('grid grid-cols-1 sm:grid-cols-3 gap-3.5', isTimeline && 'mt-4')}>
              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">Contact Mobile <span className="text-emergency">*</span></label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                    <span className="text-xs font-bold text-slate-500">+91</span>
                  </div>
                  <input
                    type="tel" required
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.mobile || ''}
                    onChange={e => { const v = e.target.value.replace(/\D/g, '').substring(0, 10); setFormData({ ...formData, mobile: v }); clearFieldError('mobile'); }}
                    onBlur={e => validateField('mobile', e.target.value)}
                    aria-invalid={!!fieldErrors.mobile}
                    placeholder="10 digit mobile"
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
                    maxLength={10}
                    value={formData.whatsapp || ''}
                    onChange={e => { const v = e.target.value.replace(/\D/g, '').substring(0, 10); setFormData({ ...formData, whatsapp: v }); clearFieldError('whatsapp'); }}
                    onBlur={e => validateField('whatsapp', e.target.value)}
                    aria-invalid={!!fieldErrors.whatsapp}
                    placeholder="10 digit WhatsApp"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-13 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.whatsapp ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.whatsapp && <p className="text-2xs font-semibold text-emergency">{fieldErrors.whatsapp}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="email" value={formData.email || ''}
                    pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                    onChange={e => { setFormData({ ...formData, email: e.target.value }); clearFieldError('email'); }}
                    onBlur={e => validateField('email', e.target.value)}
                    aria-invalid={!!fieldErrors.email}
                    placeholder="Email address"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.email ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.email && <p className="text-2xs font-semibold text-emergency">{fieldErrors.email}</p>}
              </div>
            </div>
          ))}

          {renderSection(2, 'Address', (
            <div className={cn('grid grid-cols-2 sm:grid-cols-4 gap-3.5', isTimeline && 'mt-4')}>
              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">Area Pincode <span className="text-emergency">*</span></label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text" required maxLength={6} minLength={6} pattern="\d{6}" value={formData.pincode || ''}
                    onChange={e => { handlePincodeChange(e.target.value); clearFieldError('pincode'); }}
                    onBlur={e => validateField('pincode', e.target.value)}
                    aria-invalid={!!fieldErrors.pincode}
                    placeholder="6-digit PIN"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 tracking-wider", fieldErrors.pincode ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.pincode && <p className="text-2xs font-semibold text-emergency">{fieldErrors.pincode}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">City</label>
                <input
                  type="text" value={formData.city || ''}
                  readOnly
                  onChange={e => setFormData({ ...formData, city: e.target.value })}
                  placeholder="Autofilled"
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">District</label>
                <input
                  type="text" value={formData.district || ''}
                  readOnly
                  onChange={e => setFormData({ ...formData, district: e.target.value })}
                  placeholder="Autofilled"
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-2xs font-bold text-slate-500">State / Province</label>
                <input
                  type="text" value={formData.state || ''}
                  readOnly
                  onChange={e => setFormData({ ...formData, state: e.target.value })}
                  placeholder="Autofilled"
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="col-span-2 sm:col-span-4 space-y-1">
                <label className="text-2xs font-bold text-slate-500">Residential Address <span className="text-emergency">*</span></label>
                <textarea
                  required value={formData.address || ''}
                  onChange={e => { setFormData({ ...formData, address: e.target.value }); clearFieldError('address'); }}
                  onBlur={e => validateField('address', e.target.value)}
                  aria-invalid={!!fieldErrors.address}
                  placeholder="Flat No, Building Name, Landmark, Street"
                  rows={2}
                  className={cn("w-full bg-slate-50 border rounded-xl p-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 resize-none", fieldErrors.address ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                />
                {fieldErrors.address && <p className="text-2xs font-semibold text-emergency">{fieldErrors.address}</p>}
              </div>
            </div>
          ))}

          </div>

          {isTimeline ? (
            <div className={cn(
              "sticky z-30 bg-white/95 backdrop-blur-sm border border-slate-200/70 rounded-2xl sm:rounded-3xl px-4 py-3.5 sm:px-6 flex items-center justify-between gap-3 shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.06)]",
              footerOffsetClass || "bottom-2"
            )}>
              <button
                type="button"
                onClick={() => {
                  setActiveStep((prev) => Math.max(0, prev - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                disabled={activeStep === 0}
                className="px-5 h-11 bg-white border border-slate-200 text-slate-700 rounded-2xl font-bold text-xs hover:bg-slate-50 disabled:opacity-30 transition-all shrink-0"
              >
                Back
              </button>
              {activeStep < wizardSteps.length - 1 ? (
                <Button
                  type="button"
                  onClick={handleWizardNext}
                  variant="primary"
                  className="flex-1 sm:flex-initial px-6 h-11 rounded-2xl text-xs font-bold shadow-md shadow-primary/20"
                >
                  Save &amp; Continue →
                </Button>
              ) : (
                <Button
                  type="submit"
                  loading={submitting}
                  variant="primary"
                  className="flex-1 sm:flex-initial px-6 h-11 rounded-2xl text-xs font-bold shadow-md shadow-primary/20 flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  {editingId ? 'Update Beneficiary' : 'Complete Registration'}
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className={cn('flex items-center gap-2.5 rounded-xl px-3 py-2 border', ready ? 'bg-success/5 border-success/20' : 'bg-slate-50 border-slate-200')}>
                {ready ? (
                  <>
                    <span className="w-7 h-7 rounded-full bg-success flex items-center justify-center shrink-0">
                      <CheckCircle className="w-4 h-4 text-white" />
                    </span>
                    <div>
                      <p className="text-2xs font-bold text-slate-800">All required fields complete</p>
                      <p className="text-2xs text-slate-500">Ready to save changes</p>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="w-7 h-7 rounded-full bg-slate-200 text-slate-600 text-2xs font-black flex items-center justify-center shrink-0">{unmet.length}</span>
                    <div>
                      <p className="text-2xs font-bold text-slate-800">{unmet.length} required field{unmet.length > 1 ? 's' : ''} remaining</p>
                      <p className="text-2xs text-slate-500">Missing: {unmet.join(', ')}</p>
                    </div>
                  </>
                )}
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <Button
                  type="submit"
                  loading={submitting}
                  variant="primary" className="px-5 h-9 text-xs shadow-xs hover:brightness-110 flex items-center justify-center gap-2"
                >
                  {editingId ? <Pencil className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                  {editingId ? 'Update Beneficiary' : 'Save Beneficiary'}
                </Button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
