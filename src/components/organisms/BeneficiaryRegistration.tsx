/**
 * BeneficiaryRegistration — public beneficiary onboarding page.
 * App-style: sticky back bar with title under the header, then the admin's
 * real BeneficiaryForm in its bare 'timeline' variant (single-page vertical timeline).
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Phone } from 'lucide-react';
import { BrandAssetImage } from '@/src/components/atoms/Components';
import { useOrg } from '@/src/contexts/OrgContext';
import { useLang } from '@/src/i18n';
import { BeneficiaryForm } from '@/src/components/organisms/admin/BeneficiaryForm';
import { AdminDialog, AdminDialogState } from '@/src/components/organisms/admin/AdminDialog';
import { AdminToast, AdminToastState } from '@/src/components/organisms/admin/AdminToast';

export default function BeneficiaryRegistration() {
  const navigate = useNavigate();
  const { settings } = useOrg();
  const { lang } = useLang();
  const activeLoginLogo = lang === 'od'
    ? (settings?.login_logo_or || settings?.login_logo)
    : settings?.login_logo;
  const [dialog, setDialog] = useState<AdminDialogState>({ show: false, title: '', message: '', type: 'info' });
  const [toast, setToast] = useState<AdminToastState | null>(null);

  /** success/info → non-blocking toast; danger → blocking dialog */
  const showAlert = (title: string, message: string, type: 'success' | 'info' | 'danger' = 'info') => {
    if (type === 'danger') {
      setDialog({ show: true, title, message, type: 'danger' });
    } else {
      setToast({ message: title ? `${title}: ${message}` : message, type });
    }
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setDialog({ show: true, title, message, onConfirm, type: 'danger', showCancel: true });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Single Compact Sticky App Header (Approach A) */}
      <header className="bg-white/95 backdrop-blur-sm border-b border-slate-200/70 sticky top-0 z-40">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Go back"
              onClick={() => navigate(-1)}
              className="w-11 h-11 -ml-2 rounded-xl flex items-center justify-center hover:bg-slate-100 active:scale-95 transition-all shrink-0"
            >
              <ArrowLeft className="w-5 h-5 text-slate-700" />
            </button>
            {activeLoginLogo ? (
              <BrandAssetImage
                src={activeLoginLogo}
                alt={settings?.org_name || 'MoDaaktar'}
                className="h-8 w-auto object-contain hidden sm:block shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/15 hidden sm:flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4 text-primary" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-heading text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                Beneficiary Registration
              </h1>
              <p className="text-[11px] text-slate-500 font-medium hidden sm:block truncate">
                Complete 3 quick steps — sign in afterwards via OTP
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success/10 text-success text-[11px] font-bold">
              ✓ 3 Quick Steps
            </span>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="min-h-[44px] px-3.5 rounded-xl text-xs font-bold text-slate-600 hover:text-primary hover:bg-slate-100 transition-colors inline-flex items-center"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main className="px-3.5 py-4 sm:px-6 sm:py-6">
        <div className="max-w-3xl mx-auto">
          <BeneficiaryForm
            variant="timeline"
            bare
            editingId={null}
            onSaved={() => navigate('/login')}
            onClose={() => navigate('/login')}
            showAlert={showAlert}
            showConfirm={showConfirm}
          />
        </div>
      </main>

      <AdminDialog dialog={dialog} setDialog={setDialog} />
      <AdminToast toast={toast} setToast={setToast} />
    </div>
  );
}
