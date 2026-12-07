import { ReactNode, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Home, Compass, MapPin, User, WifiOff, Bell, X, Info, AlertTriangle, Zap, CalendarCheck, Wifi, RefreshCw } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/src/lib/utils';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { useOrg } from '@/src/contexts/OrgContext';
import { useLang } from '@/src/i18n';
import { BrandAssetImage } from '@/src/components/atoms/Components';

interface AppLayoutProps {
  children: ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const isOnline = useOnlineStatus();
  const { settings } = useOrg();
  const { t, lang, toggleLang } = useLang();
  const isHome = location.pathname === '/home';
  const isAdmin = location.pathname.startsWith('/admin');
  const isAuthPage = location.pathname === '/login' || location.pathname === '/';

  const userType = localStorage.getItem('user_type');
  const profilePath = userType === 'CAREGIVER' ? '/caregiver/profile' : '/beneficiary/profile';

  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifSheet, setShowNotifSheet] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Back-online confirmation toast: shows briefly when internet is restored
  const [backOnline, setBackOnline] = useState(false);
  const prevOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (!prevOnlineRef.current && isOnline) {
      setBackOnline(true);
      const timer = setTimeout(() => setBackOnline(false), 3500);
      prevOnlineRef.current = isOnline;
      return () => clearTimeout(timer);
    }
    prevOnlineRef.current = isOnline;
  }, [isOnline]);

  const fetchNotifs = () => {
    if (isAuthPage || isAdmin) return;
    const ut = localStorage.getItem('user_type') || 'all';
    const uid = localStorage.getItem(ut === 'CAREGIVER' ? 'caregiver_id' : 'beneficiary_id');
    fetch(`/api/notifications?targetType=${ut.toLowerCase()}${uid ? `&userId=${uid}` : ''}`)
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success') {
          setNotifications(json.data);
          // Simple local storage read check
          const lastRead = localStorage.getItem('last_notif_read_time') || '0';
          const unread = json.data.filter((n: any) => new Date(n.created_at).getTime() > parseInt(lastRead)).length;
          setUnreadCount(unread);
        }
      })
      .catch(err => console.error('Failed to load notifications:', err));
  };

  // Heartbeat for online status and notifications
  useEffect(() => {
    if (isAuthPage || isAdmin) return;

    const ut = localStorage.getItem('user_type');
    const uid = localStorage.getItem(ut === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id');

    const sendHeartbeat = () => {
      if (uid && ut) {
        fetch('/api/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: uid, userType: ut })
        }).catch(err => console.error('Heartbeat failed:', err));
      }
      fetchNotifs();
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 60000);

    return () => clearInterval(interval);
  }, [isAuthPage, isAdmin]);

  const markAllRead = () => {
    localStorage.setItem('last_notif_read_time', Date.now().toString());
    setUnreadCount(0);
  };

  return (
    <div className={cn(
      "min-h-screen flex flex-col mx-auto bg-white relative overflow-x-clip transition-all duration-500",
      isAdmin ? "max-w-none w-full" : "max-w-md shadow-2xl ring-1 ring-black/5 front-app-shell"
    )}>
      {/* Offline / Back-online Banner */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-red-600 text-white px-4 py-2.5 flex items-center gap-3 z-[60] relative"
          >
            <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <WifiOff className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black leading-tight">{t('No Internet Connection')}</p>
              <p className="text-[10px] font-semibold text-white/80 leading-snug">
                {t('Check your network — everything will refresh automatically once you are back online.')}
              </p>
            </div>
            <RefreshCw className="w-4 h-4 ml-auto shrink-0 animate-spin [animation-duration:2.5s] text-white/70" />
          </motion.div>
        )}
        {isOnline && backOnline && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-success text-white px-4 py-2.5 flex items-center gap-3 z-[60] relative"
          >
            <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black leading-tight">{t('Back online')}</p>
              <p className="text-[10px] font-semibold text-white/80 leading-snug">{t('Syncing the latest data…')}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      {!isAuthPage && !isAdmin && (
        <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/70 px-4 py-3 flex items-center justify-between">
          <Link to="/home" className="flex items-center gap-2.5 min-w-0">
            {settings?.mobile_logo ? (
              <BrandAssetImage
                src={settings.mobile_logo}
                alt={settings?.org_name || 'MoDaaktar'}
                className="w-9 h-9 object-contain rounded-xl shrink-0"
              />
            ) : (
              <div className="w-9 h-9 bg-primary rounded-xl flex items-center justify-center shadow-sm shadow-primary/20 shrink-0">
                <span className="text-white text-base font-bold">M</span>
              </div>
            )}
            <div className="flex flex-col min-w-0">
              <h1 className="font-heading font-bold text-lg tracking-tight text-slate-900 leading-tight truncate">
                {settings?.org_name || 'MoDaaktar'}
              </h1>
              <p className="text-[10px] font-semibold text-slate-500 leading-none truncate">
                {t('Trusted Care Near You')}
              </p>
            </div>
          </Link>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Switch language"
              className="h-11 px-3 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center transition-all hover:bg-primary/15 active:scale-95"
              id="lang-toggle"
            >
              <span className="text-xs font-bold text-primary">{lang === 'en' ? 'ଓଡ଼ିଆ' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNotifSheet(true);
                markAllRead();
              }}
              aria-label="Notifications"
              className="w-11 h-11 bg-slate-50 border border-slate-200/70 rounded-xl flex items-center justify-center transition-all hover:bg-slate-100 active:scale-95 relative"
            >
              <Bell className="w-4 h-4 text-slate-600" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-emergency text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>
      )}

      {/* Notification Sheet Overlay */}
      <AnimatePresence>
        {showNotifSheet && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowNotifSheet(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 h-full w-[85%] max-w-sm bg-white z-[110] shadow-2xl flex flex-col"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Bell className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 uppercase tracking-tight italic">{t('Notifications')}</h3>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{t('Global Broadcasts')}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowNotifSheet(false)}
                  className="p-2 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {notifications.length > 0 ? notifications.map((n) => (
                  <motion.div
                    key={n.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-5 rounded-2xl bg-white border border-slate-100 shadow-sm relative overflow-hidden group"
                  >
                    <div className={cn(
                      "absolute top-0 left-0 w-1 h-full",
                      n.type === 'alert' ? "bg-emergency" :
                        n.type === 'promotion' ? "bg-amber-400" :
                          "bg-primary"
                    )} />
                    <div className="flex items-start gap-4">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
                        n.type === 'alert' ? "bg-emergency/5 border-emergency/10 text-emergency" :
                          n.type === 'promotion' ? "bg-amber-50 border-amber-100 text-amber-500" :
                            "bg-primary/5 border-primary/10 text-primary"
                      )}>
                        {n.type === 'alert' ? <AlertTriangle className="w-5 h-5" /> :
                          n.type === 'promotion' ? <Zap className="w-5 h-5 fill-amber-500/20" /> :
                            <Info className="w-5 h-5" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h4 className="font-black text-slate-900 text-sm italic line-clamp-1">{n.title}</h4>
                          <span className="text-[8px] font-black text-slate-300 uppercase shrink-0">
                            {new Date(n.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-[12px] font-bold text-slate-500 leading-relaxed">{n.message}</p>
                      </div>
                    </div>
                  </motion.div>
                )) : (
                  <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                    <div className="w-16 h-16 bg-slate-50 rounded-3xl flex items-center justify-center opacity-30">
                      <Bell className="w-8 h-8 text-slate-300" />
                    </div>
                    <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest italic">{t('All systems clear. No records found.')}</p>
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-slate-100 bg-slate-50/30">
                <p className="text-[8px] font-black text-center text-slate-400 uppercase tracking-[0.3em]">{t('Encrypted Transmission • Distributed Network')}</p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className={cn("flex-1 bg-slate-50/50", !isAuthPage && "pb-24")}>
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Sticky Bottom Navigation (Android Material 3 Theme Dock) */}
      {!isAuthPage && !isAdmin && (
        <div className="fixed bottom-0 left-0 right-0 z-50 flex justify-center pointer-events-none">
          <nav
            aria-label="Main navigation"
            className="pointer-events-auto w-full max-w-md bg-white/95 backdrop-blur-xl border-t border-slate-200/80 px-2.5 pt-2 pb-safe shadow-[0_-6px_24px_rgba(15,23,42,0.08)]"
          >
            <div className="grid grid-cols-5 gap-1">
              {[
                { to: '/home', label: t('Home'), icon: Home, active: isHome },
                { to: '/nearby', label: t('Nearby'), icon: MapPin, active: location.pathname === '/nearby' },
                { to: '/listing', label: t('Explore'), icon: Compass, active: location.pathname.startsWith('/listing') },
                { to: '/my-bookings', label: t('Bookings'), icon: CalendarCheck, active: location.pathname === '/my-bookings' },
                { to: profilePath, label: t('My Profile'), icon: User, active: location.pathname === profilePath },
              ].map((tab) => {
                const IconComp = tab.icon;
                return (
                  <Link
                    key={tab.label}
                    to={tab.to}
                    aria-current={tab.active ? 'page' : undefined}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 min-h-[54px] py-1.5 px-1 rounded-2xl transition-all active:scale-95",
                      tab.active
                        ? "bg-primary text-white shadow-md shadow-primary/25"
                        : "text-slate-500 hover:bg-slate-100/80 hover:text-primary"
                    )}
                  >
                    <IconComp className={cn("w-5 h-5 shrink-0", tab.active ? "text-white" : "")} strokeWidth={tab.active ? 2.2 : 1.9} />
                    <span className="text-[11px] font-bold leading-none truncate max-w-full">
                      {tab.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
