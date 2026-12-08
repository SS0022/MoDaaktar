import { ReactNode, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Home, Compass, MapPin, User, WifiOff, Bell, CalendarCheck, Wifi, RefreshCw } from 'lucide-react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { cn } from '@/src/lib/utils';
import { lockBodyScroll, unlockBodyScroll } from '@/src/lib/scrollLock';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { useOrg } from '@/src/contexts/OrgContext';
import { useLang } from '@/src/i18n';
import { BrandLogo } from '@/src/components/atoms/Components';
import { NotificationsDrawer } from '@/src/components/organisms/NotificationsDrawer';

interface AppLayoutProps {
  children: ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const isBackNavigation = navigationType === 'POP';
  const [isMobileOrTablet, setIsMobileOrTablet] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileOrTablet(e.matches);
    setIsMobileOrTablet(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (isMobileOrTablet && !isBackNavigation) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [location.pathname, isMobileOrTablet, isBackNavigation]);
  const isOnline = useOnlineStatus();
  const { settings } = useOrg();
  const { t, lang, toggleLang } = useLang();
  const isHome = location.pathname === '/home';
  const isAdmin = location.pathname.startsWith('/admin');
  const isAuthPage = location.pathname === '/login' || location.pathname === '/'
    || location.pathname === '/caregiver/join' || location.pathname === '/beneficiary/register';
  const isFullBleed = isAuthPage || isAdmin;

  const userType = localStorage.getItem('user_type');
  const profilePath = userType === 'CAREGIVER' ? '/caregiver/profile' : '/beneficiary/profile';

  const navTabs = [
    { to: '/home', label: t('Home'), icon: Home, active: isHome },
    { to: '/nearby', label: t('Nearby'), icon: MapPin, active: location.pathname === '/nearby' },
    { to: '/listing', label: t('Explore'), icon: Compass, active: location.pathname.startsWith('/listing') },
    { to: '/my-bookings', label: t('Bookings'), icon: CalendarCheck, active: location.pathname === '/my-bookings' },
    { to: profilePath, label: t('My Profile'), icon: User, active: location.pathname === profilePath },
  ];
  // Desktop nav shows only the plain tabs; the profile link lives in the right-side cluster.
  const desktopNavTabs = navTabs.filter((tab) => tab.to !== profilePath);
  const activeProfileTab = navTabs.find((tab) => tab.to === profilePath);

  // Faint bottom shadow on the header only after the page is scrolled
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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

  useEffect(() => {
    if (!showNotifSheet) return;
    lockBodyScroll();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowNotifSheet(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showNotifSheet]);

  return (
    <div className={cn(
      "min-h-screen flex flex-col w-full bg-slate-50 relative overflow-x-clip transition-all duration-500",
      !isFullBleed && "front-app-shell"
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
      {!isFullBleed && (
        <header className={cn(
          "sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-slate-200/70 transition-shadow duration-300",
          scrolled && "shadow-[0_4px_20px_rgba(15,23,42,0.08)]"
        )}>
          <div className="w-full max-w-[1440px] mx-auto px-4 py-3 lg:py-3.5 lg:px-8 flex items-center justify-between gap-4">
            <Link to="/home" className="flex items-center gap-2.5 min-w-0">
              <BrandLogo
                src={(lang === 'od' ? (settings?.mobile_logo_or || settings?.mobile_logo) : settings?.mobile_logo)}
                alt={settings?.org_name || 'MoDaaktar'}
                className="w-9 h-9 lg:w-10 lg:h-10 object-contain rounded-xl shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <h1 className="font-heading font-bold text-lg tracking-tight text-slate-900 leading-tight truncate">
                  {settings?.org_name || 'MoDaaktar'}
                </h1>
                <p className="text-[10px] font-semibold text-slate-500 leading-none truncate hidden lg:block">
                  {t('Trusted Care Near You')}
                </p>
              </div>
            </Link>

            {/* Desktop inline navigation */}
            <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
              {desktopNavTabs.map((tab) => {
                const IconComp = tab.icon;
                return (
                  <Link
                    key={tab.label}
                    to={tab.to}
                    aria-current={tab.active ? 'page' : undefined}
                    className={cn(
                      "relative flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-bold transition-colors active:scale-95",
                      tab.active
                        ? "text-primary"
                        : "text-slate-500 hover:bg-slate-100/80 hover:text-primary"
                    )}
                  >
                    {tab.active && (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        className="absolute inset-0 rounded-xl bg-primary/10 ring-1 ring-primary/15"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      />
                    )}
                    <IconComp className="relative w-4 h-4" strokeWidth={tab.active ? 2.2 : 1.9} />
                    <span className="relative">{tab.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Desktop-only profile button — distinct avatar-ish treatment */}
              {activeProfileTab && (
                <Link
                  to={activeProfileTab.to}
                  aria-current={activeProfileTab.active ? 'page' : undefined}
                  aria-label={activeProfileTab.label}
                  className={cn(
                    "hidden lg:flex items-center gap-2 h-11 pl-1.5 pr-3.5 rounded-xl border transition-all active:scale-95",
                    activeProfileTab.active
                      ? "bg-primary/5 border-primary/20 text-primary"
                      : "bg-white border-slate-200/70 text-slate-600 hover:border-primary/20 hover:bg-primary/5 hover:text-primary"
                  )}
                >
                  <span className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                    activeProfileTab.active ? "bg-primary text-white" : "bg-primary/10 text-primary"
                  )}>
                    <User className="w-4 h-4" strokeWidth={2} />
                  </span>
                  <span className="text-xs font-bold leading-none">{activeProfileTab.label}</span>
                </Link>
              )}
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
                aria-label={t('Notifications')}
                aria-expanded={showNotifSheet}
                aria-haspopup="dialog"
                className="w-11 h-11 bg-slate-50 border border-slate-200/70 rounded-xl flex items-center justify-center transition-all hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95 relative"
              >
                <Bell className="w-4 h-4 text-slate-600" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-emergency text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Notification Drawer */}
      <NotificationsDrawer
        open={showNotifSheet}
        onClose={() => setShowNotifSheet(false)}
        notifications={notifications}
        title={t('Notifications')}
        subtitle={t('Recent updates and alerts')}
        emptyTitle={t('All systems clear. No records found.')}
        emptySubtitle={t('New health updates and alerts will appear here.')}
        closeLabel={t('Close notifications')}
      />

      {/* Main Content */}
      <main className={cn(
        "flex-1 w-full overflow-x-clip",
        !isFullBleed && "max-w-[1440px] mx-auto pb-24 lg:pb-10"
      )}>
        {isMobileOrTablet ? (
          <AnimatePresence mode="wait" initial={false} custom={isBackNavigation}>
            <motion.div
              key={location.pathname}
              custom={isBackNavigation}
              variants={{
                enter: (back: boolean) => ({
                  x: back ? '-18%' : '24%',
                  opacity: 0.35,
                }),
                center: {
                  x: 0,
                  opacity: 1,
                },
                exit: (back: boolean) => ({
                  x: back ? '24%' : '-16%',
                  opacity: 0,
                }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        ) : (
          <div key={location.pathname}>{children}</div>
        )}
      </main>

      {/* Desktop Website Footer (1440px max-width) */}
      {!isFullBleed && (
        <footer className="hidden lg:block w-full bg-white border-t border-slate-200/70 mt-auto">
          <div className="max-w-[1440px] mx-auto px-8 py-6 flex items-center justify-between gap-6 text-xs text-slate-500">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo
                src={(lang === 'od' ? (settings?.mobile_logo_or || settings?.mobile_logo) : settings?.mobile_logo)}
                alt={settings?.org_name || 'MoDaaktar'}
                className="w-9 h-9 object-contain rounded-lg shrink-0"
              />
              <span className="font-heading font-bold text-slate-800">{settings?.org_name || 'MoDaaktar'}</span>
              <span className="text-slate-300">·</span>
              <span>{t('Trusted healthcare discovery across Odisha')}</span>
              <span className="text-slate-300">·</span>
              <a
                href="https://isolutionindia.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-primary transition-colors"
                title="iSolution India"
              >
                <span className="font-semibold">{t('Powered by')}:</span>
                <img src="/isolution-logo.svg" alt="iSolution India" className="h-5 w-auto" />
                <span className="font-semibold text-slate-700">iSolution India</span>
              </a>
            </div>
            <div className="flex items-center gap-6 font-semibold">
              <Link to="/home" className="hover:text-primary transition-colors">{t('Home')}</Link>
              <Link to="/nearby" className="hover:text-primary transition-colors">{t('Nearby')}</Link>
              <Link to="/listing" className="hover:text-primary transition-colors">{t('Explore')}</Link>
              <Link to="/my-bookings" className="hover:text-primary transition-colors">{t('Bookings')}</Link>
              <Link to="/caregiver/join" className="hover:text-primary transition-colors">{t('Join as Caregiver')}</Link>
              {userType ? (
                <Link to={profilePath} className="text-primary hover:underline">{t('My Profile')}</Link>
              ) : (
                <Link to="/login" className="text-primary hover:underline">{t('Sign In')}</Link>
              )}
            </div>
          </div>
        </footer>
      )}

      {/* Sticky Bottom Navigation (Android Material 3 Theme Dock) — mobile only */}
      {!isFullBleed && (
        <div className="fixed bottom-0 left-0 right-0 z-50 flex justify-center pointer-events-none lg:hidden">
          <nav
            aria-label="Main navigation"
            className="pointer-events-auto w-full bg-white/95 backdrop-blur-xl border-t border-slate-200/60 px-2.5 pt-2 pb-safe shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_-8px_28px_rgba(15,23,42,0.1)]"
          >
            <div className="grid grid-cols-5 gap-1">
              {navTabs.map((tab) => {
                const IconComp = tab.icon;
                return (
                  <Link
                    key={tab.label}
                    to={tab.to}
                    aria-current={tab.active ? 'page' : undefined}
                    className={cn(
                      "relative flex flex-col items-center justify-center gap-1 min-h-[54px] py-1.5 px-1 rounded-2xl transition-all active:scale-95",
                      tab.active ? "text-primary" : "text-slate-400 hover:text-primary"
                    )}
                  >
                    {tab.active && (
                      <motion.span
                        layoutId="mobile-dock-pill"
                        className="absolute inset-0 rounded-2xl bg-primary/10"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                    <motion.span
                      animate={{ scale: tab.active ? 1.12 : 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                      className="relative"
                    >
                      <IconComp className="w-5 h-5 shrink-0" strokeWidth={tab.active ? 2.3 : 1.9} />
                    </motion.span>
                    <span className={cn(
                      "relative text-[11px] font-bold leading-none truncate max-w-full",
                      tab.active ? "text-primary" : "text-slate-400"
                    )}>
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
