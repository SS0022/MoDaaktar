import { motion, AnimatePresence } from 'motion/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOrg } from '@/src/contexts/OrgContext';
import { useLang } from '@/src/i18n';
import { BrandAssetImage } from '@/src/components/atoms/Components';

export default function SplashScreen() {
  const navigate = useNavigate();
  const { settings, loading } = useOrg();
  const { t } = useLang();
  const [error, setError] = useState<string | null>(null);

  const primaryColor = settings?.brand_color || '#0B4D8F';
  const accentColor = settings?.accent_color || '#7AAF34';
  const headingColor = settings?.heading_text_color || '#0F172A';
  const bodyColor = settings?.body_text_color || '#475569';

  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      if (loading) {
        setError(t('Taking longer than usual to connect. You can continue now.'));
      }
    }, 10000);

    return () => clearTimeout(safetyTimer);
  }, [loading]);

  // Shared destination resolution: admin -> verify, logged-in -> home, else login.
  const resolveStartDestination = (): string => {
    try {
      const userType = localStorage.getItem('user_type');
      const userId = localStorage.getItem(userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id');

      if (userType && userId) {
        return '/home';
      }
      const adminToken = localStorage.getItem('admin_token');
      if (adminToken) return '/admin/verify';
      return '/login';
    } catch (e) {
      console.error("Navigation error:", e);
      return '/login';
    }
  };

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => {
        navigate(resolveStartDestination());
      }, 3200);
      return () => clearTimeout(timer);
    }
  }, [navigate, loading]);

  const forceLoad = () => {
    navigate(resolveStartDestination());
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-slate-50 select-none">
      {/* Theme-Aware Ambient Background */}
      <div className="absolute inset-0 bg-mesh-primary opacity-80 pointer-events-none" />
      <motion.div
        animate={{
          scale: [1, 1.12, 1],
          opacity: [0.08, 0.14, 0.08],
        }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        style={{ backgroundColor: primaryColor }}
        className="absolute w-[380px] h-[380px] rounded-full blur-[110px] pointer-events-none"
      />

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="loader"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.3 }}
            className="flex flex-col items-center z-10 px-6 text-center"
          >
            <div className="relative w-14 h-14 flex items-center justify-center">
              {settings?.preloader_icon ? (
                <>
                  <motion.span
                    animate={{ scale: [1, 1.75], opacity: [0.45, 0] }}
                    transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                    className="absolute inset-0 rounded-full border-2 border-primary/40"
                  />
                  <BrandAssetImage
                    src={settings.preloader_icon}
                    alt="Loading"
                    className="w-11 h-11 object-contain relative z-10 animate-pulse"
                  />
                </>
              ) : (
                <>
                  <motion.span
                    animate={{ scale: [1, 1.75], opacity: [0.45, 0] }}
                    transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                    className="absolute inset-0 rounded-full border-2 border-primary/40"
                  />
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1.0, repeat: Infinity, ease: 'linear' }}
                    className="w-9 h-9 rounded-full border-2 border-primary/20 border-t-primary"
                  />
                </>
              )}
            </div>

            <p className="mt-4 text-sm font-medium" style={{ color: bodyColor }}>
              {t('Preparing your care experience...')}
            </p>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-6 flex flex-col items-center gap-3"
              >
                <span className="text-xs font-semibold text-amber-600">
                  {error}
                </span>
                <button
                  onClick={forceLoad}
                  className="px-6 py-2.5 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:opacity-95 transition-all active:scale-95"
                >
                  {t('Continue Now')}
                </button>
              </motion.div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="logo-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center px-6 z-10 w-full max-w-md"
          >
            {/* Logo Stage with Concentric Pulse Rings */}
            <div className="relative flex items-center justify-center mb-8">
              {[0, 1].map((ring) => (
                <motion.div
                  key={ring}
                  initial={{ scale: 0.78, opacity: 0 }}
                  animate={{
                    scale: [0.9, 1.42],
                    opacity: [0.24, 0],
                  }}
                  transition={{
                    duration: 2.6,
                    repeat: Infinity,
                    ease: 'easeOut',
                    delay: 0.45 + ring * 1.1,
                  }}
                  style={{ borderColor: primaryColor }}
                  className="absolute w-36 h-36 md:w-44 md:h-44 rounded-full border pointer-events-none opacity-25"
                />
              ))}

              {/* Logo Entrance + Gentle Heartbeat */}
              <motion.div
                initial={{ scale: 0.76, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{
                  duration: 0.8,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="relative z-10 flex flex-col items-center"
              >
                {settings?.splash_asset ? (
                  <motion.div
                    animate={{ scale: [1, 1.03, 1] }}
                    transition={{
                      duration: 2.6,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: 0.85,
                    }}
                    className="relative overflow-hidden bg-white border border-slate-200/70 rounded-3xl p-5 shadow-xl shadow-slate-200/60"
                  >
                    <BrandAssetImage
                      src={settings.splash_asset}
                      alt={settings?.org_name || 'MoDaaktar'}
                      className="w-44 md:w-56 max-h-44 object-contain relative z-10"
                    />

                    {/* Diagonal Light Sheen Sweep */}
                    <motion.div
                      initial={{ x: '-140%' }}
                      animate={{ x: '240%' }}
                      transition={{
                        duration: 1.05,
                        delay: 0.9,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/55 to-transparent z-20"
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    animate={{ scale: [1, 1.04, 1] }}
                    transition={{
                      duration: 2.6,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: 0.85,
                    }}
                    className="relative w-24 h-24 md:w-28 md:h-28 bg-primary rounded-3xl flex items-center justify-center shadow-2xl shadow-primary/25 overflow-hidden"
                  >
                    <svg
                      viewBox="0 0 64 64"
                      className="w-14 h-14 md:w-16 md:h-16 text-white"
                      fill="none"
                      aria-hidden="true"
                    >
                      <motion.path
                        d="M32 52C32 52 10 38.5 10 22.5C10 15.6 15.4 10 22 10C26.2 10 29.8 12.2 32 15.5C34.2 12.2 37.8 10 42 10C48.6 10 54 15.6 54 22.5C54 38.5 32 52 32 52Z"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0, opacity: 0.4 }}
                        animate={{ pathLength: 1, opacity: 1 }}
                        transition={{ duration: 0.95, ease: 'easeInOut', delay: 0.2 }}
                      />
                      <motion.path
                        d="M19 31H26L29.5 23.5L34.5 38.5L38.5 31H45"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 1, opacity: 1 }}
                        transition={{ duration: 0.75, ease: 'easeOut', delay: 0.65 }}
                      />
                    </svg>

                    <motion.div
                      initial={{ x: '-140%' }}
                      animate={{ x: '240%' }}
                      transition={{
                        duration: 1.0,
                        delay: 1.05,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    />
                  </motion.div>
                )}

                {/* Soft Ground Shadow */}
                <motion.div
                  animate={{ scale: [0.95, 1.05, 0.95], opacity: [0.16, 0.28, 0.16] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: 0.85 }}
                  style={{ backgroundColor: primaryColor }}
                  className="mx-auto mt-3 h-2.5 w-28 blur-lg rounded-full"
                />
              </motion.div>
            </div>

            {/* Simple, Meaningful, Readable Brand Text */}
            <div className="text-center space-y-3">
              <div className="overflow-hidden">
                <motion.h1
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.5, duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  style={{ color: headingColor }}
                  className="font-heading text-3xl md:text-4xl font-bold tracking-tight"
                >
                  {settings?.org_name || 'MoDaaktar'}
                </motion.h1>
              </div>

              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ delay: 0.8, duration: 0.55, ease: 'easeOut' }}
                style={{ backgroundColor: accentColor }}
                className="h-1 w-14 mx-auto rounded-full origin-center"
              />

              <div className="overflow-hidden">
                <motion.p
                  initial={{ y: 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 1.0, duration: 0.55, ease: 'easeOut' }}
                  style={{ color: bodyColor }}
                  className="text-sm md:text-base font-medium leading-relaxed"
                >
                  {t('Find trusted doctors, clinics & care near you')}
                </motion.p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Progress & Meaningful Footer */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.75, duration: 0.6 }}
        className="absolute bottom-10 flex flex-col items-center gap-3 z-10 px-6 text-center"
      >
        {!loading && (
          <div className="w-36 h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 3.0, ease: [0.22, 1, 0.36, 1] }}
              className="h-full bg-primary rounded-full"
            />
          </div>
        )}
        <span className="text-xs font-medium" style={{ color: bodyColor }}>
          {t('Connecting you to healthcare across Odisha')}
        </span>
      </motion.div>
    </div>
  );
}
