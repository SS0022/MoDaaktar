import { motion, AnimatePresence } from 'motion/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOrg } from '@/src/contexts/OrgContext';
import { useLang } from '@/src/i18n';
import { BrandAssetImage } from '@/src/components/atoms/Components';

export default function SplashScreen() {
  const navigate = useNavigate();
  const { settings, loading } = useOrg();
  const { t, lang } = useLang();
  const [error, setError] = useState<string | null>(null);
  const [exiting, setExiting] = useState(false);

  const primaryColor = settings?.brand_color || '#0B4D8F';
  const bodyColor = settings?.body_text_color || '#64748B';

  // Responsive check: only show splash screen on mobile & tablet (< 1024px)
  const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

  // Shared destination resolution: admin -> verify, logged-in -> home, else login.
  const resolveStartDestination = (): string => {
    try {
      const userType = localStorage.getItem('user_type');
      const userId = localStorage.getItem(userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id');

      if (userType && userId) {
        return '/home';
      }
      // Session rides the httpOnly cookie; localStorage keeps only the email marker.
      const adminEmail = localStorage.getItem('admin_email');
      if (adminEmail) return '/admin/verify';
      return '/login';
    } catch (e) {
      console.error("Navigation error:", e);
      return '/login';
    }
  };

  useEffect(() => {
    if (isDesktop) {
      navigate(resolveStartDestination(), { replace: true });
    }
  }, [isDesktop, navigate]);

  useEffect(() => {
    if (isDesktop) return;
    const safetyTimer = setTimeout(() => {
      if (loading) {
        setError(t('Taking longer than usual to connect. You can continue now.'));
      }
    }, 10000);

    return () => clearTimeout(safetyTimer);
  }, [loading, isDesktop, t]);

  useEffect(() => {
    if (isDesktop || loading) return;
    const exitTimer = setTimeout(() => setExiting(true), 1850);
    const navTimer = setTimeout(() => {
      navigate(resolveStartDestination(), { replace: true });
    }, 2200);
    return () => {
      clearTimeout(exitTimer);
      clearTimeout(navTimer);
    };
  }, [navigate, loading, isDesktop]);

  if (isDesktop) {
    return null;
  }

  const forceLoad = () => {
    navigate(resolveStartDestination(), { replace: true });
  };

  const splashLogo =
    settings?.splash_asset ||
    (lang === 'od' ? settings?.login_logo_or || settings?.login_logo : settings?.login_logo);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.35, ease: 'easeInOut' }}
      className="fixed inset-0 flex lg:hidden flex-col items-center justify-center overflow-hidden bg-white select-none"
    >
      {/* Subtle single ambient radial glow */}
      <motion.div
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: [0.95, 1.15, 0.95], opacity: [0.06, 0.11, 0.06] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        style={{ backgroundColor: primaryColor }}
        className="absolute w-72 h-72 sm:w-80 sm:h-80 rounded-full blur-[90px] pointer-events-none"
      />

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="loader"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col items-center z-10 px-6 text-center"
          >
            {settings?.preloader_icon ? (
              <BrandAssetImage
                src={settings.preloader_icon}
                alt="Loading"
                className="w-12 h-12 object-contain animate-pulse"
              />
            ) : (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                style={{ borderTopColor: primaryColor }}
                className="w-9 h-9 rounded-full border-2 border-slate-200"
              />
            )}

            {error && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-6 flex flex-col items-center gap-3"
              >
                <span className="text-xs font-medium text-amber-600">{error}</span>
                <button
                  onClick={forceLoad}
                  className="px-5 py-2 bg-primary text-white rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-transform"
                >
                  {t('Continue Now')}
                </button>
              </motion.div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="splash-motion"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="relative z-10 flex flex-col items-center justify-center px-8"
          >
            {/* Clean Floating Motion Logo (No boxy card) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.78, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 20, mass: 0.85 }}
              className="flex flex-col items-center"
            >
              {splashLogo ? (
                <motion.div
                  animate={{ y: [0, -5, 0] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
                  className="flex items-center justify-center"
                >
                  <BrandAssetImage
                    src={splashLogo}
                    alt={settings?.org_name || 'MoDaaktar'}
                    className="w-40 sm:w-48 max-h-40 sm:max-h-48 object-contain"
                  />
                </motion.div>
              ) : (
                <motion.div
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
                  style={{ backgroundColor: primaryColor }}
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl flex items-center justify-center shadow-lg shadow-primary/20"
                >
                  <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 text-white" fill="none" aria-hidden="true">
                    <motion.path
                      d="M32 52C32 52 10 38.5 10 22.5C10 15.6 15.4 10 22 10C26.2 10 29.8 12.2 32 15.5C34.2 12.2 37.8 10 42 10C48.6 10 54 15.6 54 22.5C54 38.5 32 52 32 52Z"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0, opacity: 0.4 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.85, ease: 'easeInOut', delay: 0.15 }}
                    />
                    <motion.path
                      d="M19 31H26L29.5 23.5L34.5 38.5L38.5 31H45"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.65, ease: 'easeOut', delay: 0.5 }}
                    />
                  </svg>
                </motion.div>
              )}

              {/* Minimal single-line tagline */}
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45, duration: 0.5, ease: 'easeOut' }}
                style={{ color: bodyColor }}
                className="mt-5 text-xs sm:text-sm font-medium tracking-wide text-center"
              >
                {t('Trusted Care Near You')}
              </motion.p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimal Motion Three-Dot Pulse at Bottom */}
      {!loading && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.4 }}
          className="absolute bottom-10 flex items-center gap-2 z-10"
        >
          {[0, 1, 2].map((dot) => (
            <motion.span
              key={dot}
              animate={{
                scale: [0.75, 1.25, 0.75],
                opacity: [0.35, 1, 0.35],
              }}
              transition={{
                duration: 1.0,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: dot * 0.18,
              }}
              style={{ backgroundColor: primaryColor }}
              className="w-2 h-2 rounded-full"
            />
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
