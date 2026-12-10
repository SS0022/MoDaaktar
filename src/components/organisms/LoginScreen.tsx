import { useState, useRef, FormEvent, useEffect, KeyboardEvent, ClipboardEvent } from 'react';
import { auth } from '@/src/lib/firebase';
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from 'firebase/auth';
import { BrandAssetImage, Button } from '@/src/components/atoms/Components';
import {
  Phone, CheckCircle2, ArrowRight, ArrowLeft, Users, Stethoscope,
  AlertCircle, Lock, KeyRound, ShieldCheck, Eye, EyeOff,
  ChevronRight, MapPin, MessageCircle
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/src/lib/utils';
import { useOrg } from '@/src/contexts/OrgContext';
import { ToastBanner, ToastState } from '@/src/components/atoms/Toast';
import { useLang } from '@/src/i18n';
import { motion, AnimatePresence } from 'motion/react';

type ScreenView =
  | 'LOGIN'
  | 'FORGOT_PASSWORD'
  | 'REGISTRY_TYPE';

type LayoutVariant = 'mobile' | 'desktop';

const inputCls =
  "w-full h-12 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-primary focus:ring-2 focus:ring-primary/15 transition-colors placeholder:text-slate-400 placeholder:font-medium";
const labelCls = "block text-xs font-bold text-slate-600 mb-1.5";

/* ------------------------------------------------------------------ */
/*  Segmented 6-box OTP input — writes into the single `otp` string    */
/* ------------------------------------------------------------------ */
function OtpBoxes({
  value,
  onChange,
  boxCls,
}: {
  value: string;
  onChange: (v: string) => void;
  boxCls?: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  const focusBox = (i: number) => {
    const el = refs.current[Math.max(0, Math.min(5, i))];
    el?.focus();
    el?.select();
  };

  const handleDigit = (i: number, raw: string) => {
    const typed = raw.replace(/\D/g, '');
    if (!typed) return;
    let next: string;
    if (i < value.length) {
      // Editing an already-filled box: replace in place, keep the rest
      next = value.slice(0, i) + typed + value.slice(i + 1);
    } else {
      // Typing into / beyond the next empty box: append sequentially
      next = (value + typed).slice(0, 6);
    }
    next = next.slice(0, 6);
    onChange(next);
    focusBox(Math.min(next.length, 5));
  };

  const handleKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (i < value.length) {
        onChange(value.slice(0, i) + value.slice(i + 1));
        focusBox(i);
      } else {
        onChange(value.slice(0, -1));
        focusBox(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusBox(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusBox(i + 1);
    }
  };

  const handlePaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    const next = (value.slice(0, Math.min(i, value.length)) + pasted).slice(0, 6);
    onChange(next);
    focusBox(next.length >= 6 ? 5 : next.length);
  };

  return (
    <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit OTP input">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={digit}
          onChange={(e) => handleDigit(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          onFocus={(e) => e.target.select()}
          aria-label={`Digit ${i + 1}`}
          className={cn(
            "w-full h-12 rounded-2xl border text-center text-lg font-bold text-slate-800 outline-none transition-all",
            digit
              ? "border-primary bg-primary/5 text-primary"
              : "border-slate-200 bg-slate-50",
            "focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15",
            boxCls
          )}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Shared view-transition props                                       */
/* ------------------------------------------------------------------ */
const viewAnim = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.18, ease: 'easeOut' as const },
};

export default function LoginScreen() {
  const { settings } = useOrg();
  const { t, lang } = useLang();
  const [view, setView] = useState<ScreenView>('LOGIN');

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
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [testMode, setTestMode] = useState(false);
  const navigate = useNavigate();

  const orgName = settings?.org_name || 'MoDaaktar';

  useEffect(() => {
    if (settings?.test_mode) {
      setTestMode(true);
    }
  }, [settings]);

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

    // Profile incomplete: complete it on the dedicated public registration page.
    setToast({ message: t('Please complete your required profile details to continue.'), type: 'info' });
    navigate(loginJson.userType === 'BENEFICIARY' ? '/beneficiary/register' : '/caregiver/join');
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

  const onOTPVerify = async () => {
    const cleanOtp = otp.trim();
    if (cleanOtp.length !== 6) {
      setError(t('Please enter the 6-digit OTP.'));
      return;
    }

    setLoading(true);
    setError('');
    try {
      if (confirmationResult) {
        const credential = await confirmationResult.confirm(cleanOtp);
        // Proof of phone ownership: the Firebase ID token is verified
        // server-side before a session is issued.
        const idToken = await credential?.user?.getIdToken?.();

        let loginJson: any = null;
        try {
          const loginRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mobile: phoneNumber, id_token: idToken })
          });

          if (loginRes.status === 404) {
            // Not found in DB: no account yet — send to account creation
            setToast({ message: t('No account found for this number. Please create one.'), type: 'info' });
            goToView('REGISTRY_TYPE');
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

        // Verified but account not registered yet: send to account creation
        setToast({ message: t('No account found for this number. Please create one.'), type: 'info' });
        goToView('REGISTRY_TYPE');
      }
    } catch (err: any) {
      console.error(err);
      setError(t('Invalid OTP. Please check the code and try again.'));
    } finally {
      setLoading(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /*  Shared presentation helpers                                      */
  /* ---------------------------------------------------------------- */

  const errorBanner = error ? (
    <div role="alert" className="p-3 bg-emergency/10 border border-emergency/25 rounded-xl flex items-start gap-2.5">
      <AlertCircle className="w-4 h-4 text-emergency shrink-0 mt-0.5" />
      <p className="text-emergency text-xs font-semibold leading-relaxed">{error}</p>
    </div>
  ) : null;

  const testModeBanner = testMode ? (
    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-center gap-2">
      <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
      <span className="text-2xs font-bold text-amber-800">{t('Test Mode Active · Use OTP:')}</span>
      <code className="px-1.5 py-0.5 bg-amber-100 rounded text-2xs font-mono font-bold text-amber-900">111111</code>
    </div>
  ) : null;

  const activeLoginLogo = lang === 'od'
    ? (settings?.login_logo_or || settings?.login_logo)
    : settings?.login_logo;

  const brandTile = (tileCls: string, iconCls: string) =>
    activeLoginLogo ? (
      <div className={cn('bg-white rounded-2xl border border-slate-200/70 shadow-xs flex items-center justify-center overflow-hidden', tileCls)}>
        <BrandAssetImage
          src={activeLoginLogo}
          alt={orgName}
          className="max-h-full max-w-full object-contain p-1.5"
        />
      </div>
    ) : (
      <div className={cn('rounded-2xl border flex items-center justify-center', tileCls, iconCls)}>
        <Phone className="w-1/2 h-1/2" />
      </div>
    );

  const modeSwitcher = (prefix: string) => (
    <div className="relative grid grid-cols-2 p-1 bg-slate-100 rounded-2xl" role="tablist">
      {([
        { mode: 'OTP' as const, label: t('Mobile OTP'), icon: Phone },
        { mode: 'PASSWORD' as const, label: t('Password Login'), icon: Lock },
      ]).map(({ mode, label, icon: Icon }) => {
        const active = loginMode === mode;
        return (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (mode === 'PASSWORD') setConfirmationResult(null);
              setLoginMode(mode);
              setError('');
            }}
            className={cn(
              "relative h-11 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors",
              active ? "text-primary" : "text-slate-500 hover:text-slate-700"
            )}
          >
            {active && (
              <motion.span
                layoutId={`${prefix}-login-mode-pill`}
                className="absolute inset-0 bg-white rounded-xl shadow-sm"
                transition={{ type: 'spring', duration: 0.25, bounce: 0.15 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              <Icon className="w-3.5 h-3.5" /> {label}
            </span>
          </button>
        );
      })}
    </div>
  );

  const backBar = (title: string, sticky: boolean) => (
    <div
      className={cn(
        "flex items-center gap-1.5",
        sticky && "sticky top-0 z-20 -mx-5 px-5 h-12 bg-white/95 backdrop-blur-sm border-b border-slate-100"
      )}
    >
      <button
        type="button"
        aria-label="Go back"
        onClick={() => goToView('LOGIN')}
        className="w-11 h-11 flex items-center justify-center -ml-2 rounded-xl hover:bg-slate-100 active:scale-95 transition-all"
      >
        <ArrowLeft className="w-5 h-5 text-slate-700" />
      </button>
      <h2 className="font-heading text-base font-bold text-slate-900 tracking-tight">{title}</h2>
    </div>
  );

  /* ---------------------------------------------------------------- */
  /*  LOGIN view body (shared between mobile sheet & desktop card)     */
  /* ---------------------------------------------------------------- */
  const renderLoginBody = (v: LayoutVariant) => (
    <div className="space-y-4">
      {v === 'mobile' ? (
        <div className="sm:hidden space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {brandTile('w-10 h-10 shrink-0', 'bg-primary text-white border-primary')}
              <span className="font-heading text-base font-bold text-slate-900 truncate">{orgName}</span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-bold shrink-0">
              Patients &amp; Caregivers
            </span>
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-slate-900 tracking-tight">
              {t('Sign in to continue')}
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {t('Use your mobile number or password.')}
            </p>
          </div>
        </div>
      ) : null}

      <div className={cn(v === 'mobile' ? 'hidden sm:block' : 'block', 'text-center space-y-2 pb-1')}>
        <div className="flex justify-center">
          {brandTile('w-12 h-12', 'bg-primary text-white border-primary shadow-sm')}
        </div>
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold">
            Patients &amp; Caregivers
          </span>
        </div>
        <h1 className="font-heading text-xl font-bold text-slate-900 tracking-tight">
          {t('Welcome to')} {orgName}
        </h1>
        <p className="text-xs text-slate-500 font-medium">
          {t('Sign in with OTP or your mobile, WhatsApp, or email & password.')}
        </p>
      </div>

      {modeSwitcher(v === 'mobile' ? 'm-login' : 'd-login')}

      {testModeBanner}
      {errorBanner}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={loginMode + (confirmationResult ? '-verify' : '-send')}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >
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
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder={t('Enter 10-digit mobile number')}
                      className={cn(inputCls, "pl-12")}
                    />
                  </div>
                </div>

                <Button
                  fullWidth
                  type="submit"
                  loading={loading}
                  className="h-12 text-sm font-bold rounded-2xl"
                >
                  {t('Send OTP')} <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onOTPVerify();
                }}
                className="space-y-4"
              >
                <div>
                  <label className={labelCls}>{t('Enter 6-Digit OTP')}</label>
                  <p className="text-2xs text-slate-500 mb-2.5">{t('Sent to')} +91 {phoneNumber}</p>
                  <OtpBoxes value={otp} onChange={setOtp} boxCls={v === 'desktop' ? 'h-14' : 'h-12'} />
                </div>

                <Button
                  fullWidth
                  type="submit"
                  loading={loading}
                  className="h-12 text-sm font-bold rounded-2xl bg-success hover:opacity-90 shadow-success/20"
                >
                  {t('Verify & Sign In')} <CheckCircle2 className="w-4 h-4 ml-1.5" />
                </Button>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => { setConfirmationResult(null); setOtp(''); setError(''); }}
                    className="min-h-[40px] inline-flex items-center px-2 -ml-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-primary hover:bg-slate-50 transition-colors"
                  >
                    {t('Change Number')}
                  </button>
                  <button
                    type="button"
                    disabled={resending || loading}
                    onClick={() => handleResendOtp('LOGIN')}
                    className="min-h-[40px] inline-flex items-center px-2 -mr-2 rounded-xl text-xs font-semibold text-primary hover:underline disabled:opacity-50 disabled:hover:no-underline disabled:cursor-not-allowed"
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
                  className={inputCls}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-600">{t('Password')}</label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotIdentifier(altIdentifier);
                      setForgotCodeSent(false);
                      setForgotHint('');
                      goToView('FORGOT_PASSWORD');
                    }}
                    className="min-h-[36px] inline-flex items-center px-2 -mr-2 rounded-lg text-xs font-bold text-primary hover:underline"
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
                    className={cn(inputCls, "pr-12")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAltPassword(!showAltPassword)}
                    aria-label={showAltPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600"
                  >
                    {showAltPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button fullWidth type="submit" loading={loading} className="h-12 text-sm font-bold rounded-2xl">
                {t('Sign In')} <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-slate-100" />
        </div>
        <div className="relative flex justify-center text-2xs font-semibold">
          <span className="bg-white px-3 text-slate-400">{t('New to')} {orgName}?</span>
        </div>
      </div>

      <Button
        fullWidth
        type="button"
        onClick={() => goToView('REGISTRY_TYPE')}
        className="h-12 text-sm font-bold rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 shadow-none hover:bg-slate-100"
      >
        {t('Create an Account')}
      </Button>
    </div>
  );

  /* ---------------------------------------------------------------- */
  /*  FORGOT PASSWORD view body                                        */
  /* ---------------------------------------------------------------- */
  const renderForgotBody = (v: LayoutVariant) => (
    <div className="space-y-5">
      {v === 'mobile' ? (
        backBar(t('Reset Password'), true)
      ) : (
        <button
          type="button"
          onClick={() => goToView('LOGIN')}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 -ml-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-primary hover:bg-slate-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> {t('Back to Sign In')}
        </button>
      )}

      {v === 'mobile' ? (
        <div className="flex items-start gap-3 pt-1">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <p className="text-xs text-slate-500 leading-relaxed pt-1">
            {forgotCodeSent ? forgotHint : t('Recover access using your registered mobile, WhatsApp, or email.')}
          </p>
        </div>
      ) : (
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <KeyRound className="w-5 h-5" />
          </div>
          <h2 className="font-heading text-xl font-bold text-slate-900">{t('Reset Password')}</h2>
          <p className="text-xs text-slate-500">
            {forgotCodeSent ? forgotHint : t('Recover access using your registered mobile, WhatsApp, or email.')}
          </p>
        </div>
      )}

      {testModeBanner}
      {errorBanner}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={forgotCodeSent ? 'reset' : 'identify'}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >
          {!forgotCodeSent ? (
            <form onSubmit={handleForgotSendCode} className="space-y-4">
              <div>
                <label className={labelCls}>{t('Registered Mobile, WhatsApp, or Email')}</label>
                <input
                  type="text"
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  placeholder={t('Enter mobile, WhatsApp, or email')}
                  className={inputCls}
                />
              </div>
              <Button fullWidth type="submit" loading={loading} className="h-12 text-sm font-bold rounded-xl">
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
                  className={cn(inputCls, "text-center text-base font-bold tracking-[0.4em]")}
                />
              </div>
              <div>
                <label className={labelCls}>{t('New Password')}</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('Minimum 6 characters')}
                  className={inputCls}
                />
              </div>
              <Button fullWidth type="submit" loading={loading} className="h-12 text-sm font-bold rounded-xl bg-success">
                {t('Save New Password')} <CheckCircle2 className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );

  /* ---------------------------------------------------------------- */
  /*  REGISTRY TYPE view body                                          */
  /* ---------------------------------------------------------------- */
  const renderRegistryBody = (v: LayoutVariant) => {
    const options = [
      {
        key: 'beneficiary',
        icon: Users,
        tile: 'bg-primary/10 text-primary',
        hoverBorder: 'hover:border-primary',
        title: t('Beneficiary'),
        desc: t('For patients & families looking for doctors, clinics, and care.'),
        onClick: () => navigate('/beneficiary/register'),
      },
      {
        key: 'caregiver',
        icon: Stethoscope,
        tile: 'bg-success/10 text-success',
        hoverBorder: 'hover:border-success',
        title: t('Caregiver / Provider'),
        desc: t('For doctors, nurses, clinics, labs, pharmacies & ambulances.'),
        onClick: () => navigate('/caregiver/join'),
      },
    ];

    if (v === 'mobile') {
      return (
        <div className="space-y-4">
          {backBar(t('Create Account'), true)}
          <p className="text-xs text-slate-500 pt-1">
            {t('Choose how you want to use')} {orgName}
          </p>
          <div className="space-y-3">
            {options.map(({ key, icon: Icon, tile, title, desc, onClick }) => (
              <button
                key={key}
                type="button"
                onClick={onClick}
                className="group w-full min-h-20 p-4 bg-slate-50 border border-slate-100 rounded-2xl flex items-center gap-4 text-left active:scale-[0.99] hover:bg-white hover:border-primary/40 hover:shadow-sm transition-all"
              >
                <div className={cn('w-12 h-12 rounded-2xl flex items-center justify-center shrink-0', tile)}>
                  <Icon className="w-5.5 h-5.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-slate-900">{title}</div>
                  <p className="text-2xs text-slate-500 leading-relaxed mt-0.5">{desc}</p>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-primary transition-colors shrink-0" />
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => goToView('LOGIN')}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 -ml-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-primary hover:bg-slate-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> {t('Back to Login')}
        </button>
        <div className="text-center space-y-1">
          <h2 className="font-heading text-2xl font-bold text-slate-900 tracking-tight">{t('Create Account')}</h2>
          <p className="text-xs text-slate-500 font-medium">{t('Choose how you want to use')} {orgName}</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {options.map(({ key, icon: Icon, tile, hoverBorder, title, desc, onClick }) => (
            <button
              key={key}
              type="button"
              onClick={onClick}
              className={cn(
                "group text-left p-6 bg-white border border-slate-200/80 rounded-3xl shadow-xs transition-all duration-200 hover:shadow-xl hover:-translate-y-1",
                hoverBorder
              )}
            >
              <div className={cn('w-12 h-12 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-105 transition-transform', tile)}>
                <Icon className="w-5.5 h-5.5" />
              </div>
              <div className="font-heading text-base font-bold text-slate-900 mb-1">{title}</div>
              <p className="text-xs text-slate-500 leading-relaxed">{desc}</p>
            </button>
          ))}
        </div>
      </div>
    );
  };

  /* ---------------------------------------------------------------- */
  /*  Layout: Option A — Minimal Native App Auth (no Home button)       */
  /* ---------------------------------------------------------------- */
  return (
    <div className="min-h-screen bg-white sm:bg-gradient-to-br sm:from-[#F8FAFC] sm:via-white sm:to-[#EEF4FB] flex flex-col sm:items-center sm:justify-center sm:p-6">
      <div id="recaptcha-container"></div>

      <div
        className={cn(
          "w-full bg-white flex-1 sm:flex-initial px-5 pt-6 pb-8 sm:p-8 sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-xl transition-all",
          view === 'REGISTRY_TYPE' ? "sm:max-w-xl" : "sm:max-w-md"
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={view} {...viewAnim}>
            <div className="sm:hidden">
              {view === 'LOGIN' && renderLoginBody('mobile')}
              {view === 'FORGOT_PASSWORD' && renderForgotBody('mobile')}
              {view === 'REGISTRY_TYPE' && renderRegistryBody('mobile')}
            </div>
            <div className="hidden sm:block">
              {view === 'LOGIN' && renderLoginBody('desktop')}
              {view === 'FORGOT_PASSWORD' && renderForgotBody('desktop')}
              {view === 'REGISTRY_TYPE' && renderRegistryBody('desktop')}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
