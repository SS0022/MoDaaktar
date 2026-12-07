import { useState, useEffect, useRef, ChangeEvent, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Mail, Phone, Calendar, Droplets, MapPin, Pencil, Check, X,
  Camera, LogOut, ShieldCheck, Lock, CalendarCheck, ChevronRight, MessageCircle,
  Share2, Headset
} from 'lucide-react';
import { Share } from '@capacitor/share';
import { useLang } from '@/src/i18n';
import { useOrg } from '@/src/contexts/OrgContext';
import { Button } from '@/src/components/atoms/Components';
import { DatePicker } from '@/src/components/atoms/DateTimePicker';
import { cn, formatDate } from '@/src/lib/utils';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';

export default function BeneficiaryProfile() {
  const navigate = useNavigate();
  const { t } = useLang();
  const { settings } = useOrg();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  const [profile, setProfile] = useState<any>(null);
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [tempImage, setTempImage] = useState<string | null>(null);
  const [showCropper, setShowCropper] = useState(false);

  // Password sheet state
  const [showPasswordSheet, setShowPasswordSheet] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Help & Support sheet state
  const [showSupportSheet, setShowSupportSheet] = useState(false);
  const supportDigits = String(settings?.support_number || '').replace(/[^0-9]/g, '');
  const supportWa = supportDigits.length === 10 ? `91${supportDigits}` : supportDigits;

  const handleAppShare = async () => {
    try {
      await Share.share({
        title: settings?.org_name || 'Mo Daaktar',
        text: t('Trusted Care Near You'),
        url: window.location.origin,
        dialogTitle: t('Share App'),
      });
    } catch {
      if (navigator.share) {
        navigator.share({
          title: settings?.org_name || 'Mo Daaktar',
          text: t('Trusted Care Near You'),
          url: window.location.origin,
        }).catch(() => { });
      }
    }
  };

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
        const [pRes, sRes, bRes, bkRes] = await Promise.all([
          fetch(`/api/beneficiaries/${beneficiaryId}`),
          fetch('/api/salutations'),
          fetch('/api/blood-groups'),
          fetch(`/api/bookings?beneficiary_id=${beneficiaryId}`)
        ]);

        const [pJson, sJson, bJson, bkJson] = await Promise.all([
          pRes.json(), sRes.json(), bRes.json(), bkRes.json()
        ]);

        if (pJson.status === 'success') {
          const d = pJson.data;
          if (d.dob) d.dob = String(d.dob).split('T')[0];
          setProfile(d);
        } else {
          setError('Profile not found.');
        }

        setSalutations(sJson.data || []);
        setBloodGroups(bJson.data || []);
        if (bkJson.status === 'success') setBookings(bkJson.data || []);
      } catch {
        setError('Could not load your profile.');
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
    setSaving(true);
    try {
      // Send only the editable fields (mirrors the server whitelist) so read-only
      // columns like password_hash/reset_otp/last_seen are never round-tripped.
      const payload = {
        salutation_id: profile.salutation_id,
        first_name: profile.first_name,
        last_name: profile.last_name,
        gender: profile.gender,
        mobile: profile.mobile,
        whatsapp: profile.whatsapp,
        email: profile.email,
        dob: profile.dob,
        blood_group_id: profile.blood_group_id,
        pincode: profile.pincode,
        address: profile.address,
        city: profile.city,
        district: profile.district,
        state: profile.state,
        latitude: profile.latitude,
        longitude: profile.longitude,
        profile_photo: profile.profile_photo
      };
      const res = await fetch(`/api/beneficiaries/${profile.id}`, {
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
        setToast({ message: json.message || 'Could not update profile.', type: 'error' });
      }
    } catch {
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
    if (!croppedBase64) return;
    setProfile((prev: any) => ({ ...prev, profile_photo: croppedBase64 }));
    setShowCropper(false);
    setTempImage(null);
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
          userType: 'BENEFICIARY',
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
    localStorage.removeItem('beneficiary_id');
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

  const salutationName = salutations.find(s => String(s.id) === String(profile.salutation_id))?.name || '';
  const bloodGroupName = bloodGroups.find(bg => String(bg.id) === String(profile.blood_group_id))?.name || 'Not set';
  const fullName = `${salutationName ? `${salutationName} ` : ''}${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'My Profile';

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {showCropper && tempImage && (
        <ImageCropperModal
          image={tempImage}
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
                {profile.profile_photo ? (
                  <img src={profile.profile_photo} alt={fullName} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-10 h-10 text-slate-300" />
                )}
              </div>
              {profile.is_verified ? (
                <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-success text-white border-2 border-white flex items-center justify-center shadow-sm">
                  <ShieldCheck className="w-4 h-4" />
                </span>
              ) : null}
            </div>

            <div>
              <h2 className="font-heading text-xl font-bold text-slate-900">{fullName}</h2>
              <p className="text-xs font-medium text-slate-500 mt-0.5">+91 {profile.mobile}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 w-full pt-1">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="h-11 rounded-2xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shadow-primary/20 active:scale-95 transition-transform"
              >
                <Pencil className="w-3.5 h-3.5" /> {t('Edit Profile')}
              </button>
              <button
                type="button"
                onClick={() => setShowPasswordSheet(true)}
                className="h-11 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 active:scale-95 transition-transform"
              >
                <Lock className="w-3.5 h-3.5" /> {t('Set Password')}
              </button>
              <button
                type="button"
                onClick={handleAppShare}
                className="h-11 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 active:scale-95 transition-transform"
              >
                <Share2 className="w-3.5 h-3.5" /> {t('Share App')}
              </button>
              <button
                type="button"
                onClick={() => setShowSupportSheet(true)}
                className="h-11 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 active:scale-95 transition-transform"
              >
                <Headset className="w-3.5 h-3.5" /> {t('Help & Support')}
              </button>
            </div>
          </section>

          {/* Personal & Health List Tiles */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
            <div className="px-5 py-3.5 bg-primary text-white flex items-center gap-2">
              <User className="w-4 h-4 text-white" />
              <h3 className="text-xs font-bold text-white">Personal &amp; Health Info</h3>
            </div>
            <AppListRow icon={User} label="Gender" value={profile.gender || 'Not set'} />
            <AppListRow icon={Calendar} label="Date of Birth" value={profile.dob ? formatDate(profile.dob) : 'Not set'} />
            <AppListRow icon={Droplets} label="Blood Group" value={bloodGroupName} highlight />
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

          {/* Address Card */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
            <div className="px-5 py-3.5 bg-success text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-white" />
              <h3 className="text-xs font-bold text-white">Saved Address</h3>
            </div>
            <AppListRow
              icon={MapPin}
              label="Location"
              value={[profile.address, profile.city, profile.district, profile.pincode, profile.state].filter(Boolean).join(', ') || 'Not set'}
            />
          </section>

          {/* Recent Bookings */}
          {bookings.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden divide-y divide-slate-100">
              <div className="px-5 py-3.5 bg-amber-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-white" />
                  <h3 className="text-xs font-bold text-white">My Booked Visits</h3>
                </div>
                <span className="text-[11px] font-bold text-white bg-white/20 px-2.5 py-0.5 rounded-full">{bookings.length}</span>
              </div>
              {bookings.slice(0, 5).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => navigate(`/profile/${b.caregiver_id}`)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <CalendarCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{b.booking_day} · {b.time_slot}</p>
                      <p className="text-[11px] text-slate-500 capitalize">{b.status}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </section>
          )}

          {/* Sign Out Button */}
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
                {profile.profile_photo ? (
                  <img src={profile.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-8 h-8 text-slate-300" />
                )}
              </div>
              <label className="absolute -bottom-1 -right-1 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center cursor-pointer shadow-md border-2 border-white">
                <Camera className="w-4 h-4" />
                <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
              </label>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Profile Photo</p>
              <p className="text-[11px] text-slate-500">Tap the camera icon to change your photo.</p>
            </div>
          </div>

          {/* Single-Column App Fields */}
          <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Title</label>
              <select
                value={String(profile.salutation_id ?? '')}
                onChange={e => setProfile({ ...profile, salutation_id: e.target.value })}
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              >
                <option value="">Select Title</option>
                {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">First Name</label>
              <input
                type="text"
                required
                value={profile.first_name || ''}
                onChange={e => setProfile({ ...profile, first_name: e.target.value })}
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Last Name</label>
              <input
                type="text"
                required
                value={profile.last_name || ''}
                onChange={e => setProfile({ ...profile, last_name: e.target.value })}
                className="w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-medium text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Gender</label>
              <div className="grid grid-cols-3 gap-2">
                {['Male', 'Female', 'Other'].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setProfile({ ...profile, gender: g })}
                    className={cn(
                      "h-11 rounded-2xl text-xs font-bold border transition-all",
                      profile.gender === g
                        ? "bg-primary text-white border-primary"
                        : "bg-slate-50 text-slate-600 border-slate-200"
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Date of Birth</label>
              <DatePicker
                value={profile.dob || ''}
                onChange={val => setProfile({ ...profile, dob: val })}
                className="h-12 rounded-2xl"
                placeholder="Select birth date"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Blood Group</label>
              <div className="flex flex-wrap gap-2">
                {bloodGroups.map(bg => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setProfile({ ...profile, blood_group_id: bg.id })}
                    className={cn(
                      "px-3.5 h-10 rounded-xl text-xs font-bold border transition-all",
                      String(profile.blood_group_id) === String(bg.id)
                        ? "bg-primary text-white border-primary"
                        : "bg-slate-50 text-slate-600 border-slate-200"
                    )}
                  >
                    {bg.name}
                  </button>
                ))}
              </div>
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
          </div>

          {/* Address Card */}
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
              <label className="block text-xs font-bold text-slate-700 mb-1.5">District &amp; State</label>
              <input
                type="text"
                readOnly
                value={[profile.district, profile.state].filter(Boolean).join(', ')}
                className="w-full h-12 bg-slate-100 border border-slate-200/70 rounded-2xl px-4 text-sm font-medium text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Full Address</label>
              <textarea
                rows={3}
                value={profile.address || ''}
                onChange={e => setProfile({ ...profile, address: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 resize-none"
              />
            </div>
          </div>

          <Button fullWidth type="submit" loading={saving} className="h-12 rounded-2xl text-sm font-bold shadow-md shadow-primary/20">
            <Check className="w-4 h-4 mr-1.5" /> Save Changes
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

      {/* Help & Support Bottom Sheet */}
      {showSupportSheet && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setShowSupportSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-8 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-slate-900">{t('Need help?')}</h3>
              <button
                type="button"
                onClick={() => setShowSupportSheet(false)}
                className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">{t('Talk to us — we will guide you')}</p>
            {supportDigits ? (
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`tel:${supportDigits}`}
                  className="h-12 rounded-2xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shadow-primary/20 active:scale-95 transition-transform"
                >
                  <Phone className="w-4 h-4" /> {t('Call Us')}
                </a>
                <a
                  href={`https://wa.me/${supportWa}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-12 rounded-2xl bg-success text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shadow-success/20 active:scale-95 transition-transform"
                >
                  <MessageCircle className="w-4 h-4" /> {t('WhatsApp')}
                </a>
              </div>
            ) : (
              <p className="text-xs font-medium text-slate-500">{t('Support contact is not configured yet.')}</p>
            )}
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
