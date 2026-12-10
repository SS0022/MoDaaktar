import { useState, useEffect, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Mail, Phone, Calendar, Droplets, MapPin, Pencil, X,
  LogOut, ShieldCheck, Lock, CalendarCheck, ChevronRight, MessageCircle,
  Share2, Headset
} from 'lucide-react';
import { Share } from '@capacitor/share';
import { useLang } from '@/src/i18n';
import { useOrg } from '@/src/contexts/OrgContext';
import { Button } from '@/src/components/atoms/Components';
import { cn, formatDate } from '@/src/lib/utils';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';
import { BeneficiaryForm } from '@/src/components/organisms/admin/BeneficiaryForm';
import BiometricSettingRow from '@/src/components/atoms/BiometricSettingRow';

export default function BeneficiaryProfile() {
  const navigate = useNavigate();
  const { t } = useLang();
  const { settings } = useOrg();
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  // Tiny local confirm dialog backing the admin form's destructive-action prompts.
  const [confirmState, setConfirmState] = useState<{ message: string; resolve: (v: boolean) => void } | null>(null);

  const [profile, setProfile] = useState<any>(null);
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);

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
        // Owner token lets the API scope profile + bookings to this user.
        const authToken = localStorage.getItem('auth_token') || '';
        const authHeaders = authToken ? { 'X-Auth-Token': authToken } : undefined;
        const [pRes, sRes, bRes, bkRes] = await Promise.all([
          fetch(`/api/beneficiaries/${beneficiaryId}`, { headers: authHeaders }),
          fetch('/api/salutations'),
          fetch('/api/blood-groups'),
          fetch(`/api/bookings?beneficiary_id=${beneficiaryId}`, { headers: authHeaders })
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
  }, [navigate, refreshKey]);

  const showAlert = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
  };

  const showConfirm = (message: string) =>
    new Promise<boolean>((resolve) => setConfirmState({ message, resolve }));

  const handleConfirmAnswer = (answer: boolean) => {
    setConfirmState((prev) => {
      prev?.resolve(answer);
      return null;
    });
  };

  const handleEditClose = () => {
    setIsEditing(false);
    setRefreshKey((k) => k + 1);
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
  const mobileDigits = String(profile.mobile ?? '').replace(/\D/g, '');
  const whatsappDigits = String(profile.whatsapp ?? '').replace(/\D/g, '');
  const waHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits}`
    : undefined;

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {!isEditing ? (
        <div className="p-4 space-y-4">
          {/* App Profile Hero Card */}
          <section className="bg-mesh-primary rounded-3xl border border-slate-200/70 shadow-xs p-5 flex flex-col gap-4 lg:flex-row lg:items-center">
            <div className="flex flex-col items-center text-center gap-3 lg:flex-row lg:items-center lg:gap-5 lg:text-left">
              <div className="relative shrink-0">
                <div className="w-24 h-24 rounded-full bg-white border-4 border-white shadow-md overflow-hidden flex items-center justify-center">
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

              <div className="min-w-0">
                <h2 className="font-heading text-xl font-bold text-slate-900">{fullName}</h2>
                <p className="text-2xs font-medium text-slate-500 mt-0.5">+91 {profile.mobile}</p>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 mt-2.5">
                  {mobileDigits ? (
                    <a
                      href={`tel:+91${mobileDigits}`}
                      className="inline-flex items-center gap-1 min-h-[36px] py-1.5 px-3 rounded-full bg-white/90 border border-slate-200/80 text-2xs font-bold text-slate-600 hover:border-primary/40 hover:text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      <Phone className="w-3 h-3" /> +91 {mobileDigits}
                    </a>
                  ) : null}
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 min-h-[36px] py-1.5 px-3 rounded-full bg-white/90 border border-slate-200/80 text-2xs font-bold text-slate-600 hover:border-success/40 hover:text-success transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-success/30"
                    >
                      <MessageCircle className="w-3 h-3" /> WhatsApp
                    </a>
                  ) : null}
                  {profile.email ? (
                    <a
                      href={`mailto:${profile.email}`}
                      className="inline-flex items-center gap-1 min-h-[36px] py-1.5 px-3 rounded-full bg-white/90 border border-slate-200/80 text-2xs font-bold text-slate-600 max-w-full truncate hover:border-primary/40 hover:text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      <Mail className="w-3 h-3 shrink-0" /> <span className="truncate">{profile.email}</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 lg:flex gap-2.5 w-full lg:w-auto lg:ml-auto pt-1 lg:pt-0">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="h-11 rounded-2xl bg-primary text-white text-2xs font-bold flex items-center justify-center gap-1.5 px-4 whitespace-nowrap shadow-sm shadow-primary/20 active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Pencil className="w-3.5 h-3.5" /> {t('Edit Profile')}
              </button>
              <button
                type="button"
                onClick={() => setShowPasswordSheet(true)}
                className="h-11 rounded-2xl bg-white text-slate-700 text-2xs font-bold flex items-center justify-center gap-1.5 px-4 whitespace-nowrap border border-slate-200/80 hover:border-primary/40 hover:text-primary active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <Lock className="w-3.5 h-3.5" /> {t('Set Password')}
              </button>
              <button
                type="button"
                onClick={handleAppShare}
                className="h-11 rounded-2xl bg-white text-slate-700 text-2xs font-bold flex items-center justify-center gap-1.5 px-4 whitespace-nowrap border border-slate-200/80 hover:border-primary/40 hover:text-primary active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <Share2 className="w-3.5 h-3.5" /> {t('Share App')}
              </button>
              <button
                type="button"
                onClick={() => setShowSupportSheet(true)}
                className="h-11 rounded-2xl bg-white text-slate-700 text-2xs font-bold flex items-center justify-center gap-1.5 px-4 whitespace-nowrap border border-slate-200/80 hover:border-primary/40 hover:text-primary active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <Headset className="w-3.5 h-3.5" /> {t('Help & Support')}
              </button>
            </div>
          </section>

          {/* Personal & Health List Tiles */}
          <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-primary/10 flex items-center gap-2 border-b border-slate-100">
              <User className="w-4 h-4 text-primary" />
              <h3 className="font-heading text-2xs font-bold text-primary uppercase tracking-wider">Personal &amp; Health Info</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2">
              <AppListRow icon={User} label="Gender" value={profile.gender || 'Not set'} />
              <AppListRow icon={Calendar} label="Date of Birth" value={profile.dob ? formatDate(profile.dob) : 'Not set'} />
              <AppListRow icon={Droplets} label="Blood Group" value={bloodGroupName} highlight />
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
            </div>
          </section>

          {/* Address & Recent Bookings — responsive two-up grid on desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Address Card */}
            <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-success/10 flex items-center gap-2 border-b border-slate-100">
                <MapPin className="w-4 h-4 text-success" />
                <h3 className="font-heading text-2xs font-bold text-success uppercase tracking-wider">Saved Address</h3>
              </div>
              <AppListRow
                icon={MapPin}
                label="Location"
                value={[profile.address, profile.city, profile.district, profile.pincode, profile.state].filter(Boolean).join(', ') || 'Not set'}
              />
            </section>

            {/* Recent Bookings */}
            {bookings.length > 0 && (
              <section className="bg-white rounded-3xl border border-slate-200/70 shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 bg-amber-600/10 flex items-center justify-between border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="w-4 h-4 text-amber-700" />
                    <h3 className="font-heading text-2xs font-bold text-amber-700 uppercase tracking-wider">My Booked Visits</h3>
                  </div>
                  <span className="text-2xs font-bold text-amber-700 bg-amber-600/15 px-2.5 py-0.5 rounded-full">{bookings.length}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {bookings.slice(0, 5).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => navigate(`/profile/${b.caregiver_id}`)}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <CalendarCheck className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{b.booking_day} · {b.time_slot}</p>
                          <p className="text-2xs text-slate-500 capitalize">{b.status}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* App Lock (biometric) — native app only */}
          <BiometricSettingRow />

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
        /* Edit mode: the admin's real beneficiary form, rendered as a single-page timeline */
        <BeneficiaryForm
          variant="timeline"
          footerOffsetClass="bottom-24 lg:bottom-0"
          editingId={Number(localStorage.getItem('beneficiary_id')) || null}
          onClose={handleEditClose}
          showAlert={showAlert}
          showConfirm={showConfirm}
        />
      )}

      {/* Confirm dialog for the edit form's destructive-action prompts */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[110] bg-slate-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => handleConfirmAnswer(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Confirm action"
            className="w-full max-w-sm bg-white rounded-t-3xl sm:rounded-2xl p-5 pb-7 space-y-4 shadow-2xl"
          >
            <p className="text-sm font-medium text-slate-700">{confirmState.message}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleConfirmAnswer(false)}
                className="h-11 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmAnswer(true)}
                className="h-11 rounded-xl bg-primary text-white text-xs font-bold active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Confirm
              </button>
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

      {/* Help & Support Bottom Sheet */}
      {showSupportSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('Need help?')}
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
                aria-label="Close"
                onClick={() => setShowSupportSheet(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200"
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
    <div className="px-5 py-3.5 flex items-center gap-3.5 border-t border-slate-100">
      <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-2xs font-medium text-slate-500">{label}</p>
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
