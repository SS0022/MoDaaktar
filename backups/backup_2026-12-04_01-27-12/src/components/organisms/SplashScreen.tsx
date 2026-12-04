import { motion, AnimatePresence } from 'motion/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOrg } from '@/src/contexts/OrgContext';

export default function SplashScreen() {
  const navigate = useNavigate();
  const { settings, loading } = useOrg();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Safety timeout to catch hangs (10 seconds)
    const safetyTimer = setTimeout(() => {
      if (loading) {
        setError('Connection is slower than usual. Attempting to recover...');
      }
    }, 10000);

    return () => clearTimeout(safetyTimer);
  }, [loading]);

  useEffect(() => {
    // Only navigate after loading is complete and a reasonable delay
    if (!loading) {
      const timer = setTimeout(() => {
        try {
          const userType = localStorage.getItem('user_type');
          const userId = localStorage.getItem(userType === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id');

          if (userType && userId) {
            navigate('/home');
          } else {
            const adminToken = localStorage.getItem('admin_token');
            if (adminToken) navigate('/admin/verify');
            else navigate('/login');
          }
        } catch (e) {
          console.error("Navigation error:", e);
          navigate('/login');
        }
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [navigate, loading]);

  const forceLoad = () => {
    navigate('/login');
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-white">
      {/* Animated Subtle Gradient Background */}
      <motion.div 
        className="absolute inset-0 z-0"
        animate={{
          background: [
            "radial-gradient(circle at 20% 20%, #fff 0%, #f0f9ff 50%, #e0f2fe 100%)",
            "radial-gradient(circle at 80% 80%, #fff 0%, #f0f9ff 50%, #e0f2fe 100%)",
            "radial-gradient(circle at 20% 80%, #fff 0%, #f0f9ff 50%, #e0f2fe 100%)",
            "radial-gradient(circle at 20% 20%, #fff 0%, #f0f9ff 50%, #e0f2fe 100%)",
          ]
        }}
        transition={{
          duration: 15,
          repeat: Infinity,
          ease: "linear"
        }}
      />

      {/* Floating Decorative Orbs with Pulse */}
      <motion.div 
        animate={{ 
          y: [0, -40, 0],
          x: [0, 20, 0],
          scale: [1, 1.2, 1],
          opacity: [0.03, 0.08, 0.03]
        }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-1/4 -left-10 w-96 h-96 bg-primary rounded-full blur-[100px]"
      />
      <motion.div 
        animate={{ 
          y: [0, 30, 0],
          x: [0, -30, 0],
          scale: [1, 1.3, 1],
          opacity: [0.03, 0.08, 0.03]
        }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        className="absolute bottom-1/4 -right-10 w-[500px] h-[500px] bg-primary rounded-full blur-[120px]"
      />

      {/* Orbiting Particle */}
      <motion.div
        animate={{
          rotate: 360,
        }}
        transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
        className="absolute w-[400px] h-[400px] z-0 pointer-events-none"
      >
        <motion.div 
          animate={{ scale: [1, 1.5, 1] }} 
          transition={{ duration: 4, repeat: Infinity }}
          className="absolute top-0 left-1/2 w-4 h-4 bg-primary/20 blur-xl rounded-full" 
        />
      </motion.div>

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div 
            key="loader"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center z-10"
          >
            <motion.div 
              animate={{ 
                scale: [1, 1.2, 1],
                opacity: [0.3, 1, 0.3]
              }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
              className="w-12 h-12 flex items-center justify-center"
            >
              <div className="w-2 h-2 bg-primary rounded-full animate-ping" />
            </motion.div>
            
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-8 flex flex-col items-center gap-4"
              >
                <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest animate-pulse">{error}</span>
                <button 
                  onClick={forceLoad}
                  className="px-6 py-2 bg-slate-900 text-white rounded-full text-[10px] font-black uppercase tracking-widest shadow-xl shadow-black/10 hover:bg-black transition-all active:scale-95"
                >
                  Bypass Wait
                </button>
              </motion.div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="logo-content"
            className="flex flex-col items-center px-6 z-10"
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0, y: 40 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ 
                duration: 1.4, 
                ease: [0.19, 1, 0.22, 1], 
                delay: 0.2
              }}
              className="flex flex-col items-center w-full"
            >
              {settings?.splash_asset ? (
                <motion.div
                  animate={{ 
                    scale: [1, 1.03, 1], // Heartbeat pulse
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                  className="mb-14 relative"
                >
                  <img 
                    src={settings.splash_asset} 
                    alt="Logo" 
                    className="w-64 md:w-80 h-auto object-contain relative z-10" 
                  />
                  {/* Subtle Glow behind logo */}
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-primary/10 blur-2xl -z-10 rounded-full" />
                </motion.div>
              ) : (
                <motion.div 
                  animate={{ 
                    scale: [1, 1.1, 1],
                    rotate: [12, 10, 12]
                  }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  className="w-28 h-28 bg-primary rounded-[36px] flex items-center justify-center shadow-2xl shadow-primary/30 mb-14"
                >
                   <span className="text-white text-6xl font-black italic">M</span>
                </motion.div>
              )}
              
              <div className="text-center">
                <motion.h1 
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.8, duration: 1 }}
                  className="text-5xl md:text-6xl font-black tracking-tighter text-slate-900 italic mb-5"
                >
                  {settings?.org_name || 'MoDaaktar'}
                </motion.h1>
                
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: 80 }}
                  transition={{ delay: 1.4, duration: 1, ease: "circOut" }}
                  className="h-1.5 bg-primary mx-auto rounded-full mb-8" 
                />
                
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 1.8, duration: 1 }}
                  className="overflow-hidden"
                >
                  <motion.p 
                    initial={{ y: 20 }}
                    animate={{ y: 0 }}
                    transition={{ delay: 2, duration: 0.8 }}
                    className="text-[11px] md:text-[12px] font-black text-slate-400 uppercase tracking-[0.8em] translate-x-[0.4em]"
                  >
                    Defining Digital Care
                  </motion.p>
                </motion.div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.6 }}
        transition={{ delay: 2, duration: 2 }}
        className="absolute bottom-12 flex flex-col items-center gap-4 z-10"
      >
        <div className="h-4 w-[1px] bg-gradient-to-b from-primary/60 to-transparent" />
        <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.6em] whitespace-nowrap">
          Odisha's Digital Health Partner
        </span>
      </motion.div>
    </div>
  );
}
