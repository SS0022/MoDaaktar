import { ReactNode, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, MapPin, User, Headset, WifiOff, Bell, X, Info, AlertTriangle, Zap, Share2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/src/lib/utils';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { useOrg } from '@/src/contexts/OrgContext';
import { Share } from '@capacitor/share';

interface AppLayoutProps {
  children: ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const isOnline = useOnlineStatus();
  const { settings } = useOrg();
  const isHome = location.pathname === '/home';
  const isAdmin = location.pathname.startsWith('/admin');
  const isAuthPage = location.pathname === '/login' || location.pathname === '/';

  const userType = localStorage.getItem('user_type');
  const profilePath = userType === 'CAREGIVER' ? '/caregiver/profile' : '/beneficiary/profile';

  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifSheet, setShowNotifSheet] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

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
      });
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

  const handleAppShare = async () => {
    try {
      await Share.share({
        title: settings?.org_name || 'MoDaaktar',
        text: `Download ${settings?.org_name || 'MoDaaktar'} - Odisha's trusted discovery platform for verified healthcare care providers.`,
        url: window.location.origin,
        dialogTitle: 'Share App',
      });
    } catch (e) {
      if (navigator.share) {
        navigator.share({
          title: settings?.org_name || 'MoDaaktar',
          url: window.location.origin
        }).catch(err => console.error(err));
      }
    }
  };

  return (
    <div className={cn(
      "min-h-screen flex flex-col mx-auto bg-white relative overflow-hidden transition-all duration-500",
      isAdmin ? "max-w-none w-full" : "max-w-md shadow-2xl ring-1 ring-black/5"
    )}>
      {/* Offline Indicator */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-slate-900 text-white px-4 py-2 flex items-center justify-center gap-2 z-[60] relative"
          >
            <WifiOff className="w-3 h-3 text-red-400" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">Offline Mode • Directory Cached</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      {!isAuthPage && !isAdmin && (
        <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-100 px-6 py-5 flex items-center justify-between">
          <Link to="/home" className="flex items-center gap-3">
            {settings?.mobile_logo ? (
              <img 
                src={settings.mobile_logo} 
                alt="Logo" 
                className="w-10 h-10 object-contain" 
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                <span className="text-white text-xl font-black italic">M</span>
              </div>
            )}
            <div className="flex flex-col">
              <h1 className="font-black text-2xl tracking-tighter text-primary italic leading-none">{settings?.org_name || 'MoDaaktar'}</h1>
              <p className="text-[8px] font-extrabold text-slate-400 uppercase tracking-widest mt-1">Healthcare Portal</p>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => {
                setShowNotifSheet(true);
                markAllRead();
              }}
              className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl transition-all hover:bg-slate-100 relative group"
            >
              <Bell className="w-5 h-5 text-slate-600 group-hover:text-primary transition-colors" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-emergency text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white animate-bounce">
                  {unreadCount}
                </span>
              )}
            </button>
            <button 
              onClick={handleAppShare}
              className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl transition-all hover:bg-slate-100 group"
            >
              <Share2 className="w-5 h-5 text-slate-600 group-hover:text-primary transition-colors" />
            </button>
            <a 
              href={`https://wa.me/${settings?.support_number?.replace(/[^0-9]/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2.5 bg-success/5 border border-success/10 rounded-xl transition-all hover:bg-success/10 group" 
              id="support-link"
            >
              <Headset className="w-5 h-5 text-success group-hover:scale-110 transition-transform" />
            </a>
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
                        <h3 className="font-black text-slate-900 uppercase tracking-tight italic">Notifications</h3>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Global Broadcasts</p>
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
                       <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest italic">All systems clear. No records found.</p>
                    </div>
                  )}
               </div>

               <div className="p-6 border-t border-slate-100 bg-slate-50/30">
                  <p className="text-[8px] font-black text-center text-slate-400 uppercase tracking-[0.3em]">Encrypted Transmission • Distributed Network</p>
               </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className={cn("flex-1 overflow-y-auto bg-slate-50/50", !isAuthPage && "pb-24")}>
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

      {/* Sticky Bottom Navigation (Mobile) */}
      {!isAuthPage && !isAdmin && (
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white/95 backdrop-blur-xl border-t border-slate-100 px-6 py-3 flex items-center justify-around z-50 shadow-[0_-10px_30px_rgba(0,0,0,0.05)]">
          <Link 
            to="/home" 
            className={cn(
              "flex flex-col items-center gap-1 group transition-all duration-300",
              isHome ? "scale-110" : "opacity-60 hover:opacity-100"
            )}
          >
            <div className={cn(
              "p-2 rounded-xl transition-all",
              isHome ? "bg-primary/10 text-primary" : "text-slate-400 group-hover:bg-slate-50"
            )}>
              <Search className="w-5 h-5" />
            </div>
            <span className={cn(
              "text-[9px] font-black uppercase tracking-widest",
              isHome ? "text-primary" : "text-slate-400"
            )}>Explore</span>
          </Link>

          <Link 
            to="/nearby" 
            className={cn(
              "flex flex-col items-center gap-1 group transition-all duration-300",
              location.pathname === '/nearby' ? "scale-110" : "opacity-60 hover:opacity-100"
            )}
          >
            <div className={cn(
              "p-2 rounded-xl transition-all",
              location.pathname === '/nearby' ? "bg-primary/10 text-primary" : "text-slate-400 group-hover:bg-slate-50"
            )}>
              <MapPin className="w-5 h-5" />
            </div>
            <span className={cn(
              "text-[9px] font-black uppercase tracking-widest",
              location.pathname === '/nearby' ? "text-primary" : "text-slate-400"
            )}>Near By</span>
          </Link>

          <Link 
            to={profilePath} 
            className={cn(
              "flex flex-col items-center gap-1 group transition-all duration-300",
              location.pathname === profilePath ? "scale-110" : "opacity-60 hover:opacity-100"
            )}
          >
            <div className={cn(
              "p-2 rounded-xl transition-all",
              location.pathname === profilePath ? "bg-primary/10 text-primary" : "text-slate-400 group-hover:bg-slate-50"
            )}>
              <User className="w-5 h-5" />
            </div>
            <span className={cn(
              "text-[9px] font-black uppercase tracking-widest",
              location.pathname === profilePath ? "text-primary" : "text-slate-400"
            )}>Profile</span>
          </Link>
        </nav>
      )}
    </div>
  );
}
