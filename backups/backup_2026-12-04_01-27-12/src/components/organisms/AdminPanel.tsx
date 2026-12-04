import { 
  ShieldCheck, UserCheck, Eye, Trash2, LogOut, MapPin, Search, Menu, 
  ArrowRight, Settings, Mail, FileText, Database, Bell, UserCircle, 
  Droplets, Users, GraduationCap, Stethoscope, Activity, ClipboardList,
  ChevronRight, ChevronDown, X, Pencil, ChevronUp, Power, ToggleRight, ToggleLeft, Link2,
  UserPlus, Phone, Smartphone, Building2, Hospital, HardDrive, RotateCcw, Archive, Plus, Zap, HeartPulse, Syringe, Pill, Microscope, Skull, CheckCircle, AlertCircle, Save, Ambulance,
  ShieldAlert, CheckCircle2, CircleDashed, EyeOff,
  AtSign, Server, History, Lock, Map, Calendar, AlertTriangle, Info, Download, Upload, LayoutGrid, CheckSquare, Truck, Image as ImageIcon, Sparkles, ExternalLink
} from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { MOCK_CAREGIVERS } from '@/src/constants';
import { Badge } from '@/src/components/atoms/Components';
import { useState, useEffect, useMemo, FormEvent, FC, ChangeEvent, useRef } from 'react';
import { cn, formatDate } from '@/src/lib/utils';
import { useNavigate } from 'react-router-dom';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { motion, AnimatePresence } from 'motion/react';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { SmartAIAssistant } from '@/src/components/molecules/SmartAIAssistant';
import { useOrg } from '@/src/contexts/OrgContext';

const EXPERIENCE_OPTIONS = [
  "Below 1 year",
  "1+ years",
  "2+ years",
  "5+ years",
  "10+ years",
  "15+ years",
  "20+ years"
];

interface MenuItem {
  id: string;
  label: string;
  icon: any;
  subItems?: MenuItem[];
}

export default function AdminPanel() {
  const { settings } = useOrg();
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'error' | 'not_configured'>('checking');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
  const [dropdownNotifications, setDropdownNotifications] = useState<any[]>([]);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);

  const [dialog, setDialog] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm?: () => void;
    type: 'danger' | 'info' | 'success';
    showCancel?: boolean;
  }>({
    show: false,
    title: '',
    message: '',
    type: 'info',
    showCancel: true
  });

  const showConfirm = (title: string, message: string, onConfirm: () => void, type: 'danger' | 'info' = 'danger') => {
    setDialog({
      show: true,
      title,
      message,
      onConfirm,
      type,
      showCancel: true
    });
  };

  const showAlert = (title: string, message: string, type: 'danger' | 'info' | 'success' = 'info') => {
    setDialog({
      show: true,
      title,
      message,
      type,
      showCancel: false
    });
  };

  const triggerEmail = async (templateId: string, recipientEmail: string, data: any) => {
    if (!recipientEmail) return;
    try {
      const tempRes = await fetch('/api/email-templates');
      const tempJson = await tempRes.json();
      const templates = tempJson.status === 'success' ? tempJson.data : [];
      let template = templates.find((t: any) => t.id === templateId);
      
      if (!template) {
        const defaults: any = {
          welcome_mail: { 
            subject: 'Welcome to [OrgName] - Let\'s get started!', 
            body: 'Hi {{name}},\n\nWelcome to [OrgName]. Your account has been created successfully.' 
          },
          verified_mail: { 
            subject: 'Profile Verified - [OrgName]', 
            body: 'Hello {{name}},\n\nYour profile has been successfully verified.' 
          },
          password_reset: {
            subject: 'Reset Your Password',
            body: 'Hello {{name}},\n\nYou requested a password reset. Click the link: {{reset_link}}'
          }
        };
        template = defaults[templateId];
      }
      
      if (!template) return;

      let body = template.body;
      let subject = template.subject;
      
      Object.keys(data).forEach(key => {
        const regex = new RegExp(`{{${key}}}`, 'g');
        body = body.replace(regex, data[key]);
        subject = subject.replace(regex, data[key]);
      });

      await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: recipientEmail, subject, body })
      });
    } catch (e) {
      console.error('Failed to trigger automated email:', e);
    }
  };
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState('verification');
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  const [isAddingCaregiver, setIsAddingCaregiver] = useState(false);
  const [editingCaregiverId, setEditingCaregiverId] = useState<number | null>(null);
  
  const navigate = useNavigate();

  const menuStructure: MenuItem[] = [
    { id: 'verification', label: 'Dashboard', icon: LayoutGrid },
    { id: 'beneficiaries', label: 'Beneficiaries', icon: UserCircle },
    { id: 'caregivers', label: 'Caregivers', icon: Users },
    { id: 'notifications', label: 'Global Notification', icon: Bell },
    { 
      id: 'app_config', 
      label: 'App Config', 
      icon: Database,
      subItems: [
        { id: 'hospital_facilities', label: 'Hospital Facilities', icon: Hospital },
        { id: 'salutations', label: 'Salutations', icon: UserCircle },
        { id: 'blood_group', label: 'Blood Group', icon: Droplets },
        { id: 'caregiver_types', label: 'Caregiver Types', icon: Users },
        { id: 'qualifications', label: 'Qualifications', icon: GraduationCap },
        { 
          id: 'speciality_group', 
          label: 'Speciality', 
          icon: Stethoscope,
          subItems: [
            { id: 'speciality_types', label: 'Speciality Types', icon: Activity },
            { id: 'specialities', label: 'Specialities', icon: Activity },
          ]
        },
        { 
          id: 'diagnostics', 
          label: 'Diagnostics', 
          icon: ClipboardList,
          subItems: [
            { id: 'diagnostic_types', label: 'Diagnostic Types', icon: Activity },
            { id: 'diagnostic_services', label: 'Diagnostic Services', icon: Stethoscope },
          ]
        },
      ]
    },
    { 
      id: 'settings', 
      label: 'Settings', 
      icon: Settings,
      subItems: [
        { id: 'org_settings', label: 'Org Settings', icon: Building2 },
        { id: 'smtp_settings', label: 'SMTP Settings', icon: AtSign },
        { id: 'email_templates', label: 'Email Templates', icon: Mail },
        { id: 'backup_restore', label: 'Backup Restores', icon: RotateCcw },
      ]
    },
  ];

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    const email = localStorage.getItem('admin_email');
    
    if (token && email) {
      setIsSuperAdmin(true);
    } else {
      setIsSuperAdmin(false);
      navigate('/admin');
    }
    setAuthReady(true);
  }, [navigate]);

  const fetchDashboardStats = () => {
    fetch('/api/admin/dashboard-stats')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success') {
          setStats(data.data);
        }
      });
  };

  const fetchDropdownNotifications = () => {
    fetch('/api/notifications') // Wait, is there a general api/notifications endpoint? I'll use /api/admin/notifications. Let's see...
      .then(res => res.json())
      .then(data => {
        if(data.status === 'success') {
          const recentNotifs = data.data.slice(0, 10);
          setDropdownNotifications(recentNotifs); // just display latest 10
          
          const lastReadText = localStorage.getItem('admin_last_read_notifications');
          const lastReadTimestamp = lastReadText ? new Date(lastReadText).getTime() : 0;
          
          if (recentNotifs.length > 0 && new Date(recentNotifs[0].created_at).getTime() > lastReadTimestamp) {
            setHasUnreadNotifications(true);
          } else {
            setHasUnreadNotifications(false);
          }
        }
      });
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    
    fetchDashboardStats();
    fetchDropdownNotifications();
    
    let statsInterval: ReturnType<typeof setInterval>;
    if (activeMenu === 'verification') { // activeMenu 'verification' means dashboard in admin panel
      statsInterval = setInterval(() => {
        fetchDashboardStats();
      }, 5000);
    }
    
    // Fetch DB Status
    fetch('/api/db-test')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success') setDbStatus('connected');
        else if (data.message?.includes('not configured')) setDbStatus('not_configured');
        else {
          setDbStatus('error');
          setErrorMessage(data.message || 'Unknown database error');
        }
      })
      .catch(() => {
        setDbStatus('error');
        setErrorMessage('Failed to reach server API');
      });

    // Fetch Caregivers for Verification Desk
    fetch('/api/caregivers')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success') {
          // Map backend format to local UI format if needed, or just use as is
          // The UI uses image, name, profession, isVerified
          const mapped = data.data.map((c: any) => ({
            id: c.id.toString(),
            name: c.display_name,
            email: c.display_email,
            profession: c.type_name,
            image: c.display_image || 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=200',
            isVerified: !!c.is_verified,
            is_verified: !!c.is_verified, // Keep both for safety
            is_deleted: !!c.is_deleted,
            type: c.business_name ? 'Business' : 'Individual'
          }));
          setCaregivers(mapped);
        }
      });
      
    return () => {
      if (statsInterval) clearInterval(statsInterval);
    };
  }, [isSuperAdmin, activeMenu]);

  const toggleVerify = async (id: string) => {
    const caregiver = caregivers.find(c => c.id === id);
    if (!caregiver) return;
    
    try {
      const res = await fetch(`/api/caregivers/${id}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_verified: caregiver.isVerified ? 0 : 1 })
      });
      if ((await res.json()).status === 'success') {
        setCaregivers(prev => prev.map(c => 
          c.id === id ? { ...c, isVerified: !c.isVerified } : c
        ));
        fetchDashboardStats();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCaregiverDelete = async (id: string) => {
    showConfirm(
      'Permanent Removal',
      'Are you sure you want to permanently remove this provider application?',
      async () => {
        try {
          const response = await fetch(`/api/caregivers/${id}`, { method: 'DELETE' });
          const result = await response.json();
          if (result.status === 'success') {
            const updated = caregivers.filter(c => c.id !== id);
            setCaregivers(updated);
            fetchDashboardStats();
            showAlert('Success', 'Provider removed from registry.', 'success');
          } else {
            showAlert('Error', 'Server Error: ' + (result.message || 'Unknown fault'), 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Network Error.', 'danger');
        }
      }
    );
  };

  const handleLogout = async () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_email');
    navigate('/admin');
  };

  const toggleMenu = (id: string) => {
    setExpandedMenus(prev => 
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );
  };

  if (!authReady) return <div className="flex items-center justify-center min-h-screen font-black uppercase text-[10px] tracking-widest text-slate-400">Verifying Admin Token...</div>;
  if (!isSuperAdmin) return null;

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-primary text-white/70 pt-6">
      <div className="flex items-center gap-4 mb-10 px-6 pl-8 shrink-0">
        <div className="w-10 h-10 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center rotate-3 shadow-lg shadow-black/20 shrink-0 overflow-hidden border border-white/10 group">
          {settings?.admin_logo ? (
            <img 
              src={settings.admin_logo} 
              alt="Logo" 
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
            />
          ) : (
            <ShieldCheck className="w-6 h-6 text-white" />
          )}
        </div>
        <div className={cn("transition-opacity duration-300", !sidebarOpen && !mobileSidebarOpen && "lg:opacity-0")}>
          <h1 className="font-black text-xl tracking-tighter text-white italic leading-none whitespace-nowrap">{settings?.org_name || 'MoDaaktar'}</h1>
          <p className="text-[8px] font-black uppercase text-white/50 tracking-widest mt-1">Superadmin Console</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 custom-scrollbar pb-4 -mr-2 pr-2">
        <nav className="space-y-1">
          {menuStructure.map((item) => (
            <SidebarMenuItem 
              key={item.id} 
              item={item} 
              activeMenu={activeMenu} 
              setActiveMenu={setActiveMenu} 
              expandedMenus={expandedMenus} 
              toggleMenu={toggleMenu} 
              sidebarOpen={sidebarOpen} 
              mobileSidebarOpen={mobileSidebarOpen} 
              setMobileSidebarOpen={setMobileSidebarOpen}
              isDarkTheme={true}
            />
          ))}
        </nav>
      </div>

      <div className="mt-auto pt-6 border-t border-white/10 px-6 pb-6 pl-8 shrink-0 bg-primary">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-8 h-8 rounded-full bg-white/20 border border-white/10 flex items-center justify-center font-black text-sm text-white shrink-0">SK</div>
          <div className={cn("transition-opacity duration-300", !sidebarOpen && !mobileSidebarOpen && "lg:opacity-0")}>
            <p className="text-[12px] font-black text-white uppercase tracking-widest">Sujit Kumar</p>
            <p className="text-[10px] font-black text-white/50 uppercase tracking-widest">Superadmin</p>
          </div>
        </div>
        <button 
          onClick={handleLogout}
          className="w-full flex items-center gap-3 text-white/50 hover:text-white transition-colors group"
        >
          <LogOut className="w-5 h-5 shrink-0 group-hover:-translate-x-1 transition-transform" />
          <span className={cn("text-[13px] font-black uppercase tracking-widest", !sidebarOpen && !mobileSidebarOpen && "lg:hidden")}>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex bg-slate-50 min-h-screen items-start">
      {/* Desktop Sidebar */}
      <aside className={cn(
        "hidden lg:flex flex-col transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] sticky top-4 h-[calc(100vh-32px)] z-[60] shrink-0 ml-4",
        sidebarOpen ? "w-72" : "w-24"
      )}>
        <div className="flex flex-col h-full bg-primary shadow-2xl rounded-[40px] overflow-hidden">
          <SidebarContent />
        </div>
        <button 
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="absolute -right-4 top-1/2 -translate-y-1/2 w-8 h-8 bg-primary border border-white/20 rounded-full flex items-center justify-center text-white shadow-xl hover:scale-110 transition-transform group z-[70]"
        >
          {sidebarOpen ? <ChevronRight className="w-4 h-4 rotate-180" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[80] lg:hidden animate-in fade-in duration-300" 
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}
      
      {/* Mobile Drawer */}
      <aside className={cn(
        "fixed inset-y-0 left-0 w-72 z-[90] lg:hidden transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] transform shadow-2xl",
        mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <SidebarContent />
        <button 
          onClick={() => setMobileSidebarOpen(false)}
          className="absolute right-4 top-6 text-white/50 hover:text-white transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        {/* Top Header */}
        <header className="h-20 bg-transparent flex items-center justify-between px-6 md:px-10 sticky top-0 z-50">
          <div className="flex items-center gap-4 flex-1">
            <button 
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2.5 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative max-w-md w-full hidden md:block">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search anything..." 
                className="w-full pl-11 pr-4 py-2.5 bg-white border border-slate-100 rounded-full text-sm focus:ring-2 focus:ring-primary/10 transition-all placeholder:text-slate-400"
              />
            </div>
          </div>
          
          <div className="flex items-center gap-4">
             <div className="hidden sm:flex items-center gap-2 px-4 py-2 bg-white/50 backdrop-blur-sm border border-slate-100 rounded-full mr-2">
                <div className={cn(
                  "w-1.5 h-1.5 rounded-full animate-pulse",
                  dbStatus === 'connected' ? "bg-success" : 
                  dbStatus === 'error' ? "bg-emergency" : "bg-slate-300"
                )} />
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                  {dbStatus === 'connected' ? 'Live' : 'Offline'}
                </span>
             </div>
             
             <div className="flex items-center gap-3">
               <button className="w-10 h-10 flex items-center justify-center rounded-full bg-white border border-slate-100 text-slate-500 hover:text-primary transition-colors">
                 <Settings className="w-5 h-5" />
               </button>
               
               <div className="relative">
                 <button 
                  onClick={() => {
                    const newValue = !showNotificationsDropdown;
                    setShowNotificationsDropdown(newValue);
                    if (newValue) {
                      fetchDropdownNotifications();
                      setHasUnreadNotifications(false);
                      localStorage.setItem('admin_last_read_notifications', new Date().toISOString());
                    }
                  }}
                  className={cn(
                    "flex items-center justify-center w-10 h-10 border rounded-full transition-all relative",
                    showNotificationsDropdown 
                      ? "bg-primary border-primary text-white" 
                      : "bg-white border-slate-100 text-slate-500 hover:text-primary"
                  )}
                 >
                    <Bell className="w-5 h-5" />
                    {hasUnreadNotifications && (
                      <span className="absolute top-0 right-0 w-3 h-3 bg-emergency rounded-full border-2 border-white animate-pulse" />
                    )}
                 </button>
                 {/* ... notification dropdown ... */}
               </div>

               <div className="w-[1px] h-6 bg-slate-200 mx-2" />

               <div className="flex items-center gap-3 pl-2">
                  <div className="text-right hidden sm:block">
                    <p className="text-xs font-black text-slate-900 uppercase tracking-tight">Sujit Kumar</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Superadmin</p>
                  </div>
                  <div className="w-10 h-10 rounded-full border-2 border-primary/20 p-0.5 overflow-hidden shadow-sm shadow-primary/10">
                    <img 
                      src="https://images.unsplash.com/photo-1633332755192-727a05c4013d?auto=format&fit=crop&q=80&w=100" 
                      alt="User" 
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
               </div>
             </div>
          </div>
        </header>

        {/* Dynamic Canvas Area */}
        <main className="w-full flex-1 overflow-x-hidden">
          <div className="max-w-7xl mx-auto p-6 md:p-10">
            {isAddingCaregiver ? (
              <CaregiverForm 
                onClose={() => {
                  setIsAddingCaregiver(false);
                  setEditingCaregiverId(null);
                  // Refresh caregivers for verification desk
                  fetch('/api/caregivers')
                    .then(res => res.json())
                    .then(data => {
                      if (data.status === 'success') {
                        const mapped = data.data.map((c: any) => ({
                          id: c.id.toString(),
                          name: c.display_name,
                          email: c.display_email,
                          profession: c.type_name,
                          image: c.display_image || 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=200',
                          isVerified: !!c.is_verified,
                          type: c.business_name ? 'Business' : 'Individual'
                        }));
                        setCaregivers(mapped);
                      }
                    });
                }}
                editingId={editingCaregiverId}
                showConfirm={showConfirm}
                showAlert={showAlert}
                triggerEmail={triggerEmail}
              />
            ) : activeMenu === 'verification' ? (
              <div className="space-y-8">
                {/* Greeting Banner */}
                <div className="relative bg-gradient-to-r from-primary to-[#2DD4BF] rounded-[32px] p-10 overflow-hidden shadow-xl shadow-primary/20">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -mr-32 -mt-32" />
                  <div className="absolute bottom-0 right-10 w-32 h-32 bg-white/5 rounded-full blur-2xl" />
                  
                  <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2">
                      <h2 className="text-4xl font-black text-white italic tracking-tighter">Hello Sujit 👋</h2>
                      <p className="text-white/80 font-medium max-w-md">Wishing you a healthy and happy day in the Odisha health network.</p>
                    </div>
                    <div className="flex gap-3">
                      <button className="px-6 py-3 bg-white/10 backdrop-blur-md border border-white/20 text-white rounded-xl font-bold hover:bg-white/20 transition-all flex items-center gap-2">
                        <Plus className="w-4 h-4" /> Add New Resource
                      </button>
                      <button className="px-6 py-3 bg-white text-primary rounded-xl font-bold hover:shadow-lg transition-all flex items-center gap-2">
                         <Calendar className="w-4 h-4" /> Quick Schedule
                      </button>
                    </div>
                  </div>
                </div>

                {dbStatus === 'error' && (
                  <div className="bg-emergency/5 border border-emergency/20 rounded-[32px] p-10 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-emergency/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
                    <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-10">
                      <div>
                        <h3 className="text-emergency font-black text-2xl mb-3 italic">Database Connection Fault</h3>
                        <p className="text-slate-600 text-sm mb-6 leading-relaxed max-w-md">
                          MoDaaktar was unable to establish a secure handshake with the MySQL host. Remote access must be explicit.
                        </p>
                        <div className="bg-white/80 backdrop-blur px-5 py-4 rounded-2xl border border-emergency/20 inline-block">
                          <p className="text-[10px] font-black uppercase text-slate-400 mb-1">Host Error Code</p>
                          <code className="text-xs font-mono text-emergency font-bold">{errorMessage}</code>
                        </div>
                      </div>
                      
                      <div className="bg-white rounded-3xl p-8 border border-emergency/10 shadow-sm">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-800 mb-6 border-b border-slate-100 pb-4">Hostinger Resolution Steps</h4>
                        <div className="space-y-6">
                          <div className="flex gap-4">
                            <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-xs font-black text-slate-500 shrink-0">01</div>
                            <p className="text-xs text-slate-600 font-bold leading-relaxed">Access <b>hPanel</b> &gt; Databases &gt; <b>Remote MySQL</b>.</p>
                          </div>
                          <div className="flex gap-4">
                            <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-xs font-black text-slate-500 shrink-0">02</div>
                            <div className="space-y-3">
                              <p className="text-xs text-slate-600 font-bold">Declare IP access whitelist. Use <code className="bg-slate-100 px-1.5 py-0.5 rounded text-primary font-black">%</code> for unrestricted dev access.</p>
                              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                                <span className="text-[9px] font-bold text-slate-400">Location IP:</span>
                                <code className="text-[10px] font-mono text-slate-900 font-black">2600:1900:0:3e02::400</code>
                              </div>
                            </div>
                          </div>
                          <div className="flex gap-4">
                            <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-xs font-black text-slate-500 shrink-0">03</div>
                            <p className="text-xs text-slate-600 font-bold">Bind to the database provided in your .env setup.</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* Card 1: Total Beneficiaries */}
                  <StatCard 
                    label="Total Beneficiaries" 
                    value={stats?.beneficiaries?.total || 0} 
                    icon={Users} 
                    color="success"
                    subStats={{
                      active: stats?.beneficiaries?.active || 0,
                      inactive: stats?.beneficiaries?.inactive || 0,
                      verified: stats?.beneficiaries?.verified || 0,
                      online: stats?.beneficiaries?.online || 0
                    }}
                    onClick={() => setActiveMenu('beneficiaries')}
                  />

                  {/* Caregiver Type Cards */}
                  {(stats?.caregiverTypes || []).map((type: any) => {
                    const iconMap: any = {
                      'Individual Caregiver': UserCircle,
                      'Hospital': Hospital,
                      'Drug Store': Pill,
                      'Ambulance': Ambulance,
                      'Mortuary Van': Truck,
                      'Diagnostic Center': Microscope
                    };
                    
                    return (
                      <StatCard 
                        key={type.id}
                        label={type.name}
                        value={type.total || 0}
                        icon={iconMap[type.name] || Stethoscope}
                        color="primary"
                        subStats={{
                          active: type.active || 0,
                          inactive: type.inactive || 0,
                          verified: type.verified || 0,
                          online: type.online || 0
                        }}
                        onClick={() => setActiveMenu('caregivers')}
                      />
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Pending Verifications (Critical for Admin) */}
                  <div className="lg:col-span-3 shadow-sm rounded-[40px] overflow-hidden">
                    <div className="bg-white rounded-[40px] border border-slate-100 shadow-sm overflow-hidden h-full">
                      <div className="px-10 py-8 border-b border-slate-50 flex items-center justify-between">
                        <div className="space-y-1">
                          <h3 className="text-lg font-black text-slate-900 tracking-tight italic flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-emergency/10 flex items-center justify-center text-emergency shadow-sm shadow-emergency/5">
                              <Icons.ShieldAlert className="w-5 h-5" />
                            </div>
                            Pending Handshakes
                          </h3>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="relative hidden md:block">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input 
                              type="text" 
                              placeholder="Search queue..." 
                              className="pl-11 pr-4 py-2 bg-slate-50 border-none rounded-full text-xs focus:ring-2 focus:ring-primary/10 w-48"
                            />
                          </div>
                          <button onClick={() => setActiveMenu('caregivers')} className="h-10 px-6 bg-slate-900 text-white font-black text-[10px] uppercase tracking-[0.2em] rounded-xl hover:bg-black transition-all shadow-lg shadow-black/10">Full View</button>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="text-left bg-slate-50/30">
                              <th className="px-10 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Identity</th>
                              <th className="px-10 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Profession</th>
                              <th className="px-10 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Mobile</th>
                              <th className="px-10 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Protocol</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50/50">
                            {caregivers.filter((c: any) => !c.isVerified && !c.is_deleted).slice(0, 5).map((row: any, i: number) => (
                              <tr key={row.id} className={cn(
                                "group hover:bg-slate-50/50 transition-all",
                                i % 2 === 0 ? "bg-white" : "bg-slate-50/10"
                              )}>
                                <td className="px-10 py-5">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-[14px] border border-slate-100 overflow-hidden shrink-0 shadow-sm bg-slate-50 flex items-center justify-center">
                                      {row.image ? (
                                        <img src={row.image} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                                      ) : (
                                        <UserCircle className="w-6 h-6 text-slate-200" />
                                      )}
                                    </div>
                                    <p className="text-sm font-black text-slate-900 tracking-tight">{row.name || 'Incomplete Profile'}</p>
                                  </div>
                                </td>
                                <td className="px-10 py-5 text-[11px] font-bold text-slate-500 uppercase tracking-tighter">{row.profession || 'Awaiting Data'}</td>
                                <td className="px-10 py-5 text-[11px] font-mono text-slate-400">{row.mobile}</td>
                                <td className="px-10 py-5 text-right">
                                  <button 
                                    onClick={() => setActiveMenu('caregivers')}
                                    className="px-4 py-1.5 rounded-lg bg-primary/10 text-primary text-[9px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all"
                                  >
                                    Verify
                                  </button>
                                </td>
                              </tr>
                            ))}
                            {caregivers.filter((c: any) => !c.is_verified && !c.is_deleted).length === 0 && (
                              <tr>
                                <td colSpan={4} className="px-10 py-20 text-center">
                                  <div className="flex flex-col items-center gap-3 opacity-20">
                                    <div className="w-16 h-16 rounded-full border-4 border-slate-200 flex items-center justify-center">
                                       <Icons.ShieldCheck className="w-8 h-8 text-slate-300" />
                                    </div>
                                    <p className="text-[10px] font-black uppercase tracking-[0.3em]">Queue Cleared • Protocol Secured</p>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : activeMenu === 'org_settings' ? (
              <OrgSettingsManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'smtp_settings' ? (
              <SMTPSettingsManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'email_templates' ? (
              <EmailTemplatesManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'backup_restore' ? (
              <BackupRestoreManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'beneficiaries' ? (
              <BeneficiaryManager showConfirm={showConfirm} showAlert={showAlert} triggerEmail={triggerEmail} onRefreshStats={fetchDashboardStats} />
            ) : activeMenu === 'caregivers' ? (
              <CaregiverManager showConfirm={showConfirm} showAlert={showAlert} triggerEmail={triggerEmail} onRefreshStats={fetchDashboardStats} />
            ) : activeMenu === 'notifications' ? (
              <NotificationManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'salutations' ? (
              <EntityManager 
                title="Salutations" 
                endpoint="salutations" 
                subtitle="Manage professional titles and greeting prefixes for the platform." 
                placeholder="e.g. Dr., Mr., Prof."
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : activeMenu === 'blood_group' ? (
              <EntityManager 
                title="Blood Groups" 
                endpoint="blood-groups" 
                subtitle="Manage available blood groups in the system." 
                placeholder="e.g. A+, O-, B+"
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : activeMenu === 'caregiver_types' ? (
              <EntityManager 
                title="Caregiver Types" 
                endpoint="caregiver-types" 
                subtitle="Define categories of healthcare providers." 
                placeholder="e.g. Nurse, Physiotherapist"
                showConfirm={showConfirm}
                showAlert={showAlert}
                hasDescription={true}
              />
            ) : activeMenu === 'qualifications' ? (
              <EntityManager 
                title="Qualifications" 
                endpoint="qualifications" 
                subtitle="Manage educational and professional certifications." 
                placeholder="e.g. MBBS, GNM, B.Sc Nursing"
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : activeMenu === 'hospital_facilities' ? (
              <EntityManager 
                title="Hospital Facilities" 
                endpoint="hospital-facilities" 
                subtitle="Manage available amenities and features at hospitals." 
                placeholder="e.g. ICU, Emergency, Pharmacy, Parking"
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : activeMenu === 'diagnostic_types' ? (
              <EntityManager 
                title="Diagnostic Types" 
                endpoint="diagnostic-types" 
                subtitle="Categorize different types of lab tests and scans." 
                placeholder="e.g. Radiology, Pathology"
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : activeMenu === 'diagnostic_services' ? (
              <ServiceEntityManager 
                title="Diagnostic Services" 
                endpoint="diagnostic-services" 
                subtitle="Detailed diagnostic tests paired with their category types."
                placeholder="e.g. MRI Brain, CBC Panel, Chest X-Ray"
                parentEndpoint="diagnostic-types"
                parentLabel="Diagnostic Type"
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : activeMenu === 'speciality_types' ? (
              <EntityManager 
                title="Speciality Types" 
                endpoint="speciality-types" 
                subtitle="Broad groupings for medical specialisations." 
                placeholder="e.g. Cardiology, Orthopedics"
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : activeMenu === 'specialities' ? (
              <ServiceEntityManager 
                title="Specialities" 
                endpoint="specialities" 
                subtitle="Detailed medical and care specialities available." 
                placeholder="e.g. ICU Nurse, Heart Surgeon, Pediatrician"
                parentEndpoint="speciality-types"
                parentLabel="Speciality Type"
                showConfirm={showConfirm}
                showAlert={showAlert}
              />
            ) : (
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
                 <div className="w-24 h-24 bg-slate-100 rounded-[32px] flex items-center justify-center mb-8 border border-slate-200 shadow-inner">
                    <Settings className="w-10 h-10 text-slate-300 animate-[spin_8s_linear_infinite]" />
                 </div>
                 <h2 className="text-5xl font-black tracking-tighter text-slate-900 italic mb-3">Module Syncing</h2>
                 <p className="text-slate-500 text-base font-medium max-w-sm mx-auto uppercase tracking-widest leading-relaxed">
                   The {activeMenu.replace('_', ' ')} logic is being synchronized with the Superadmin Control Surface.
                 </p>
                 <div className="mt-10 flex gap-3">
                    <div className="w-2 h-2 rounded-full bg-primary animate-bounce delay-75 shadow-lg shadow-primary/40" />
                    <div className="w-2 h-2 rounded-full bg-primary animate-bounce delay-150 shadow-lg shadow-primary/40" />
                    <div className="w-2 h-2 rounded-full bg-primary animate-bounce delay-300 shadow-lg shadow-primary/40" />
                 </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Custom Confirmation & Alert Dialog */}
      {dialog.show && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-[40px] shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-300">
            <div className={cn(
              "px-10 pt-10 pb-6 flex flex-col items-center text-center space-y-4",
              dialog.type === 'danger' ? "bg-emergency/10" : dialog.type === 'success' ? "bg-success/10" : "bg-primary/10"
            )}>
              <div className={cn(
                "w-20 h-20 rounded-3xl flex items-center justify-center mb-2",
                dialog.type === 'danger' ? "bg-emergency text-white shadow-xl shadow-emergency/20" : dialog.type === 'success' ? "bg-success text-white shadow-xl shadow-success/20" : "bg-primary text-white shadow-xl shadow-primary/20"
              )}>
                {dialog.type === 'danger' ? <AlertTriangle className="w-10 h-10" /> : dialog.type === 'success' ? <ShieldCheck className="w-10 h-10" /> : <Info className="w-10 h-10" />}
              </div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight leading-none capitalize">{dialog.title}</h3>
              <p className="text-slate-500 text-[11px] font-bold uppercase tracking-widest leading-loose">{dialog.message}</p>
            </div>
            
            <div className="p-8 flex items-center gap-4 bg-slate-50/30">
              {dialog.showCancel && (
                <button 
                  onClick={() => setDialog(prev => ({ ...prev, show: false }))}
                  className="flex-1 h-16 bg-white border border-slate-200 text-slate-400 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-50 transition-all shadow-sm"
                >
                  Dismiss
                </button>
              )}
              <button 
                onClick={() => {
                  if (dialog.onConfirm) dialog.onConfirm();
                  setDialog(prev => ({ ...prev, show: false }));
                }}
                className={cn(
                  "flex-1 h-16 rounded-2xl font-black text-[10px] uppercase tracking-widest text-white shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95",
                  dialog.type === 'danger' ? "bg-emergency shadow-emergency/20" : dialog.type === 'success' ? "bg-success shadow-success/20" : "bg-primary shadow-primary/20"
                )}
              >
                {dialog.showCancel ? 'Execute Action' : 'I Understand'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const ITEMS_PER_PAGE = 20;

function Pagination({ 
  currentPage, 
  totalItems, 
  onPageChange 
}: { 
  currentPage: number, 
  totalItems: number, 
  onPageChange: (page: number) => void 
}) {
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  if (totalPages <= 1) return null;

  return (
    <div className="px-10 py-6 border-t border-slate-100 flex items-center justify-between bg-slate-50/20">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
        Showing <span className="text-slate-900">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span> - <span className="text-slate-900">{Math.min(currentPage * ITEMS_PER_PAGE, totalItems)}</span> of <span className="text-slate-900">{totalItems}</span> Records
      </p>
      <div className="flex items-center gap-2">
        <button 
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="p-2 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-primary disabled:opacity-30 disabled:hover:text-slate-400 transition-all shadow-sm active:scale-95"
        >
          <ChevronRight className="w-4 h-4 rotate-180" />
        </button>
        
        <div className="flex items-center gap-1">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
            <button
              key={page}
              onClick={() => onPageChange(page)}
              className={cn(
                "w-9 h-9 rounded-xl font-black text-[10px] transition-all active:scale-95",
                currentPage === page 
                  ? "bg-primary text-white shadow-lg shadow-primary/20" 
                  : "bg-white border border-slate-200 text-slate-400 hover:text-slate-900"
              )}
            >
              {page}
            </button>
          ))}
        </div>

        <button 
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="p-2 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-primary disabled:opacity-30 disabled:hover:text-slate-400 transition-all shadow-sm active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

interface SidebarMenuItemProps {
  item: MenuItem;
  activeMenu: string;
  setActiveMenu: (id: string) => void;
  expandedMenus: string[];
  toggleMenu: (id: string) => void;
  sidebarOpen: boolean;
  mobileSidebarOpen: boolean;
  setMobileSidebarOpen?: (val: boolean) => void;
  level?: number;
}

const StatCard = ({ label, value, icon: Icon, color, onClick, subStats, isLiveHub }: any) => {
  const colorMap: any = {
    primary: "bg-primary/5 text-primary",
    success: "bg-success/10 text-success",
    emergency: "bg-rose-50 text-rose-500",
  };
  
  return (
    <div 
      onClick={onClick}
      className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group relative overflow-hidden flex flex-col justify-between h-[200px]"
    >
      <div className="flex justify-between items-start">
        <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center transition-colors", colorMap[color] || "bg-indigo-50 text-indigo-600")}>
          <Icon className="w-7 h-7" />
        </div>
        
        <div className="text-right">
          {isLiveHub ? (
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Live Hubs</span>
              <div className="w-2 h-2 rounded-full bg-success animate-pulse" />
            </div>
          ) : subStats ? (
            <div className="space-y-0.5">
              <div className="flex items-center justify-end gap-1.5">
                <span className="text-[10px] font-black text-primary uppercase">{subStats.active} Active</span>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <span className="text-[10px] font-black text-slate-300 uppercase">{subStats.inactive} Inactive</span>
              </div>
              <div className="flex items-center justify-end gap-1.5 border-t border-slate-100 mt-1 pt-1">
                <ShieldCheck className="w-2.5 h-2.5 text-success" />
                <span className="text-[9px] font-black text-success uppercase tracking-widest">{subStats.verified} Verified</span>
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                <div className="w-1.5 h-1.5 rounded-full bg-success" />
                <span className="text-[9px] font-black text-slate-900 uppercase tracking-widest">{subStats.online} Online</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-auto">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-2">{label}</span>
        <p className="text-4xl font-black text-slate-900 tracking-tighter italic leading-none">
          {value}
        </p>
      </div>
    </div>
  );
};

const SidebarMenuItem: FC<SidebarMenuItemProps & { isDarkTheme?: boolean }> = ({ 
  item, activeMenu, setActiveMenu, expandedMenus, toggleMenu, sidebarOpen, mobileSidebarOpen, setMobileSidebarOpen, level = 0, isDarkTheme = false 
}) => {
  const isExpanded = expandedMenus.includes(item.id);
  const isActive = activeMenu === item.id;

  return (
    <div className="space-y-1">
      <button
        onClick={() => {
          if (item.subItems) toggleMenu(item.id);
          else {
            setActiveMenu(item.id);
            if (setMobileSidebarOpen) setMobileSidebarOpen(false);
          }
        }}
        className={cn(
          "w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl transition-all duration-300 group relative",
          isActive 
            ? "bg-white text-primary shadow-lg shadow-black/10" 
            : "text-white/60 hover:bg-white/5 hover:text-white",
          level > 0 && "py-2.5 px-4"
        )}
      >
        {item.icon && (
          <item.icon className={cn(
            "w-5 h-5 shrink-0 transition-transform", 
            isActive ? "scale-110" : "group-hover:scale-110"
          )} />
        )}
        {(sidebarOpen || mobileSidebarOpen || level > 0) && (
          <span className={cn(
            "text-[13px] font-black uppercase tracking-widest flex-1 text-left whitespace-nowrap overflow-hidden transition-opacity", 
            level > 0 && "text-[12px]"
          )}>
            {item.label}
          </span>
        )}
        {item.subItems && (sidebarOpen || mobileSidebarOpen || level > 0) && (
          <div className="shrink-0">
            {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </div>
        )}
      </button>
      
      {item.subItems && isExpanded && (sidebarOpen || mobileSidebarOpen || level > 0) && (
        <div className={cn(
          "space-y-1 py-1 mt-1",
          level === 0 ? "ml-4" : "ml-4"
        )}>
          {item.subItems.map((sub) => (
            <SidebarMenuItem 
              key={sub.id} 
              item={sub} 
              activeMenu={activeMenu} 
              setActiveMenu={setActiveMenu} 
              expandedMenus={expandedMenus} 
              toggleMenu={toggleMenu} 
              sidebarOpen={sidebarOpen} 
              mobileSidebarOpen={mobileSidebarOpen} 
              setMobileSidebarOpen={setMobileSidebarOpen}
              level={level + 1}
              isDarkTheme={isDarkTheme}
            />
          ))}
        </div>
      )}
    </div>
  );
};

function ServiceEntityManager({ 
  title, endpoint, subtitle, placeholder, parentEndpoint, parentLabel, showConfirm, showAlert 
}: { 
  title: string, 
  endpoint: string, 
  subtitle: string, 
  placeholder: string, 
  parentEndpoint: string, 
  parentLabel: string,
  showConfirm: any,
  showAlert: any
}) {
  const [items, setItems] = useState<{id: number, name: string, is_active: number, sort_order: number, diagnostic_type_id: number, type_name: string}[]>([]);
  const [parents, setParents] = useState<{id: number, name: string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [selectedParentId, setSelectedParentId] = useState<string>('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editParentId, setEditParentId] = useState<string>('');
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkParentId, setBulkParentId] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [showTrash, setShowTrash] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [itemsRes, parentsRes] = await Promise.all([
        fetch(`/api/${endpoint}${showTrash ? '?trashed=true' : ''}`),
        fetch(`/api/${parentEndpoint}`)
      ]);
      const itemsJson = await itemsRes.json();
      const parentsJson = await parentsRes.json();
      if (itemsJson.status === 'success') setItems(itemsJson.data);
      if (parentsJson.status === 'success') setParents(parentsJson.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    setEditingId(null);
    setNewName('');
    setSelectedParentId('');
    setCurrentPage(1);
  }, [endpoint, showTrash]);

  const handleRestore = async (id: number) => {
    try {
      await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
      fetchData();
      showAlert('Success', 'Record restored successfully.', 'success');
    } catch (e) {
      console.error(e);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showAlert("Warning", "Please enter a service name", "info");
      return;
    }
    if (!selectedParentId) {
      showAlert("Warning", `Please select a ${parentLabel}`, "info");
      return;
    }
    try {
      const res = await fetch(`/api/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName, type_id: parseInt(selectedParentId) })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setNewName('');
        setSelectedParentId('');
        fetchData();
      } else {
        showAlert('Error', 'Failed to save: ' + (data.message || 'Unknown error'), 'danger');
      }
    } catch (e) { 
      console.error(e);
      showAlert('Error', 'Error connecting to server', 'danger');
    }
  };

  const handleUpdate = async (id: number) => {
    try {
      await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          name: editName,
          type_id: parseInt(editParentId)
        })
      });
      setEditingId(null);
      fetchData();
    } catch (e) { console.error(e); }
  };

  const handleToggleStatus = async (id: number, currentStatus: number) => {
    try {
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus ? 0 : 1 } : item));
      const res = await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: currentStatus ? 0 : 1 })
      });
      if ((await res.json()).status !== 'success') {
        setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
      }
    } catch (e) { 
      console.error(e); 
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const newItems = [...items];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newItems.length) return;

    [newItems[index], newItems[targetIndex]] = [newItems[targetIndex], newItems[index]];
    const orders = newItems.map((item, i) => ({ id: item.id, sort_order: (i + 1) * 10 }));
    setItems(newItems.map((item, i) => ({ ...item, sort_order: (i + 1) * 10 })));

    try {
      await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
    } catch (e) { 
      console.error(e);
      fetchData();
    }
  };

  const handleDelete = async (id: number) => {
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Permanent Deletion' : 'Move to Trash',
      isPermanent ? `Are you sure you want to permanently delete this ${title.slice(0, -1)} entry?` : `Move this ${title.slice(0, -1)} to trash?`,
      async () => {
        try {
          const response = await fetch(`/api/${endpoint}/${id}${isPermanent ? '?force=true' : ''}`, { method: 'DELETE' });
          const result = await response.json();
          if (result.status === 'success') {
            fetchData();
            showAlert('Success', isPermanent ? 'Record removed forever.' : 'Record moved to trash.', 'success');
          } else {
            showAlert('Error', 'Operation failed: ' + (result.message || 'Server error'), 'danger');
          }
        } catch (e) { 
          console.error(e);
          showAlert('Error', 'Network fault: Sync interrupted.', 'danger');
        }
      }
    );
  };

  const handleBulkUpload = async () => {
    if (!selectedFile) {
      showAlert("Warning", "Please select a CSV file first.", "info");
      return;
    }
    if (!bulkParentId) {
      showAlert("Warning", `Please select a ${parentLabel} for bulk assignment.`, "info");
      return;
    }

    setBulkUploading(true);
    
    const processData = async (rows: any[]) => {
      if (rows.length === 0) {
        showAlert("Error", "The selected file is empty.", "danger");
        setBulkUploading(false);
        return;
      }

      // Extract names from rows (assuming 'name' or 'Speciality' column)
      const entries = rows.map(row => row.name || row.Name || row.Speciality || row.speciality || Object.values(row)[0]);
      const validEntries = entries.filter(e => typeof e === 'string' && e.trim() !== '');

      if (validEntries.length === 0) {
        showAlert("Error", "No valid speciality names found in the file. Ensure you have a 'name' column.", "danger");
        setBulkUploading(false);
        return;
      }

      try {
        const res = await fetch(`/api/${endpoint}/bulk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            items: validEntries,
            type_id: parseInt(bulkParentId)
          })
        });
        const json = await res.json();
        if (json.status === 'success') {
          setSelectedFile(null);
          setBulkParentId('');
          setShowBulkModal(false);
          const fileInput = document.getElementById('bulk-file-input') as HTMLInputElement;
          if (fileInput) fileInput.value = '';
          
          showAlert("Success", `Data synchronization complete. ${json.count} records registered.`, "success");
          fetchData();
        } else {
          showAlert("Error", json.message || "Bulk synchronization failed.", "danger");
        }
      } catch (e) {
        console.error(e);
        showAlert("Error", "Network transmission error during bulk sync.", "danger");
      } finally {
        setBulkUploading(false);
      }
    };

    if (selectedFile.name.endsWith('.csv')) {
      Papa.parse(selectedFile, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => processData(results.data as any[]),
        error: (err) => {
          console.error(err);
          showAlert("Error", "Failed to parse CSV file.", "danger");
          setBulkUploading(false);
        }
      });
    } else {
      // Excel handling
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const json = XLSX.utils.sheet_to_json(worksheet);
          processData(json);
        } catch (err) {
          console.error(err);
          showAlert("Error", "Failed to parse Excel file.", "danger");
          setBulkUploading(false);
        }
      };
      reader.onerror = () => {
        showAlert("Error", "Error reading file.", "danger");
        setBulkUploading(false);
      };
      reader.readAsArrayBuffer(selectedFile);
    }
  };

  const downloadSampleCSV = () => {
    const isDiagnostic = endpoint === 'diagnostic-services';
    const header = "name\n";
    const data = isDiagnostic 
      ? "Full Body Checkup\nBlood Sugar (Fasting)\nThyroid Profile (T3 T4 TSH)\nLipid Profile\nVitamin B12 Test"
      : "Cardiology Specialist\nNeurology Nurse\nSenior Physiotherapist\nPediatric Consultant";
    
    const csvContent = header + data;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", isDiagnostic ? "diagnostic_services_sample.csv" : "specialities_sample.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="flex flex-col md:flex-row md:items-end gap-6">
          <div className="space-y-1">
            <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">{title}</h2>
            <p className="text-slate-500 text-sm font-medium">{subtitle}</p>
          </div>
          <button 
            onClick={() => {
              const input = document.querySelector(`input[placeholder="${placeholder}"]`) as HTMLInputElement;
              if (input) {
                input.focus();
                input.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }}
            className="flex items-center gap-2 px-6 h-12 bg-primary text-white rounded-xl font-black text-[11px] uppercase tracking-widest shadow-lg shadow-primary/20 hover:brightness-110 transition-all transform active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
        {(endpoint === 'specialities' || endpoint === 'diagnostic-services') && (
          <button 
            onClick={() => setShowBulkModal(true)}
            className="flex items-center gap-2 h-14 bg-white border border-slate-200 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest text-slate-600 hover:bg-slate-50 hover:text-primary transition-all shadow-sm active:scale-95"
          >
            <Upload className="w-4 h-4" /> Import Data
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-1">
          <div className="bg-white p-8 rounded-[32px] border border-slate-200 shadow-xl shadow-slate-200/50">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-800 mb-6 border-b border-slate-100 pb-4">Register Global service (v2)</h3>
            <form onSubmit={handleAdd} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">{parentLabel}</label>
                <select 
                  value={selectedParentId || ''}
                  onChange={e => setSelectedParentId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans italic"
                >
                  <option value="">Select Category...</option>
                  {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Service Name</label>
                <input 
                  type="text" 
                  value={newName || ''}
                  onChange={e => setNewName(e.target.value)}
                  placeholder={placeholder}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans italic"
                />
              </div>
              <button 
                type="submit"
                className="w-full h-14 bg-slate-900 text-white rounded-2xl font-black text-[10px] uppercase tracking-[0.25em] shadow-lg hover:bg-black transition-all active:scale-[0.98]"
              >
                Add
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white rounded-[40px] border border-slate-200 shadow-xl shadow-slate-200/50 overflow-hidden">
             <div className="px-10 py-6 bg-slate-50/50 border-b border-slate-100 italic flex items-center justify-between">
               <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{showTrash ? 'Trash Bin' : 'Service Registry'}</span>
               <button 
                  onClick={() => setShowTrash(!showTrash)}
                  className={cn(
                    "px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all outline-none border",
                    showTrash ? "bg-emergency/10 text-emergency border-emergency/20" : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                  )}
               >
                  {showTrash ? 'View Active' : 'View Trash'}
               </button>
             </div>
             
             {loading ? (
               <div className="p-8 space-y-4">
                 {Array(5).fill(0).map((_, i) => (
                   <div key={i} className="h-16 bg-slate-50 rounded-2xl animate-pulse flex items-center px-6 gap-4">
                     <div className="w-10 h-10 bg-slate-200 rounded-xl" />
                     <div className="flex-1 space-y-2">
                       <div className="h-4 bg-slate-200 rounded w-1/3" />
                       <div className="h-3 bg-slate-100 rounded w-1/4" />
                     </div>
                   </div>
                 ))}
               </div>
             ) : (
               <div className="overflow-x-auto">
                 <table className="w-full">
                    <thead>
                      <tr className="text-left border-b border-slate-50">
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest w-16">Ord.</th>
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest">Service Details</th>
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest w-32 text-center">Status</th>
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {items.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).map((item, i) => {
                        const index = (currentPage - 1) * ITEMS_PER_PAGE + i;
                        return (
                        <tr key={item.id} className="group hover:bg-slate-50/30 transition-colors">
                          <td className="px-10 py-6">
                             <div className="flex flex-col items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                               <button disabled={index === 0} onClick={() => handleMove(index, 'up')} className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-primary disabled:opacity-30"><ChevronUp className="w-3 h-3" /></button>
                               <button disabled={index === items.length - 1} onClick={() => handleMove(index, 'down')} className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-primary disabled:opacity-30"><ChevronDown className="w-3 h-3" /></button>
                             </div>
                          </td>
                          <td className="px-10 py-6">
                            {editingId === item.id ? (
                              <div className="space-y-2">
                                <select 
                                  value={editParentId || ''}
                                  onChange={e => setEditParentId(e.target.value)}
                                  className="bg-white border border-primary/20 rounded-lg px-3 py-1 font-bold text-slate-700 text-sm focus:outline-none"
                                >
                                  {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                                <input 
                                  type="text"
                                  value={editName || ''}
                                  onChange={e => setEditName(e.target.value)}
                                  className="bg-white border border-primary/20 rounded-lg px-3 py-1 font-bold text-slate-700 focus:outline-none block w-full"
                                  autoFocus
                                />
                              </div>
                            ) : (
                              <div className="flex flex-col">
                                <span className="text-[10px] font-black text-primary uppercase tracking-widest mb-1 italic opacity-60">{item.type_name || 'Uncategorized'}</span>
                                <span className={`font-black tracking-tight text-lg italic ${item.is_active ? 'text-slate-800' : 'text-slate-300 line-through'}`}>{item.name}</span>
                              </div>
                            )}
                          </td>
                          <td className="px-10 py-6 text-center">
                             <button onClick={() => handleToggleStatus(item.id, item.is_active)} className={`p-2 rounded-xl transition-all ${item.is_active ? 'bg-success/5 text-success hover:bg-success/10' : 'bg-slate-50 text-slate-300 hover:bg-slate-100'}`}>
                               {item.is_active ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                             </button>
                          </td>
                          <td className="px-10 py-6 text-right">
                            <div className="flex justify-end gap-2">
                              {editingId === item.id ? (
                                <>
                                  <button onClick={() => handleUpdate(item.id)} className="p-2.5 bg-success/10 text-success rounded-xl hover:bg-success hover:text-white transition-all"><ShieldCheck className="w-4 h-4" /></button>
                                  <button onClick={() => setEditingId(null)} className="p-2.5 bg-slate-100 text-slate-400 rounded-xl hover:bg-slate-200 transition-all"><X className="w-4 h-4" /></button>
                                </>
                              ) : (
                                <>
                                  {showTrash ? (
                                    <button 
                                      onClick={() => handleRestore(item.id)}
                                      className="p-2.5 bg-success/10 text-success rounded-xl hover:bg-success hover:text-white transition-all outline-none opacity-0 group-hover:opacity-100 title='Restore'"
                                    >
                                      <ShieldCheck className="w-4 h-4" />
                                    </button>
                                  ) : (
                                    <button onClick={() => { setEditingId(item.id); setEditName(item.name); setEditParentId(String(item.diagnostic_type_id)); }} className="p-2.5 bg-slate-50 text-slate-400 rounded-xl hover:text-primary hover:bg-primary/5 transition-all outline-none opacity-0 group-hover:opacity-100"><Pencil className="w-4 h-4" /></button>
                                  )}
                                  <button onClick={() => handleDelete(item.id)} className="p-2.5 bg-slate-50 text-slate-400 rounded-xl hover:text-emergency hover:bg-emergency/5 transition-all outline-none opacity-0 group-hover:opacity-100"><Trash2 className="w-4 h-4" /></button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                      {items.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-20 text-center">
                            <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] italic">No records registered in system</span>
                          </td>
                        </tr>
                      )}
                    </tbody>
                 </table>
               </div>
             )}
          </div>
        </div>
      </div>
      {showBulkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowBulkModal(false)} />
          <div 
            className="relative w-full max-w-lg bg-white rounded-[40px] shadow-2xl shadow-black/20 overflow-hidden animate-in zoom-in-95 duration-300"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-slate-50 px-10 py-8 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black italic tracking-tighter text-slate-900 uppercase">Mass Synchronization</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Batch registration protocol</p>
              </div>
              <button 
                onClick={() => setShowBulkModal(false)} 
                className="p-3 bg-white rounded-2xl border border-slate-200 text-slate-400 hover:text-slate-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-10 space-y-8">
              <div className="flex items-center justify-between p-6 bg-primary/5 rounded-3xl border border-primary/10">
                 <div className="flex items-center gap-4">
                   <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm">
                     <Download className="w-5 h-5 text-primary" />
                   </div>
                   <span className="text-[11px] font-black uppercase tracking-widest text-slate-600 italic">Data Template</span>
                 </div>
                 <button 
                   onClick={downloadSampleCSV}
                   className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest text-primary hover:bg-primary hover:text-white transition-all"
                 >
                   Download
                 </button>
              </div>

              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Target {parentLabel}</label>
                  <select 
                    value={bulkParentId || ''}
                    onChange={e => setBulkParentId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-5 px-6 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans italic"
                  >
                    <option value="">Select synchronization type...</option>
                    {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Source File (.csv, .xlsx)</label>
                  <div className="relative">
                    <input 
                      id="bulk-file-input"
                      type="file" 
                      accept=".csv, .xlsx, .xls"
                      onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <label 
                      htmlFor="bulk-file-input"
                      className="flex items-center justify-between w-full h-16 bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl px-6 cursor-pointer hover:bg-slate-100 transition-all group"
                    >
                      <span className="text-xs font-bold text-slate-500 truncate max-w-[240px] group-hover:text-slate-900 italic">
                        {selectedFile ? selectedFile.name : 'Choose data master...'}
                      </span>
                      <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Upload className="w-4 h-4 text-primary" />
                      </div>
                    </label>
                  </div>
                </div>

                <button 
                  onClick={handleBulkUpload}
                  disabled={bulkUploading}
                  className="w-full h-16 bg-primary text-white rounded-3xl font-black text-[12px] uppercase tracking-[0.2em] shadow-xl shadow-primary/30 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 disabled:cursor-not-allowed mt-4"
                >
                  {bulkUploading ? 'Syncing Records...' : 'Commit Batch Upload'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EntityManager({ title, endpoint, subtitle, placeholder, showConfirm, showAlert, hasDescription = false }: { 
  title: string, 
  endpoint: string, 
  subtitle: string, 
  placeholder: string,
  showConfirm: any,
  showAlert: any,
  hasDescription?: boolean
}) {
  const [items, setItems] = useState<{id: number, name: string, is_active: number, sort_order: number, description?: string, icon?: string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newIcon, setNewIcon] = useState('Stethoscope');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editIcon, setEditIcon] = useState('Stethoscope');
  const [currentPage, setCurrentPage] = useState(1);
  const [showTrash, setShowTrash] = useState(false);

  const isCaregiverType = endpoint === 'caregiver-types';

  const AVAILABLE_ICONS = [
    { name: 'Stethoscope', icon: Stethoscope },
    { name: 'Hospital', icon: Hospital },
    { name: 'Truck', icon: Truck },
    { name: 'UserCircle', icon: UserCircle },
    { name: 'Building2', icon: Building2 },
    { name: 'Activity', icon: Activity },
    { name: 'Droplets', icon: Droplets },
    { name: 'ShieldCheck', icon: ShieldCheck },
    { name: 'Users', icon: Users },
    { name: 'HeartPulse', icon: HeartPulse },
    { name: 'Syringe', icon: Syringe },
    { name: 'Pill', icon: Pill },
    { name: 'Microscope', icon: Microscope },
    { name: 'Skull', icon: Skull },
    { name: 'LayoutGrid', icon: LayoutGrid },
  ];

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/${endpoint}${showTrash ? '?trashed=true' : ''}`);
      const json = await res.json();
      if (json.status === 'success') setItems(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
    setEditingId(null);
    setNewName('');
    setNewDescription('');
    setNewIcon('Stethoscope');
    setCurrentPage(1);
  }, [endpoint, showTrash]);

  const handleRestore = async (id: number) => {
    try {
      await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
      fetchItems();
      showAlert('Success', 'Record restored successfully.', 'success');
    } catch (e) {
      console.error(e);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showAlert("Warning", "Please enter a name", "info");
      return;
    }
    try {
      const res = await fetch(`/api/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          name: newName, 
          description: newDescription,
          icon: isCaregiverType ? newIcon : undefined
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setNewName('');
        setNewDescription('');
        setNewIcon('Stethoscope');
        fetchItems();
      } else {
        showAlert('Error', 'Failed to save: ' + (data.message || 'Unknown error'), 'danger');
      }
    } catch (e) { 
      console.error(e);
      showAlert('Error', 'Error connecting to server', 'danger');
    }
  };

  const handleUpdate = async (id: number) => {
    try {
      await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          name: editName, 
          description: editDescription,
          icon: isCaregiverType ? editIcon : undefined
        })
      });
      setEditingId(null);
      fetchItems();
    } catch (e) { console.error(e); }
  };

  const handleToggleStatus = async (id: number, currentStatus: number) => {
    try {
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus ? 0 : 1 } : item));
      const res = await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: currentStatus ? 0 : 1 })
      });
      if ((await res.json()).status !== 'success') {
        setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
      }
    } catch (e) { 
      console.error(e); 
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const newItems = [...items];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newItems.length) return;

    // Swap items
    [newItems[index], newItems[targetIndex]] = [newItems[targetIndex], newItems[index]];

    // Re-verify ordering based on the new array order
    const orders = newItems.map((item, i) => ({
      id: item.id,
      sort_order: (i + 1) * 10
    }));

    setItems(newItems.map((item, i) => ({ ...item, sort_order: (i + 1) * 10 })));

    try {
      await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
    } catch (e) { 
      console.error(e);
      fetchItems(); // Rollback UI if failed
    }
  };

  const handleDelete = async (id: number) => {
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Permanent Deletion' : 'Move to Trash',
      isPermanent ? `Are you sure you want to delete this ${title.slice(0, -1)} permanently?` : `Move this ${title.slice(0, -1)} to trash?`,
      async () => {
        try {
          const response = await fetch(`/api/${endpoint}/${id}${isPermanent ? '?force=true' : ''}`, { method: 'DELETE' });
          const result = await response.json();
          if (result.status === 'success') {
            fetchItems();
          } else {
            showAlert('Error', 'Deletion failed: ' + (result.message || 'Server error'), 'danger');
          }
        } catch (e) { 
          console.error(e);
          showAlert('Error', 'System error: Record remains locked.', 'danger');
        }
      }
    );
  };

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1">
          <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">{title}</h2>
          <p className="text-slate-500 text-sm font-medium">{subtitle}</p>
        </div>
        <button 
          onClick={() => {
            const input = document.querySelector(`input[placeholder="${placeholder}"]`) as HTMLInputElement;
            if (input) {
              input.focus();
              input.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }}
          className="flex items-center gap-2 px-6 h-12 bg-primary text-white rounded-xl font-black text-[11px] uppercase tracking-widest shadow-lg shadow-primary/20 hover:brightness-110 transition-all transform active:scale-95"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-1">
          <div className="bg-white p-8 rounded-[32px] border border-slate-200 shadow-xl shadow-slate-200/50">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-800 mb-6 border-b border-slate-100 pb-4">Create New Entry</h3>
            <form onSubmit={handleAdd} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Entity Name</label>
                <input 
                  type="text" 
                  value={newName || ''}
                  onChange={e => setNewName(e.target.value)}
                  placeholder={placeholder}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans"
                />
              </div>

              {hasDescription && (
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Description</label>
                  <textarea 
                    value={newDescription || ''}
                    onChange={e => setNewDescription(e.target.value)}
                    placeholder="Brief description..."
                    rows={3}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans resize-none"
                  />
                </div>
              )}

              {isCaregiverType && (
                <div className="space-y-3">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Assign Icon</label>
                  <div className="grid grid-cols-5 gap-2">
                    {AVAILABLE_ICONS.map(I => (
                      <button
                        key={I.name}
                        type="button"
                        onClick={() => setNewIcon(I.name)}
                        className={cn(
                          "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                          newIcon === I.name ? "bg-primary text-white shadow-lg shadow-primary/20 scale-110" : "bg-slate-50 text-slate-300 hover:bg-slate-100"
                        )}
                      >
                        <I.icon className="w-5 h-5" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button 
                type="submit"
                className="w-full h-14 bg-slate-900 text-white rounded-2xl font-black text-[10px] uppercase tracking-[0.25em] shadow-lg hover:bg-black transition-all active:scale-[0.98]"
              >
                Add
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white rounded-[40px] border border-slate-200 shadow-xl shadow-slate-200/50 overflow-hidden">
             <div className="px-10 py-6 bg-slate-50/50 border-b border-slate-100 italic flex items-center justify-between">
               <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{showTrash ? 'Trash Bin' : 'Active Registry'}</span>
               <button 
                  onClick={() => setShowTrash(!showTrash)}
                  className={cn(
                    "px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all outline-none border",
                    showTrash ? "bg-emergency/10 text-emergency border-emergency/20" : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                  )}
               >
                  {showTrash ? 'View Active' : 'View Trash'}
               </button>
             </div>
             
             {loading ? (
               <div className="p-8 space-y-4">
                 {Array(5).fill(0).map((_, i) => (
                   <div key={i} className="h-16 bg-slate-50 rounded-2xl animate-pulse flex items-center px-6 gap-4">
                     <div className="w-10 h-10 bg-slate-200 rounded-xl" />
                     <div className="flex-1 space-y-2">
                       <div className="h-4 bg-slate-200 rounded w-1/3" />
                       <div className="h-3 bg-slate-100 rounded w-1/4" />
                     </div>
                   </div>
                 ))}
               </div>
             ) : (
               <div className="overflow-x-auto">
                 <table className="w-full">
                    <thead>
                      <tr className="text-left border-b border-slate-50">
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest w-16">Ord.</th>
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest">Name / Identity</th>
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest w-32 text-center">Status</th>
                        <th className="px-10 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {items.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).map((item, i) => {
                        const index = (currentPage - 1) * ITEMS_PER_PAGE + i;
                        return (
                        <tr key={item.id} className="group hover:bg-slate-50/30 transition-colors">
                          <td className="px-10 py-6">
                             <div className="flex flex-col items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                               <button 
                                 disabled={index === 0} 
                                 onClick={() => handleMove(index, 'up')}
                                 className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-primary disabled:opacity-30"
                               >
                                 <ChevronUp className="w-3 h-3" />
                               </button>
                               <button 
                                 disabled={index === items.length - 1} 
                                 onClick={() => handleMove(index, 'down')}
                                 className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-primary disabled:opacity-30"
                               >
                                 <ChevronDown className="w-3 h-3" />
                               </button>
                             </div>
                          </td>
                          <td className="px-10 py-6">
                            {editingId === item.id ? (
                              <div className="space-y-4">
                                <input 
                                  type="text"
                                  value={editName || ''}
                                  onChange={e => setEditName(e.target.value)}
                                  className="w-full bg-white border border-primary/20 rounded-lg px-3 py-1 font-bold text-slate-700 focus:outline-none"
                                  autoFocus
                                />
                                {hasDescription && (
                                  <textarea 
                                    value={editDescription || ''}
                                    onChange={e => setEditDescription(e.target.value)}
                                    placeholder="Description..."
                                    className="w-full bg-white border border-primary/20 rounded-lg px-3 py-2 text-xs font-bold text-slate-500 focus:outline-none resize-none"
                                    rows={2}
                                  />
                                )}
                                {isCaregiverType && (
                                  <div className="grid grid-cols-7 gap-1 bg-slate-50 p-2 rounded-xl">
                                    {AVAILABLE_ICONS.map(I => (
                                      <button
                                        key={I.name}
                                        type="button"
                                        onClick={() => setEditIcon(I.name)}
                                        className={cn(
                                          "w-7 h-7 rounded-lg flex items-center justify-center transition-all",
                                          editIcon === I.name ? "bg-primary text-white" : "bg-white text-slate-300"
                                        )}
                                      >
                                        <I.icon className="w-4 h-4" />
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-col">
                                <div className="flex items-center gap-3">
                                  {isCaregiverType && item.icon && (
                                    <div className="w-8 h-8 rounded-lg bg-primary/5 flex items-center justify-center">
                                      {(() => {
                                        const IconComp = AVAILABLE_ICONS.find(i => i.name === item.icon)?.icon || AlertTriangle;
                                        return <IconComp className="w-4 h-4 text-primary" />;
                                      })()}
                                    </div>
                                  )}
                                  <span className={`font-black tracking-tight text-lg italic ${item.is_active ? 'text-slate-800' : 'text-slate-300 line-through'}`}>{item.name}</span>
                                </div>
                                {hasDescription && item.description && (
                                  <span className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-wider">{item.description}</span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-10 py-6 text-center">
                             <button 
                               onClick={() => handleToggleStatus(item.id, item.is_active)}
                               className={`p-2 rounded-xl transition-all ${item.is_active ? 'bg-success/5 text-success hover:bg-success/10' : 'bg-slate-50 text-slate-300 hover:bg-slate-100'}`}
                             >
                               {item.is_active ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                             </button>
                          </td>
                          <td className="px-10 py-6 text-right">
                            <div className="flex justify-end gap-2">
                              {editingId === item.id ? (
                                <>
                                  <button onClick={() => handleUpdate(item.id)} className="p-2.5 bg-success/10 text-success rounded-xl hover:bg-success hover:text-white transition-all"><ShieldCheck className="w-4 h-4" /></button>
                                  <button onClick={() => setEditingId(null)} className="p-2.5 bg-slate-100 text-slate-400 rounded-xl hover:bg-slate-200 transition-all"><X className="w-4 h-4" /></button>
                                </>
                              ) : (
                                <>
                                  {showTrash ? (
                                    <button 
                                      onClick={() => handleRestore(item.id)}
                                      className="p-2.5 bg-success/10 text-success rounded-xl hover:bg-success hover:text-white transition-all outline-none opacity-0 group-hover:opacity-100 title='Restore'"
                                    >
                                      <ShieldCheck className="w-4 h-4" />
                                    </button>
                                  ) : (
                                    <button 
                                      onClick={() => { 
                                        setEditingId(item.id); 
                                        setEditName(item.name); 
                                        setEditDescription(item.description || '');
                                        if (isCaregiverType) setEditIcon(item.icon || 'Stethoscope');
                                      }} 
                                      className="p-2.5 bg-slate-50 text-slate-400 rounded-xl hover:text-primary hover:bg-primary/5 transition-all outline-none opacity-0 group-hover:opacity-100"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button 
                                    onClick={() => handleDelete(item.id)} 
                                    className="p-2.5 bg-slate-50 text-slate-400 rounded-xl hover:text-emergency hover:bg-emergency/5 transition-all outline-none opacity-0 group-hover:opacity-100"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                      {items.length === 0 && (
                        <tr>
                          <td colSpan={2} className="p-20 text-center">
                            <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] italic">No records registered in system</span>
                          </td>
                        </tr>
                      )}
                    </tbody>
                 </table>
               </div>
             )}
          </div>
        </div>
      </div>
    </div>
  );
}

function OrgSettingsManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [data, setData] = useState<any>({
    org_name: 'Mo Daaktar',
    address: '',
    support_number: '',
    email: '',
    website: '',
    admin_logo: '',
    login_logo: '',
    mobile_logo: '',
    splash_asset: '',
    test_mode: 0,
    enable_smart_ai: 0,
    gemini_api_keys: '[]',
    brand_color: '#0f172a',
    accent_color: '#2dd4bf',
    success_color: '#10b981',
    error_color: '#ef4444',
    warning_color: '#f59e0b',
    info_color: '#3b82f6',
    heading_text_color: '#0f172a',
    body_text_color: '#475569',
    heading_font: 'Inter',
    body_font: 'Inter',
    preloader_icon: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/org-settings')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && json.data.id) {
          setData(json.data);
        }
        setLoading(false);
      });
  }, []);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, field: string) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setData((prev: any) => ({ ...prev, [field]: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/org-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if ((await res.json()).status === 'success') {
        showAlert('Success', 'Organization configuration synchronized.', 'success');
      }
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  if (loading) return (<div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-1/4"></div>
      <div className="h-4 bg-slate-200 rounded w-1/3"></div>
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100/50">
        <div className="space-y-4">
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        </div>
      </div>
    </div>);

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
      <div className="space-y-1">
        <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">Organization Settings</h2>
        <p className="text-slate-500 text-sm font-medium">Control center for corporate identity and platform branding.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Basic Info */}
          <section className="bg-white p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50 space-y-8">
            <h3 className="text-[11px] font-black uppercase tracking-[0.4em] text-slate-800 border-b border-slate-100 pb-6">Core Identity Grid</h3>
            
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Organization Name</label>
                <input 
                  type="text" required value={data.org_name || ''}
                  onChange={e => setData({ ...data, org_name: e.target.value })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm"
                />
              </div>

              <div className="space-y-2 relative">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Physical Address</label>
                  <SmartAIAssistant 
                    currentText={data.address || ''} 
                    onApply={(text) => setData({ ...data, address: text })} 
                    contextPrompt="Formalize this business address"
                  />
                </div>
                <textarea 
                  rows={3} required value={data.address || ''}
                  onChange={e => setData({ ...data, address: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-2xl p-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all resize-none shadow-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-6">
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Support Hotline</label>
                  <div className="relative">
                    <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                      <span className="text-xs font-black text-slate-500">+91</span>
                    </div>
                    <input 
                      type="tel" value={data.support_number || ''}
                      maxLength={10} minLength={10} pattern="\d{10}"
                      onChange={e => setData({ ...data, support_number: e.target.value.replace(/\D/g, '').substring(0, 10) })}
                      className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-20 pr-5 text-sm font-bold text-slate-700 shadow-sm"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Support Email</label>
                  <input 
                    type="email" value={data.email || ''}
                    pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                    onChange={e => setData({ ...data, email: e.target.value })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 shadow-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Web Presence</label>
                <input 
                  type="url" value={data.website || ''}
                  onChange={e => setData({ ...data, website: e.target.value })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 shadow-sm"
                  placeholder="https://"
                />
              </div>

              <div className="pt-4 flex items-center justify-between p-6 bg-amber-50 rounded-3xl border border-amber-100">
                <div className="space-y-1">
                  <h4 className="text-[11px] font-black uppercase tracking-widest text-amber-900">Developer Test Mode</h4>
                  <p className="text-[9px] font-bold text-amber-700/60 uppercase">Bypass real OTP with static key 111111</p>
                </div>
                <button 
                  type="button"
                  onClick={() => setData({ ...data, test_mode: data.test_mode ? 0 : 1 })}
                  className={cn(
                    "w-12 h-6 rounded-full p-1 transition-all duration-300",
                    data.test_mode ? "bg-amber-500" : "bg-slate-200"
                  )}
                >
                  <div className={cn(
                    "w-4 h-4 bg-white rounded-full transition-all shadow-sm",
                    data.test_mode ? "translate-x-6" : "translate-x-0"
                  )} />
                </button>
              </div>
            </div>
          </section>

          {/* Visual Assets */}
          <section className="bg-white p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50 space-y-8">
            <h3 className="text-[11px] font-black uppercase tracking-[0.4em] text-slate-800 border-b border-slate-100 pb-6">Asset Visualization Matrix</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                { label: 'Admin Terminal Logo', field: 'admin_logo' },
                { label: 'Cloud Gateway Logo', field: 'login_logo' },
                { label: 'Mobile Native Logo', field: 'mobile_logo' },
                { label: 'Splash Surface Asset', field: 'splash_asset', description: 'Supports PNG/JPG or Lottie JSON' }
              ].map((item) => (
                <div key={item.field} className="space-y-3 p-4 border border-slate-100 rounded-3xl bg-slate-50/50">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 block">
                    {item.label}
                  </label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-white border border-slate-200 rounded-2xl overflow-hidden flex items-center justify-center shadow-inner shrink-0 text-[10px] font-black text-slate-300 text-center px-1">
                      {data[item.field] ? (
                        (item.field === 'splash_asset' || item.field === 'preloader_icon') && data[item.field].includes('{') ? (
                          <div className="flex flex-col items-center">
                            <FileText className="w-6 h-6 text-primary" />
                            <span>LOTTIE</span>
                          </div>
                        ) : (
                          <img 
                            src={data[item.field]} 
                            alt="Logo" 
                            className="w-full h-full object-contain" 
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        )
                      ) : (
                        <span>EMPTY</span>
                      )}
                    </div>
                    <label className="flex-1 h-12 bg-white border border-slate-200 rounded-xl flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-50 transition-colors shadow-sm">
                      <Settings className="w-4 h-4 text-slate-400" />
                      <span className="text-[9px] font-black uppercase tracking-widest text-slate-600">Select Asset</span>
                      <input 
                        type="file" 
                        accept={item.field === 'splash_asset' || item.field === 'preloader_icon' ? "image/*,.json" : "image/*"} 
                        className="hidden" 
                        onChange={e => handleFileChange(e, item.field)} 
                      />
                    </label>
                  </div>
                  {item.description && <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">{item.description}</p>}
                </div>
              ))}
            </div>
          </section>

          {/* Brand Settings Section */}
          <section className="bg-white p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50 space-y-8 col-span-1 lg:col-span-2">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-6">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500">
                <Icons.Palette className="w-5 h-5" />
              </div>
              <h3 className="text-[11px] font-black uppercase tracking-[0.4em] text-slate-800">Brand Synthesis Control</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {/* Color Controls */}
              <div className="col-span-1 lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
                {[
                  { label: 'Brand Primary', field: 'brand_color' },
                  { label: 'Brand Accent', field: 'accent_color' },
                  { label: 'Success Shade', field: 'success_color' },
                  { label: 'Emergency Shade', field: 'error_color' },
                  { label: 'Warning Tint', field: 'warning_color' },
                  { label: 'Information Tint', field: 'info_color' },
                  { label: 'Heading Color', field: 'heading_text_color' },
                  { label: 'Body Text Color', field: 'body_text_color' },
                ].map((color) => (
                  <div key={color.field} className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">{color.label}</label>
                    <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100">
                      <input 
                        type="color" 
                        value={data[color.field] || '#000000'}
                        onChange={e => setData({ ...data, [color.field]: e.target.value })}
                        className="w-10 h-10 rounded-xl cursor-copy border-none bg-transparent"
                      />
                      <input 
                        type="text" 
                        value={data[color.field] || '#000000'}
                        onChange={e => setData({ ...data, [color.field]: e.target.value })}
                        className="flex-1 bg-transparent border-none text-[10px] font-mono font-black text-slate-600 focus:ring-0 p-0"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Font & Preloader */}
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Heading Font</label>
                  <select 
                    value={data.heading_font || 'Inter'}
                    onChange={e => setData({ ...data, heading_font: e.target.value })}
                    className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-700 shadow-sm"
                  >
                    {['Inter', 'Roboto', 'Poppins', 'Montserrat', 'Playfair Display', 'Merriweather'].map(f => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Body Font</label>
                  <select 
                    value={data.body_font || 'Inter'}
                    onChange={e => setData({ ...data, body_font: e.target.value })}
                    className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-700 shadow-sm"
                  >
                    {['Inter', 'Roboto', 'Open Sans', 'Lato', 'Raleway'].map(f => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                
                <div className="pt-4 space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Pre-Loader Icon</label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-white border border-slate-200 rounded-2xl overflow-hidden flex items-center justify-center shadow-inner shrink-0 text-[10px] font-black text-slate-300 text-center px-1">
                      {data.preloader_icon ? (
                         data.preloader_icon.includes('{') ? (
                          <div className="flex flex-col items-center">
                            <FileText className="w-4 h-4 text-primary" />
                            <span className="text-[8px]">JSON</span>
                          </div>
                        ) : (
                          <img src={data.preloader_icon} alt="" className="w-full h-full object-contain" />
                        )
                      ) : (
                        <span>EMPTY</span>
                      )}
                    </div>
                    <label className="flex-1 h-12 bg-white border border-slate-200 rounded-xl flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-50 transition-colors shadow-sm">
                      <Upload className="w-3 h-3 text-slate-400" />
                      <span className="text-[8px] font-black uppercase tracking-widest text-slate-600">Icon</span>
                      <input 
                        type="file" 
                        accept="image/*,.json" 
                        className="hidden" 
                        onChange={e => handleFileChange(e, 'preloader_icon')} 
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Smart AI Section */}
          <section className="bg-white p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50 space-y-8 col-span-1 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-100 pb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-indigo-500" />
                </div>
                <h3 className="text-[11px] font-black uppercase tracking-[0.4em] text-slate-800">Smart AI Engine</h3>
              </div>
              <button 
                type="button"
                onClick={() => setData({ ...data, enable_smart_ai: data.enable_smart_ai ? 0 : 1 })}
                className={cn(
                  "w-14 h-8 rounded-full p-1 transition-all duration-300",
                  data.enable_smart_ai ? "bg-indigo-500" : "bg-slate-200"
                )}
              >
                <div className={cn(
                  "w-6 h-6 bg-white rounded-full transition-all shadow-sm flex items-center justify-center",
                  data.enable_smart_ai ? "translate-x-6" : "translate-x-0"
                )}>
                  <Sparkles className={cn("w-3 h-3", data.enable_smart_ai ? "text-indigo-500" : "text-slate-400")} />
                </div>
              </button>
            </div>

            {data.enable_smart_ai === 1 && (
              <div className="animate-in fade-in slide-in-from-top-4 duration-500 space-y-8">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Gemini API Keys Pool</label>
                    <button 
                      type="button" 
                      onClick={() => {
                        let keys = [];
                        try { keys = JSON.parse(data.gemini_api_keys || '[]'); } catch (e) {}
                        keys.push({ key: '', active: true, balance: 100 });
                        setData({ ...data, gemini_api_keys: JSON.stringify(keys) });
                      }}
                      className="h-8 px-4 rounded-xl bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-indigo-100 transition-colors"
                    >
                      <Plus className="w-3 h-3" /> Add Key
                    </button>
                  </div>
                  
                  <div className="space-y-4">
                    {(() => {
                      let keys: any[] = [];
                      try { keys = JSON.parse(data.gemini_api_keys || '[]'); } catch (e) {}
                      if (!Array.isArray(keys)) keys = [];
                      
                      return keys.length === 0 ? (
                        <div className="p-8 border border-dashed border-slate-200 rounded-3xl text-center">
                          <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">No API Keys configured. Add a key to enable AI features.</p>
                        </div>
                      ) : (
                        keys.map((k, idx) => (
                          <div key={idx} className="flex flex-col md:flex-row items-center gap-4 bg-slate-50 p-4 rounded-3xl border border-slate-200/60">
                            <input 
                              type="text" 
                              value={k.key}
                              onChange={(e) => {
                                const newKeys = [...keys];
                                newKeys[idx].key = e.target.value;
                                setData({ ...data, gemini_api_keys: JSON.stringify(newKeys) });
                              }}
                              placeholder="AIzaSy..."
                              className="flex-1 h-12 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-sm"
                            />
                            
                            <div className="flex items-center gap-6 shrink-0 bg-white h-12 px-5 rounded-2xl border border-slate-200 shadow-sm">
                              <div className="flex items-center gap-2">
                                <div className={cn("w-2 h-2 rounded-full", k.active ? "bg-success" : "bg-red-500", "animate-pulse")} />
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{k.active ? 'Active' : 'Offline'}</span>
                              </div>
                              <div className="w-[1px] h-4 bg-slate-200" />
                              <div className="flex items-center gap-2">
                                <Activity className="w-3 h-3 text-indigo-400" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{k.balance}% Remaining</span>
                              </div>
                            </div>
                            
                            <button 
                              type="button"
                              onClick={() => {
                                const newKeys = [...keys];
                                newKeys.splice(idx, 1);
                                setData({ ...data, gemini_api_keys: JSON.stringify(newKeys) });
                              }}
                              className="w-12 h-12 flex items-center justify-center shrink-0 bg-white border border-slate-200 text-red-500 rounded-2xl hover:bg-red-50 hover:border-red-200 transition-colors shadow-sm"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="pt-8">
           <button 
             type="submit" 
             disabled={saving}
             className="w-full lg:w-max px-12 h-20 bg-slate-900 text-white rounded-3xl font-black text-[11px] uppercase tracking-[0.4em] shadow-2xl hover:bg-black transition-all transform hover:-translate-y-1 active:scale-[0.98] flex items-center justify-center gap-4 disabled:opacity-50"
           >
             {saving ? (
               <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
             ) : (
               <Database className="w-5 h-5" />
             )}
             {saving ? 'Saving...' : 'Save Settings'}
           </button>
        </div>
      </form>
    </div>
  );
}

function SMTPSettingsManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [data, setData] = useState<any>({
    host: '', port: 587, username: '', password: '', encryption: 'TLS', from_name: '', from_email: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/smtp-settings').then(res => res.json()).then(json => {
      if (json.status === 'success' && json.data) setData(json.data);
      setLoading(false);
    });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/smtp-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if ((await res.json()).status === 'success') {
        showAlert('Success', 'SMTP configuration locked and loaded.', 'success');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to synchronize SMTP settings.', 'danger');
    }
    setSaving(false);
  };

  if (loading) return (<div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-1/4"></div>
      <div className="h-4 bg-slate-200 rounded w-1/3"></div>
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100/50">
        <div className="space-y-4">
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        </div>
      </div>
    </div>);

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
      <div className="space-y-1">
        <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">SMTP Settings</h2>
        <p className="text-slate-500 text-sm font-medium">Gateway for all automated communication and clinical alerts.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50 space-y-8 max-w-4xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">SMTP Host</label>
            <input 
              type="text" required value={data.host || ''}
              onChange={e => setData({ ...data, host: e.target.value })}
              className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-mono shadow-sm"
              placeholder="smtp.example.com"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">SMTP Port</label>
            <input 
              type="number" required value={data.port || 0}
              onChange={e => setData({ ...data, port: parseInt(e.target.value) })}
              className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all shadow-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Username / Email</label>
            <input 
              type="text" value={data.username || ''}
              onChange={e => setData({ ...data, username: e.target.value })}
              className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all shadow-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Password</label>
            <div className="relative">
              <input 
                type="password" value={data.password || ''}
                onChange={e => setData({ ...data, password: e.target.value })}
                className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all shadow-sm"
              />
              <Lock className="absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Encryption</label>
            <select 
              value={data.encryption || ''}
              onChange={e => setData({ ...data, encryption: e.target.value })}
              className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
            >
              <option value="none">None</option>
              <option value="SSL">SSL</option>
              <option value="TLS">TLS</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Sender Name</label>
            <input 
              type="text" value={data.from_name || ''}
              onChange={e => setData({ ...data, from_name: e.target.value })}
              className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 shadow-sm"
            />
          </div>
          <div className="md:col-span-2 space-y-2">
            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Sender Email</label>
            <input 
              type="email" value={data.from_email || ''}
              pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
              onChange={e => setData({ ...data, from_email: e.target.value })}
              className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 shadow-sm"
            />
          </div>
        </div>

        <button 
          type="submit" disabled={saving}
          className="w-full lg:w-max px-12 h-16 bg-slate-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.4em] shadow-2xl hover:bg-black transition-all transform hover:-translate-y-1 active:scale-[0.98] flex items-center justify-center gap-4 disabled:opacity-50"
        >
          {saving ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Server className="w-4 h-4" />}
          Update Communication Location
        </button>
      </form>
    </div>
  );
}

function EmailTemplatesManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);

  const defaultTemplates = [
    {
      id: 'welcome_mail',
      name: 'Welcome Mail',
      subject: 'Welcome to [OrgName] - Let\'s get started!',
      body: 'Hi {{name}},\n\nWelcome to [OrgName]. We are excited to have you on board. Your account has been created successfully.\n\nYou can now log in and explore our services.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to new users/caregivers upon registration.'
    },
    {
      id: 'verified_mail',
      name: 'Verified Mail',
      subject: 'Profile Verified - [OrgName]',
      body: 'Hello {{name}},\n\nYour profile has been successfully verified by our administration team. You are now a trusted provider in our network.\n\nKeep providing excellent care!\n\nBest,\n[OrgName] Verification Team',
      description: 'Sent when a caregiver is approved by admin.'
    },
    {
      id: 'password_reset',
      name: 'Password Reset',
      subject: 'Reset Your Password',
      body: 'Hello {{name}},\n\nYou requested a password reset. Click the link below to set a new password:\n\n{{reset_link}}\n\nIf you didn\'t request this, please ignore this email.',
      description: 'Standard security mail for password recovery.'
    }
  ];

  useEffect(() => {
    fetch('/api/email-templates')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && json.data && json.data.length > 0) {
          setTemplates(json.data);
        } else {
          setTemplates(defaultTemplates);
        }
        setLoading(false);
      })
      .catch(() => {
        setTemplates(defaultTemplates);
        setLoading(false);
      });
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/email-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingTemplate)
      });
      const json = await res.json();
      if (json.status === 'success') {
        setTemplates(prev => prev.map(t => t.id === editingTemplate.id ? editingTemplate : t));
        setEditingTemplate(null);
        showAlert('Success', 'Template evolution synchronized.', 'success');
      }
    } catch (e) {
      console.error(e);
      // Fallback for demo/missing API
      setTemplates(prev => prev.map(t => t.id === editingTemplate.id ? editingTemplate : t));
      setEditingTemplate(null);
      showAlert('Success', 'Template updated (Local state).', 'success');
    }
    setSaving(false);
  };

  if (loading) return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-1/4"></div>
      <div className="h-4 bg-slate-200 rounded w-1/3"></div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-10">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} className="bg-white rounded-3xl p-6 h-48 border border-slate-100" />
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20 overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1">
          <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">Email Templates</h2>
          <p className="text-slate-500 text-sm font-medium">Communication matrix for automated platform interaction.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {templates.map(template => (
          <div key={template.id} className="bg-white rounded-[32px] border border-slate-200 shadow-sm p-8 group transition-all hover:shadow-xl hover:-translate-y-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-primary/5 flex items-center justify-center">
                  <Mail className="w-5 h-5 text-primary" />
                </div>
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest italic">{template.name}</h3>
              </div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest leading-relaxed mb-6">{template.description}</p>
            </div>
            <button 
              onClick={() => setEditingTemplate({ ...template })}
              className="w-full h-12 bg-slate-50 border border-slate-200 text-slate-900 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all flex items-center justify-center gap-3"
            >
              <Pencil className="w-3 h-3" />
              Tune Architecture
            </button>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {editingTemplate && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 sm:p-20">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEditingTemplate(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xl"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-4xl bg-white rounded-[40px] shadow-2xl shadow-black/20 overflow-hidden"
            >
              <form onSubmit={handleSave} className="flex flex-col h-[85vh]">
                <div className="px-10 py-8 border-b border-slate-100 flex items-center justify-between shrink-0">
                  <div className="space-y-1">
                    <h3 className="text-xl font-black text-slate-900 italic tracking-tight">Modify Communication Node</h3>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{editingTemplate.name}</p>
                  </div>
                  <button type="button" onClick={() => setEditingTemplate(null)} className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-all flex items-center justify-center">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="flex-1 p-10 overflow-y-auto custom-scrollbar space-y-8">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between ml-1">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Email Body (HTML Supported)</label>
                      <span className="text-[9px] font-bold text-primary uppercase">Tokens: {'{{name}}, {{date}}, {{time}}, {{otp}}'}</span>
                    </div>
                    <textarea 
                      required value={editingTemplate.body}
                      onChange={e => setEditingTemplate({ ...editingTemplate, body: e.target.value })}
                      className="w-full h-80 bg-slate-50 border border-slate-200 rounded-2xl p-6 text-sm font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all resize-none"
                    />
                  </div>
                </div>

                <div className="px-10 py-8 border-t border-slate-100 bg-slate-50/50 shrink-0">
                  <button 
                    type="submit" disabled={saving}
                    className="w-full h-16 bg-slate-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.4em] shadow-xl shadow-slate-900/20 hover:bg-black transition-all transform active:scale-95 flex items-center justify-center gap-4"
                  >
                    {saving ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save className="w-4 h-4" />}
                    Lock Template Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BackupRestoreManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [backups, setBackups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchBackups();
  }, []);

  const fetchBackups = () => {
    fetch('/api/backups').then(res => res.json()).then(json => {
      if (json.status === 'success') setBackups(json.data);
      setLoading(false);
    });
  };

  const triggerBackup = async () => {
    setProcessing(true);
    try {
      const res = await fetch('/api/backups/trigger', { method: 'POST' });
      const json = await res.json();
      if (json.status === 'success') {
        fetchBackups();
        showAlert('Backup Created', json.message, 'success');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Backup failed.', 'danger');
    }
    setProcessing(false);
  };

  const restoreBackup = async (id: number) => {
    showConfirm(
      'System Restore',
      'WARNING: Restoring will overwrite existing relational state with the snapshot data. Continue?',
      async () => {
        setProcessing(true);
        try {
          const res = await fetch(`/api/backups/restore/${id}`, { method: 'POST' });
          const json = await res.json();
          if (json.status === 'success') {
            showAlert('Success', json.message, 'success');
          } else {
            showAlert('Restore Failed', json.message || 'Unknown error', 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Network fault during restore.', 'danger');
        }
        setProcessing(false);
      }
    );
  };

  const deleteBackup = async (id: number) => {
    showConfirm(
      'Delete Backup',
      'Are you sure you want to delete this backup signature?',
      async () => {
        setProcessing(true);
        try {
          const res = await fetch(`/api/backups/${id}`, { method: 'DELETE' });
          const json = await res.json();
          if (json.status === 'success') {
            fetchBackups();
            showAlert('Deleted', 'Snapshot signature removed.', 'success');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Deletion failed.', 'danger');
        }
        setProcessing(false);
      }
    );
  };

  if (loading) return (<div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-1/4"></div>
      <div className="h-4 bg-slate-200 rounded w-1/3"></div>
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100/50">
        <div className="space-y-4">
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        </div>
      </div>
    </div>);

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
      <div className="flex items-end justify-between gap-6 flex-wrap">
        <div className="space-y-1">
          <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">Data Management</h2>
          <p className="text-slate-500 text-sm font-medium">Coordinate snapshots and recovery operations for the relational core.</p>
        </div>
        <button 
          onClick={triggerBackup} disabled={processing}
          className="px-8 h-16 bg-primary text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.4em] shadow-xl shadow-primary/20 hover:brightness-110 transition-all flex items-center gap-3 disabled:opacity-50"
        >
          {processing ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <HardDrive className="w-4 h-4" />}
          Trigger Manual Snapshot
        </button>
      </div>

      <div className="bg-white rounded-[40px] border border-slate-200 overflow-hidden shadow-2xl shadow-slate-200/50">
        <div className="p-8 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
          <History className="w-5 h-5 text-slate-400" />
          <h3 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800">Snapshot Integrity History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left border-b border-slate-50">
                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Snapshot Signature</th>
                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Volume</th>
                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Temporal Marker</th>
                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Status</th>
                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em] text-right">Logic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 text-[13px] font-bold text-slate-600">
              {backups.length > 0 ? backups.map((backup) => (
                <tr key={backup.id} className="hover:bg-slate-50/50 transition-all group">
                  <td className="px-10 py-6 font-mono text-primary group-hover:pl-11 transition-all italic">{backup.filename}</td>
                  <td className="px-10 py-6">{backup.size}</td>
                  <td className="px-10 py-6">{formatDate(backup.created_at)}</td>
                  <td className="px-10 py-6">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success/10 text-success text-[10px] uppercase font-black tracking-widest border border-success/10">
                      <ShieldCheck className="w-3 h-3" />
                      {backup.status}
                    </span>
                  </td>
                  <td className="px-10 py-6 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <button 
                        onClick={() => restoreBackup(backup.id)}
                        disabled={processing}
                        className="inline-flex items-center gap-2 px-6 py-2 rounded-xl bg-slate-900 text-white text-[10px] uppercase font-black tracking-widest hover:bg-black transition-all disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                      <button 
                        onClick={() => deleteBackup(backup.id)}
                        disabled={processing}
                        className="p-2.5 bg-slate-50 text-slate-400 rounded-xl hover:text-emergency hover:bg-emergency/5 transition-all outline-none opacity-0 group-hover:opacity-100 disabled:opacity-30"
                        title="Delete Signature"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={5} className="px-10 py-20 text-center text-slate-400">
                    <div className="flex flex-col items-center gap-4 italic">
                      <Database className="w-10 h-10 opacity-20" />
                      No snapshot records found in primary cluster memory.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function CaregiverManager({ showConfirm, showAlert, triggerEmail, onRefreshStats }: { 
  showConfirm: any, 
  showAlert: any,
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>,
  onRefreshStats?: () => void
}) {
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showTrash, setShowTrash] = useState(false);

  const fetchCaregivers = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/caregivers?trashed=${showTrash}`);
      const data = await res.json();
      if (data.status === 'success') setCaregivers(data.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    fetchCaregivers();
  }, [showTrash]);

  const toggleVerify = async (id: number, current: number) => {
    try {
      setCaregivers(prev => prev.map(c => c.id === id ? { ...c, is_verified: current ? 0 : 1 } : c));
      const res = await fetch(`/api/caregivers/${id}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_verified: current ? 0 : 1 })
      });
      if ((await res.json()).status === 'success') {
        onRefreshStats?.();
      } else {
        setCaregivers(prev => prev.map(c => c.id === id ? { ...c, is_verified: current } : c));
      }
    } catch (e) { 
      console.error(e); 
      setCaregivers(prev => prev.map(c => c.id === id ? { ...c, is_verified: current } : c));
    }
  };

  const toggleActiveCaregiver = async (id: number, current: number) => {
    try {
      setCaregivers(prev => prev.map(c => c.id === id ? { ...c, is_active: current ? 0 : 1 } : c));
      const res = await fetch(`/api/caregivers/${id}/active`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: current ? 0 : 1 })
      });
      if ((await res.json()).status === 'success') {
        onRefreshStats?.();
      } else {
        setCaregivers(prev => prev.map(c => c.id === id ? { ...c, is_active: current } : c));
      }
    } catch (e) { 
      console.error(e); 
      setCaregivers(prev => prev.map(c => c.id === id ? { ...c, is_active: current } : c));
    }
  };

  const handleDelete = async (id: number) => {
    showConfirm(
      "Archive Caregiver Identity?",
      "This record will be moved to the digital vault (Trash) and removed from public discovery. You can restore it later if required.",
      async () => {
        try {
          const response = await fetch(`/api/caregivers/${id}`, { method: 'DELETE' });
          const json = await response.json();
          if (json.status === 'success') {
            showAlert("Action Complete", "Identity record archived successfully.", "success");
            fetchCaregivers();
            onRefreshStats?.();
          }
        } catch (e) {
          console.error(e);
          showAlert("Transmission Error", "Could not complete archive request.", "danger");
        }
      }
    );
  };

  const handleRestore = async (id: number) => {
    try {
      const response = await fetch(`/api/caregivers/${id}/restore`, { method: 'POST' });
      const json = await response.json();
      if (json.status === 'success') {
        showAlert("Success", "Caregiver identity restored successfully.", "success");
        fetchCaregivers();
        onRefreshStats?.();
      }
    } catch (e) {
      console.error(e);
      showAlert("Error", "Could not restore record.", "danger");
    }
  };

  const handlePermanentDelete = (id: number) => {
    showConfirm(
      "PERMANENT ELIMINATION?",
      "WARNING: This action is IRREVERSIBLE. All linked datasets (profiles, location, speciality etc.) will be permanently deleted from the core ledger.",
      async () => {
        try {
          const response = await fetch(`/api/caregivers/${id}/permanent`, { method: 'DELETE' });
          const json = await response.json();
          if (json.status === 'success') {
            showAlert("Identity Purged", "Record permanently removed from system.", "success");
            fetchCaregivers();
          }
        } catch (e) {
          console.error(e);
          showAlert("Error", "Network fault during elimination.", "danger");
        }
      }
    );
  };

  const handleEdit = (id: number) => {
    setEditingId(id);
    setIsAdding(true);
  };

  if (isAdding) {
    return (
      <CaregiverForm 
        onClose={() => {
          setIsAdding(false);
          setEditingId(null);
          fetchCaregivers();
        }}
        editingId={editingId}
        showConfirm={showConfirm}
        showAlert={showAlert}
        triggerEmail={triggerEmail}
      />
    );
  }

  const filteredCaregivers = caregivers.filter(c => 
    c.display_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.mobile.includes(searchTerm)
  );

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1">
          <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">Caregiver Ledger</h2>
          <p className="text-slate-500 text-sm font-medium">Manage and verify healthcare professionals and business entities.</p>
        </div>
        <button 
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-2 px-6 h-12 bg-primary text-white rounded-xl font-black text-[11px] uppercase tracking-widest shadow-lg shadow-primary/20 hover:brightness-110 transition-all transform active:scale-95"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      <div className="bg-white rounded-[40px] border border-slate-200 shadow-xl shadow-slate-200/50 overflow-hidden">
        <div className="px-10 py-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-slate-50/30">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-4 italic font-black">
              <span className="text-[11px] uppercase tracking-widest text-primary underline underline-offset-8 decoration-2">
                {caregivers.length} {showTrash ? 'Archived Vaults' : 'Registered Providers'}
              </span>
            </div>
            <button 
              onClick={() => setShowTrash(!showTrash)}
              className={cn(
                "h-10 px-6 rounded-xl flex items-center gap-3 transition-all font-black text-[9px] uppercase tracking-widest",
                showTrash 
                  ? "bg-emergency/10 text-emergency border border-emergency/20" 
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              )}
            >
              {showTrash ? <UserCheck className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
              {showTrash ? 'View Active' : 'View Trash'}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                placeholder={showTrash ? "Search Trash..." : "Search name/mobile..."}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="bg-white border border-slate-200 rounded-2xl py-3 pl-12 pr-6 text-xs font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all w-full md:w-64"
              />
            </div>
            <button 
              onClick={fetchCaregivers}
              className="p-3 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all shadow-sm"
            >
              <RotateCcw className="w-5 h-5 text-slate-500" />
            </button>
          </div>
        </div>
        
        {loading ? (
          <div className="p-8 space-y-4">
                 {Array(5).fill(0).map((_, i) => (
                   <div key={i} className="h-16 bg-slate-50 rounded-2xl animate-pulse flex items-center px-6 gap-4">
                     <div className="w-10 h-10 bg-slate-200 rounded-xl" />
                     <div className="flex-1 space-y-2">
                       <div className="h-4 bg-slate-200 rounded w-1/3" />
                       <div className="h-3 bg-slate-100 rounded w-1/4" />
                     </div>
                   </div>
                 ))}
               </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1000px]">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Provider</th>
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Type</th>
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredCaregivers.map(caregiver => {
                  const TypeIcon = (caregiver.type_icon && (Icons as any)[caregiver.type_icon]) 
                    ? (Icons as any)[caregiver.type_icon] 
                    : UserCircle;

                  return (
                  <tr key={caregiver.id} className="hover:bg-slate-50/50 transition-all group">
                    <td className="px-10 py-6">
                      <div className="flex items-center gap-5">
                        <div className="w-14 h-14 bg-slate-100 rounded-full flex items-center justify-center text-primary font-black text-xl border border-slate-200/50 overflow-hidden shrink-0 shadow-inner group-hover:scale-105 transition-transform duration-500">
                          {caregiver.display_image ? (
                            <img src={caregiver.display_image} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <TypeIcon className="w-8 h-8 text-slate-300" strokeWidth={2} />
                          )}
                        </div>
                        <div>
                          <h4 className="font-black text-slate-900 text-lg tracking-tight leading-none">
                            {caregiver.type_name?.includes('Individual') && caregiver.salutation_name && <span className="text-primary text-xs mr-1">{caregiver.salutation_name}</span>}
                            {caregiver.display_name}
                          </h4>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-2">{caregiver.mobile}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-10 py-6">
                      <div className="space-y-2">
                        <Badge variant="neutral" className="h-6 font-black uppercase text-[8px] tracking-widest px-3 rounded-lg bg-slate-100 text-slate-600 inline-flex items-center gap-1.5 w-max">
                          {caregiver.type_name?.includes('Diagnostic') ? <Microscope className="w-3 h-3" /> :
                           caregiver.type_name?.includes('Hospital') || caregiver.type_name?.includes('Clinic') ? <Hospital className="w-3 h-3" /> :
                           caregiver.type_name?.includes('Drug') || caregiver.type_name?.includes('Pharmacy') ? <Pill className="w-3 h-3" /> :
                           caregiver.type_name?.includes('Ambulance') ? <Truck className="w-3 h-3" /> :
                           caregiver.type_name?.includes('Mortuary') ? <Skull className="w-3 h-3" /> :
                           <UserCircle className="w-3 h-3" />}
                          {caregiver.type_name}
                        </Badge>
                          <div className="flex flex-col gap-1.5 translate-y-1">
                            <div className={cn(
                              "text-[8px] font-black uppercase tracking-[0.1em] px-2 py-1 rounded w-max flex items-center gap-1.5",
                              caregiver.is_verified 
                                ? "bg-success/10 text-success border border-success/10" 
                                : "bg-amber-500/10 text-amber-600 border border-amber-500/10"
                            )}>
                              {caregiver.is_verified ? <CheckCircle className="w-2.5 h-2.5" /> : <AlertCircle className="w-2.5 h-2.5" />}
                              {caregiver.is_verified ? 'Verified' : 'Pending'}
                            </div>

                            {caregiver.last_seen && new Date(caregiver.last_seen).getTime() > Date.now() - 5 * 60000 && (
                              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50 border border-slate-100 rounded text-[7px] font-black text-slate-400 uppercase tracking-widest w-max">
                                <div className="w-1 h-1 rounded-full bg-success animate-pulse" />
                                Online
                              </div>
                            )}
                          </div>
                      </div>
                    </td>
                    <td className="px-10 py-6">
                      <div className="flex flex-col gap-2 justify-center">
                        <button 
                          onClick={() => toggleVerify(caregiver.id, caregiver.is_verified)}
                          className={cn(
                            "flex items-center gap-3 transition-all p-1.5 rounded-lg hover:bg-slate-100 w-max group/status",
                            caregiver.is_verified ? "text-success" : "text-slate-300"
                          )}
                          title={caregiver.is_verified ? "Revoke Approval" : "Approve Provider"}
                        >
                          {caregiver.is_verified ? <ToggleRight className="w-7 h-7" /> : <ToggleLeft className="w-7 h-7" />}
                          <span className={cn(
                            "text-[10px] font-black uppercase tracking-[0.2em] transition-colors",
                            caregiver.is_verified ? "text-success" : "text-slate-400"
                          )}>Verification</span>
                        </button>
                        <button 
                          onClick={() => toggleActiveCaregiver(caregiver.id, caregiver.is_active)}
                          className={cn(
                            "flex items-center gap-3 transition-all p-1.5 rounded-lg hover:bg-slate-100 w-max group/status",
                            caregiver.is_active ? "text-primary" : "text-slate-300"
                          )}
                          title={caregiver.is_active ? "Set as Hidden" : "Set as Visible"}
                        >
                          {caregiver.is_active ? <ToggleRight className="w-7 h-7" /> : <ToggleLeft className="w-7 h-7" />}
                          <span className={cn(
                            "text-[10px] font-black uppercase tracking-[0.2em] transition-colors",
                            caregiver.is_active ? "text-primary/80" : "text-slate-400"
                          )}>Platform Status</span>
                        </button>
                      </div>
                    </td>
                    <td className="px-10 py-6">
                      <div className="flex items-center justify-end gap-3 text-right">
                        {showTrash ? (
                          <>
                            <button 
                              onClick={() => handleRestore(caregiver.id)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-success hover:border-success/20 transition-all shadow-sm"
                              title="Restore Identity"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handlePermanentDelete(caregiver.id)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-emergency hover:border-emergency/20 transition-all shadow-sm"
                              title="Super Admin: Purge Record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button 
                              onClick={() => handleEdit(caregiver.id)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-primary hover:border-primary/20 transition-all shadow-sm"
                              title="Edit Provider"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleDelete(caregiver.id)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-emergency hover:border-emergency/20 transition-all shadow-sm"
                              title="Delete Provider"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function NotificationManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    message: '',
    type: 'info',
    targetType: 'all',
    expiresAt: ''
  });
  const [saving, setSaving] = useState(false);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/notifications');
      const json = await res.json();
      if (json.status === 'success') setNotifications(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const json = await res.json();
      if (json.status === 'success') {
        showAlert('Success', 'Broadcast signal deployed to cluster.', 'success');
        setIsAdding(false);
        setFormData({ title: '', message: '', type: 'info', targetType: 'all', expiresAt: '' });
        fetchNotifications();
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to transmit broadcast.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const toggleNotification = async (id: number, current: number) => {
    try {
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_active: !current } : n));
      const res = await fetch(`/api/admin/notifications/${id}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !current })
      });
      if ((await res.json()).status !== 'success') {
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_active: current } : n));
      }
    } catch (e) { 
      console.error(e); 
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_active: current } : n));
    }
  };

  const handleDelete = async (id: number) => {
    showConfirm(
      'Permanent Deletion',
      'Purge this broadcast record from system history?',
      async () => {
        try {
          const res = await fetch(`/api/admin/notifications/${id}`, { method: 'DELETE' });
          if ((await res.json()).status === 'success') fetchNotifications();
        } catch (e) { console.error(e); }
      }
    );
  };

  if (loading) return (<div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-1/4"></div>
      <div className="h-4 bg-slate-200 rounded w-1/3"></div>
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100/50">
        <div className="space-y-4">
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        </div>
      </div>
    </div>);

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1">
          <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">Broadcast Control</h2>
          <p className="text-slate-500 text-sm font-medium">Manage global alert signals and push communications across the node network.</p>
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className={cn(
            "flex items-center gap-2 px-6 h-12 rounded-xl font-black text-[11px] uppercase tracking-widest shadow-lg transition-all transform active:scale-95",
            isAdding ? "bg-white border border-slate-200 text-slate-500" : "bg-primary text-white shadow-primary/20"
          )}
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      {isAdding && (
        <form onSubmit={handleSubmit} className="bg-white p-10 rounded-[40px] border-2 border-primary/20 shadow-2xl shadow-primary/10 space-y-8 animate-in zoom-in-95 duration-300">
           <h3 className="text-[11px] font-black uppercase tracking-[0.4em] text-primary border-b border-primary/10 pb-6 flex items-center gap-3">
             <Zap className="w-4 h-4 fill-primary" />
             Transmit Broad-Spectrum Message
           </h3>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Signal Title</label>
                <input 
                  type="text" required value={formData.title}
                  onChange={e => setFormData({...formData, title: e.target.value})}
                  placeholder="e.g. System Maintenance Alert"
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:border-primary transition-all"
                />
              </div>

              <div className="space-y-3">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Alert Classification</label>
                <div className="grid grid-cols-2 gap-2">
                  {['info', 'alert', 'promotion', 'system'].map(t => (
                    <button
                      key={t} type="button"
                      onClick={() => setFormData({...formData, type: t})}
                      className={cn(
                        "h-12 border rounded-xl text-[10px] font-black uppercase tracking-widest transition-all capitalize",
                        formData.type === t ? "bg-slate-900 border-black text-white" : "bg-white border-slate-200 text-slate-400 hover:border-slate-300"
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2 space-y-3 relative">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Message Payload</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ta = document.getElementById('broadcast-message') as HTMLTextAreaElement;
                        if (!ta) return;
                        const start = ta.selectionStart;
                        const end = ta.selectionEnd;
                        const selected = formData.message.substring(start, end);
                        const url = window.prompt("Enter hyperlink URL:");
                        if (url) {
                          const replacement = `<a href="${url}" target="_blank" rel="noopener noreferrer">${selected || 'Link text'}</a>`;
                          const newText = formData.message.substring(0, start) + replacement + formData.message.substring(end);
                          setFormData({...formData, message: newText});
                        }
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors"
                      title="Insert Hyperlink"
                    >
                      <Icons.Link className="w-3.5 h-3.5" />
                      <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">Link</span>
                    </button>
                    <SmartAIAssistant 
                      currentText={formData.message} 
                      onApply={(text) => setFormData({ ...formData, message: text })} 
                      contextPrompt="Write an engaging push notification or broadcast message."
                    />
                  </div>
                </div>
                <textarea 
                  id="broadcast-message"
                  required value={formData.message}
                  onChange={e => setFormData({...formData, message: e.target.value})}
                  rows={4}
                  placeholder="Enter the transmission content..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-3xl p-6 text-sm font-bold text-slate-700 focus:outline-none focus:border-primary transition-all resize-none"
                />
              </div>

              <div className="md:col-span-2 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest block mb-4">Live Preview</label>
                <div className={cn(
                  "p-6 rounded-2xl border max-w-sm ml-auto mr-auto shadow-sm",
                  formData.type === 'alert' ? "bg-emergency/10 border-emergency/20 text-emergency" : 
                  formData.type === 'promotion' ? "bg-amber-100 border-amber-200 text-amber-600" :
                  "bg-primary/10 border-primary/20 text-primary"
                )}>
                  <div className="flex gap-4">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-white/50 border",
                      formData.type === 'alert' ? "border-emergency/20 text-emergency" : 
                      formData.type === 'promotion' ? "border-amber-200 text-amber-600" :
                      "border-primary/20 text-primary"
                    )}>
                      {formData.type === 'alert' ? <AlertTriangle className="w-5 h-5" /> : <Info className="w-5 h-5" />}
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-[13px] uppercase tracking-tight">{formData.title || 'Signal Title'}</h4>
                      <div 
                        className="text-[11px] font-bold text-slate-700 mt-1 [&>a]:text-primary [&>a]:underline hover:[&>a]:opacity-80"
                        dangerouslySetInnerHTML={{ __html: formData.message || 'Transmission content will appear here...' }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Target Audience</label>
                <select 
                  value={formData.targetType}
                  onChange={e => setFormData({...formData, targetType: e.target.value})}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none transition-all"
                >
                  <option value="all">Global (All Users)</option>
                  <option value="beneficiary">Beneficiaries Only</option>
                  <option value="caregiver">Caregivers Only</option>
                </select>
              </div>

              <div className="space-y-3">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Expiration Temporal Marker (Optional)</label>
                <input 
                  type="datetime-local" value={formData.expiresAt}
                  onChange={e => setFormData({...formData, expiresAt: e.target.value})}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none transition-all"
                />
              </div>
           </div>

           <div className="pt-4 flex items-center justify-end gap-6">
              <button 
                type="submit" disabled={saving}
                className="px-12 h-16 bg-primary text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.4em] shadow-xl shadow-primary/20 hover:brightness-110 transition-all flex items-center gap-4 disabled:opacity-50"
              >
                {saving ? <RotateCcw className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5 fill-white/20" />}
                {saving ? 'Transmitting...' : 'Broadcast to Cluster'}
              </button>
           </div>
        </form>
      )}

      <div className="bg-white rounded-[40px] border border-slate-200 overflow-hidden shadow-2xl shadow-slate-200/50">
        <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-4">
             <History className="w-5 h-5 text-slate-400" />
             <h3 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800">Transmission History</h3>
          </div>
          <button 
            onClick={fetchNotifications}
            className="p-3 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
          >
            <RotateCcw className="w-4 h-4 text-slate-400" />
          </button>
        </div>
        <div className="overflow-x-auto">
           <table className="w-full border-collapse min-w-[800px]">
              <thead>
                <tr className="text-left border-b border-slate-50">
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Signal Output</th>
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Target</th>
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Temporal Info</th>
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">State</th>
                  <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] text-right">Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {notifications.length > 0 ? notifications.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/50 transition-all group">
                    <td className="px-10 py-6 max-w-sm">
                       <div className="flex gap-4">
                          <div className={cn(
                            "w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border",
                            n.type === 'alert' ? "bg-emergency/10 border-emergency/20 text-emergency" : 
                            n.type === 'promotion' ? "bg-amber-100 border-amber-200 text-amber-600" :
                            "bg-primary/10 border-primary/20 text-primary"
                          )}>
                             {n.type === 'alert' ? <AlertTriangle className="w-5 h-5" /> : <Info className="w-5 h-5" />}
                          </div>
                          <div>
                            <h4 className="font-black text-slate-900 text-[13px] uppercase tracking-tight">{n.title}</h4>
                            <div 
                              className="text-[11px] font-bold text-slate-500 mt-1 line-clamp-1 [&>a]:text-primary [&>a]:underline hover:[&>a]:opacity-80"
                              dangerouslySetInnerHTML={{ __html: n.message }}
                            />
                          </div>
                       </div>
                    </td>
                    <td className="px-10 py-6">
                       <Badge variant="neutral" className="uppercase text-[9px] font-black tracking-widest">{n.target_type}</Badge>
                    </td>
                    <td className="px-10 py-6">
                       <div className="text-[10px] font-bold text-slate-400 uppercase space-y-1">
                          <p>Sent: {formatDate(n.created_at)}</p>
                          {n.expires_at && <p className="text-emergency">Expires: {formatDate(n.expires_at)}</p>}
                       </div>
                    </td>
                    <td className="px-10 py-6">
                       <button 
                        onClick={() => toggleNotification(n.id, n.is_active)}
                        className={cn(
                          "transition-all p-1 rounded-lg",
                          n.is_active ? "text-success" : "text-slate-200"
                        )}
                       >
                         {n.is_active ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8" />}
                       </button>
                    </td>
                    <td className="px-10 py-6 text-right">
                       <button 
                        onClick={() => handleDelete(n.id)}
                        className="p-2.5 bg-slate-50 text-slate-300 rounded-xl hover:text-emergency hover:bg-emergency/5 transition-all opacity-0 group-hover:opacity-100"
                       >
                         <Trash2 className="w-4 h-4" />
                       </button>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={5} className="px-10 py-20 text-center text-slate-300">
                      <p className="text-[11px] font-black uppercase tracking-[0.2em] italic">No active transmission signals in cache</p>
                    </td>
                  </tr>
                )}
              </tbody>
           </table>
        </div>
      </div>
    </div>
  );
}

function BeneficiaryManager({ showConfirm, showAlert, triggerEmail, onRefreshStats }: { 
  showConfirm: any, 
  showAlert: any,
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>,
  onRefreshStats?: () => void
}) {
  const { settings } = useOrg();
  const isOnlineEnv = useOnlineStatus();
  const formRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<any[]>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [formData, setFormData] = useState({ 
    salutation_id: '', 
    first_name: '', 
    last_name: '', 
    gender: '',
    mobile: '', 
    email: '', 
    dob: '', 
    blood_group_id: '', 
    pincode: '', 
    address: '', 
    city: '', 
    district: '', 
    state: '', 
    profile_photo: '',
    is_active: 1
  });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [cropperConfig, setCropperConfig] = useState<{
    show: boolean;
    image: string | null;
  }>({ show: false, image: null });

  const [searchTerm, setSearchTerm] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [beneficiariesRes, salutationsRes, bloodGroupsRes] = await Promise.all([
        fetch(`/api/beneficiaries${showTrash ? '?trashed=true' : ''}`),
        fetch('/api/salutations'),
        fetch('/api/blood-groups')
      ]);
      
      const [beneficiariesJson, salutationsJson, bloodGroupsJson] = await Promise.all([
        beneficiariesRes.json(),
        salutationsRes.json(),
        bloodGroupsRes.json()
      ]);

      if (beneficiariesJson.status === 'success') setItems(beneficiariesJson.data);
      if (salutationsJson.status === 'success') setSalutations(salutationsJson.data);
      if (bloodGroupsJson.status === 'success') setBloodGroups(bloodGroupsJson.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [showTrash]);

  const handlePincodeChange = async (pincode: string) => {
    setFormData(prev => ({ ...prev, pincode }));
    if (pincode.length === 6) {
      try {
        const res = await fetch(`/api/pincodes/${pincode}`);
        const json = await res.json();
        if (json.status === 'success') {
          setFormData(prev => ({
            ...prev,
            city: json.data.city,
            district: json.data.district,
            state: json.data.state
          }));
        }
      } catch (e) {
        console.error("Pincode lookup failed", e);
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCropperConfig({
          show: true,
          image: reader.result as string
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = (croppedBase64: string) => {
    setFormData(prev => ({ ...prev, profile_photo: croppedBase64 }));
    setCropperConfig({ show: false, image: null });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const method = editingId ? 'PUT' : 'POST';
      const url = editingId ? `/api/beneficiaries/${editingId}` : '/api/beneficiaries';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (data.status === 'success') {
        // Trigger Welcome Email for new beneficiaries
        if (!editingId && data.id && formData.email) {
          if (triggerEmail) {
            triggerEmail('welcome_mail', formData.email, {
              name: `${formData.first_name} ${formData.last_name}`,
              org: settings?.org_name || 'Our Healthcare Network'
            });
          }
        }

        setIsAdding(false);
        setEditingId(null);
        resetForm();
        fetchData();
        onRefreshStats?.();
        showAlert('Success', editingId ? 'Beneficiary record updated.' : 'Beneficiary registered to system.', 'success');
      } else {
        showAlert('Error', 'Action failed: ' + (data.message || 'Unknown error'), 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Network error', 'danger');
    }
  };

  const resetForm = () => {
    setFormData({ 
      salutation_id: '', 
      first_name: '', 
      last_name: '', 
      gender: '',
      mobile: '', 
      email: '', 
      dob: '', 
      blood_group_id: '', 
      pincode: '', 
      address: '', 
      city: '', 
      district: '', 
      state: '', 
      profile_photo: '',
      is_active: 1
    });
  };

  const handleToggleStatus = async (id: number, currentStatus: number) => {
    try {
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus ? 0 : 1 } : item));
      const res = await fetch(`/api/beneficiaries/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: currentStatus ? 0 : 1 })
      });
      if ((await res.json()).status === 'success') {
        onRefreshStats?.();
      } else {
        setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
      }
    } catch (e) { 
      console.error(e); 
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
    }
  };

  const handleToggleMobileVerified = async (id: number, currentStatus: number) => {
    try {
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_mobile_verified: currentStatus ? 0 : 1 } : item));
      const res = await fetch(`/api/beneficiaries/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_mobile_verified: currentStatus ? 0 : 1 })
      });
      if ((await res.json()).status !== 'success') {
        setItems(prev => prev.map(item => item.id === id ? { ...item, is_mobile_verified: currentStatus } : item));
      }
    } catch (e) { 
      console.error(e); 
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_mobile_verified: currentStatus } : item));
    }
  };

  const filteredItems = items.filter(item => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      (item.first_name || '').toLowerCase().includes(search) ||
      (item.last_name || '').toLowerCase().includes(search) ||
      (item.mobile || '').includes(search) ||
      (item.email || '').toLowerCase().includes(search)
    );
  });

  const handleToggleVerified = async (id: number, currentStatus: number) => {
    try {
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_verified: currentStatus ? 0 : 1 } : item));
      const res = await fetch(`/api/beneficiaries/${id}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_verified: currentStatus ? 0 : 1 })
      });
      if ((await res.json()).status === 'success') {
        onRefreshStats?.();
        showAlert('Verification Secured', `Identity status ${currentStatus ? 'removed' : 'authenticated'}.`, 'success');
      } else {
        setItems(prev => prev.map(item => item.id === id ? { ...item, is_verified: currentStatus } : item));
      }
    } catch (e) { 
      console.error(e);
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_verified: currentStatus } : item));
    }
  };

  const handleBeneficiaryDelete = async (id: number) => {
    console.log('Attempting to soft delete beneficiary:', id);
    showConfirm(
      'Move to Trash',
      'Are you sure you want to move this beneficiary to the trash?',
      async () => {
        try {
          console.log('Sending DELETE request for ID:', id);
          const response = await fetch(`/api/beneficiaries/${id}`, { method: 'DELETE' });
          const result = await response.json();
          console.log('Soft delete response:', result);
          if (result.status === 'success') {
            fetchData();
            onRefreshStats?.();
            showAlert('Success', 'Beneficiary moved to trash.', 'success');
          } else {
            showAlert('Error', 'Operation failed: ' + (result.message || 'Server error'), 'danger');
          }
        } catch (e) { 
          console.error('Soft delete error:', e);
          showAlert('Error', 'Network error or server unreachable.', 'danger');
        }
      }
    );
  };

  const handleBeneficiaryRestore = async (id: number) => {
    showConfirm(
      'Restore Record',
      'Restore this beneficiary to the active ledger?',
      async () => {
        try {
          const response = await fetch(`/api/beneficiaries/${id}/restore`, { method: 'POST' });
          const result = await response.json();
          if (result.status === 'success') {
            fetchData();
            showAlert('Success', 'Beneficiary record restored.', 'success');
          } else {
            showAlert('Error', 'Restore failed: ' + (result.message || 'Server error'), 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Network error.', 'danger');
        }
      },
      'info'
    );
  };

  const handlePermanentDelete = async (id: number) => {
    showConfirm(
      'SUPER ADMIN PURGE',
      'CRITICAL: This will PERMANENTLY remove the record from the database. This action cannot be undone. Proceed?',
      async () => {
        try {
          const response = await fetch(`/api/beneficiaries/${id}/permanent`, { method: 'DELETE' });
          const result = await response.json();
          if (result.status === 'success') {
            fetchData();
            showAlert('Success', 'Record permanently purged.', 'success');
          } else {
            showAlert('Error', 'Purge failed: ' + (result.message || 'Access denied'), 'danger');
          }
        } catch (e) { 
          console.error(e);
          showAlert('Error', 'Network error.', 'danger');
        }
      }
    );
  };

  const startEdit = (item: any) => {
    setEditingId(item.id);
    const dobValue = item.dob ? new Date(item.dob).toISOString().split('T')[0] : '';
    setFormData({ 
      salutation_id: item.salutation_id || '', 
      first_name: item.first_name || '', 
      last_name: item.last_name || '', 
      gender: item.gender || '',
      mobile: item.mobile || '', 
      email: item.email || '', 
      dob: dobValue, 
      blood_group_id: item.blood_group_id || '', 
      pincode: item.pincode || '', 
      address: item.address || '', 
      city: item.city || '', 
      district: item.district || '', 
      state: item.state || '', 
      profile_photo: item.profile_photo || '',
      is_active: item.is_active
    });
    setIsAdding(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
      {previewItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setPreviewItem(null)} />
          <div className="relative w-full max-w-2xl bg-white rounded-[40px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="absolute top-8 right-8 z-10">
              <button 
                onClick={() => setPreviewItem(null)}
                className="w-12 h-12 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-400 hover:text-slate-900 transition-all shadow-lg"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-12">
              <div className="flex items-start gap-8 mb-10">
                <div className="w-32 h-32 rounded-3xl bg-slate-100 border-2 border-slate-900 overflow-hidden shadow-[12px_12px_0px_#f1f5f9]">
                  {previewItem.profile_photo ? (
                    <img src={previewItem.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <UserCircle className="w-16 h-16 text-slate-300" />
                    </div>
                  )}
                </div>
                <div className="pt-4">
                  <Badge variant={previewItem.is_active ? 'success' : 'emergency'} className="mb-4">
                    {previewItem.is_active ? 'Active Beneficiary' : 'Pending'}
                  </Badge>
                  <h2 className="text-4xl font-black text-slate-900 uppercase tracking-tight">
                    {previewItem.salutation_name} {previewItem.first_name} {previewItem.last_name}
                  </h2>
                  <p className="text-slate-400 font-bold uppercase tracking-widest text-xs mt-2">ID {previewItem.id.toString().padStart(6, '0')}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="p-6 bg-slate-50 rounded-3xl space-y-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Smartphone className="w-3 h-3" /> Mobile
                  </p>
                  <p className="font-bold text-slate-800">{previewItem.mobile}</p>
                </div>
                <div className="p-6 bg-slate-50 rounded-3xl space-y-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Mail className="w-3 h-3" /> Email
                  </p>
                  <p className="font-bold text-slate-800 overflow-hidden text-ellipsis whitespace-nowrap">{previewItem.email || 'N/A'}</p>
                </div>
                <div className="p-6 bg-slate-50 rounded-3xl space-y-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Calendar className="w-3 h-3" /> Birth Date
                  </p>
                  <p className="font-bold text-slate-800">{previewItem.dob ? formatDate(previewItem.dob) : 'N/A'}</p>
                </div>
                <div className="p-6 bg-slate-50 rounded-3xl space-y-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Droplets className="w-3 h-3" /> Blood Group
                  </p>
                  <p className="font-bold text-slate-800">{previewItem.blood_group_name || 'N/A'}</p>
                </div>
                <div className="col-span-2 p-6 bg-slate-50 rounded-3xl space-y-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <MapPin className="w-3 h-3" /> Residence Address
                  </p>
                  <p className="font-bold text-slate-800 italic leading-relaxed">
                    {previewItem.address}, {previewItem.city}, {previewItem.district}, {previewItem.state} - {previewItem.pincode}
                  </p>
                </div>
              </div>

              <div className="mt-10 pt-10 border-t border-slate-100 flex justify-end">
                <button 
                  onClick={() => setPreviewItem(null)}
                  className="px-10 h-14 bg-slate-900 text-white rounded-2xl font-bold uppercase tracking-widest text-xs hover:bg-slate-800 transition-all shadow-xl shadow-slate-900/10"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1">
          <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">Beneficiaries</h2>
          <p className="text-slate-500 text-sm font-medium">Comprehensive citizen registration and management portal.</p>
        </div>
        <button 
          onClick={() => { if(isAdding) resetForm(); setIsAdding(!isAdding); setEditingId(null); }}
          className={cn(
            "flex items-center gap-2 px-6 h-12 rounded-xl font-black text-[11px] uppercase tracking-widest shadow-lg transition-all transform active:scale-95",
            isAdding ? "bg-white border border-slate-200 text-slate-500" : "bg-primary text-white shadow-primary/20"
          )}
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      {isAdding && (
        <div ref={formRef} className="bg-white p-10 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50">
          {cropperConfig.show && cropperConfig.image && (
            <ImageCropperModal 
              image={cropperConfig.image} 
              onCropComplete={handleCropComplete} 
              onCancel={() => setCropperConfig({ show: false, image: null })}
            />
          )}
          <h3 className="text-[11px] font-black uppercase tracking-[0.4em] text-slate-800 mb-10 border-b border-slate-100 pb-6 flex items-center gap-3">
            <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
            {editingId ? 'Modify Identity Profile' : 'Authorize New Health Record'}
          </h3>
          <form onSubmit={handleSubmit} className="space-y-10">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Profile Photo Section */}
              <div className="md:col-span-3 flex items-center gap-8 bg-slate-50/50 p-6 rounded-3xl border border-slate-100">
                <div className="relative group">
                  <div className="w-24 h-24 rounded-full bg-white border-2 border-slate-200 overflow-hidden flex items-center justify-center shadow-inner">
                    {formData.profile_photo ? (
                      <img src={formData.profile_photo} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <UserCircle className="w-10 h-10 text-slate-200" />
                    )}
                  </div>
                  <label className="absolute -bottom-2 -right-2 w-8 h-8 bg-primary text-white rounded-xl flex items-center justify-center shadow-lg cursor-pointer hover:scale-110 transition-transform">
                    <Pencil className="w-4 h-4" />
                    <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                  </label>
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-black uppercase tracking-widest text-slate-800">Identify Document Photo</h4>
                  <p className="text-[10px] text-slate-400 font-medium tracking-tight">Upload a clear passport size photograph for digital identity verification.</p>
                </div>
              </div>

              {/* Personal Details Row 1 */}
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Salutation</label>
                <select 
                  required
                  value={formData.salutation_id || ''}
                  onChange={e => setFormData({ ...formData, salutation_id: e.target.value })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans appearance-none shadow-sm"
                >
                  <option value="">Select...</option>
                  {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">First Name</label>
                <input 
                  type="text" required value={formData.first_name || ''}
                  onChange={e => setFormData({ ...formData, first_name: e.target.value })}
                  placeholder="Legal first name"
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Last Name</label>
                <input 
                  type="text" required value={formData.last_name || ''}
                  onChange={e => setFormData({ ...formData, last_name: e.target.value })}
                  placeholder="Legal surname"
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Gender</label>
                <select 
                  required
                  value={formData.gender || ''}
                  onChange={e => setFormData({ ...formData, gender: e.target.value })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans appearance-none shadow-sm"
                >
                  <option value="">Select Gender...</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Contact Mobile</label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                    <span className="text-xs font-black text-slate-500">+91</span>
                  </div>
                  <input 
                    type="tel" required 
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.mobile || ''}
                    onChange={e => setFormData({ ...formData, mobile: e.target.value.replace(/\D/g, '').substring(0, 10) })}
                    placeholder="10 digit mobile"
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-20 pr-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="email" value={formData.email || ''}
                    pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    placeholder="Digital identity"
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Date of Birth</label>
                <input 
                  type="date" required value={formData.dob || ''}
                  onChange={e => setFormData({ ...formData, dob: e.target.value })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm"
                />
              </div>

              {/* Health Row */}
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Blood Group</label>
                <div className="relative">
                  <Droplets className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-primary/50" />
                  <select 
                    required
                    value={formData.blood_group_id || ''}
                    onChange={e => setFormData({ ...formData, blood_group_id: e.target.value })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans appearance-none shadow-sm"
                  >
                    <option value="">Select...</option>
                    {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Area Pincode</label>
                <div className="relative">
                  <MapPin className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="text" required maxLength={6} minLength={6} pattern="\d{6}" value={formData.pincode || ''}
                    onChange={e => handlePincodeChange(e.target.value)}
                    placeholder="Enter 6-digit PIN"
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm tracking-widest text-left"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">City</label>
                <input 
                  type="text" value={formData.city || ''} 
                  readOnly
                  onChange={e => setFormData({ ...formData, city: e.target.value })}
                  placeholder="Autofilled from PIN"
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-500 cursor-not-allowed uppercase shadow-sm"
                />
              </div>

              {/* Geographic Info */}
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">District</label>
                <input 
                  type="text" value={formData.district || ''} 
                  readOnly
                  onChange={e => setFormData({ ...formData, district: e.target.value })}
                  placeholder="Autofilled from PIN"
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-500 cursor-not-allowed uppercase shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">State / Province</label>
                <input 
                  type="text" value={formData.state || ''} 
                  readOnly
                  onChange={e => setFormData({ ...formData, state: e.target.value })}
                  placeholder="Autofilled from PIN"
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-500 cursor-not-allowed uppercase shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Account Visibility</label>
                <div className="flex items-center gap-4 h-14 px-5 bg-white border border-slate-200 rounded-2xl">
                  <button 
                    type="button"
                    onClick={() => setFormData({ ...formData, is_active: formData.is_active ? 0 : 1 })}
                    className="flex items-center gap-3 w-full"
                  >
                    {formData.is_active ? <ToggleRight className="w-8 h-8 text-primary" /> : <ToggleLeft className="w-8 h-8 text-slate-300" />}
                    <span className="text-xs font-black uppercase tracking-widest text-slate-600">
                      {formData.is_active ? 'Active Ledger' : 'Archived Ledger'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Address Full Section */}
              <div className="md:col-span-3 space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Residential House/Street Address</label>
                <textarea 
                  required value={formData.address || ''}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Flat No, Wing, Building Name, Landmark, Street"
                  rows={3}
                  className="w-full bg-white border border-slate-200 rounded-3xl py-5 px-6 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all font-sans shadow-sm resize-none"
                />
              </div>
            </div>

            <div className="pt-8 border-t border-slate-100">
              <button 
                type="submit"
                className="w-full h-20 bg-slate-900 text-white rounded-3xl font-black text-[11px] uppercase tracking-[0.4em] shadow-2xl hover:bg-black transition-all transform hover:-translate-y-1 active:scale-[0.98] flex items-center justify-center gap-4"
              >
                {editingId ? <Pencil className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                {editingId ? 'Update Identity Record' : 'Authorize & Synchronize Record'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-[48px] border border-slate-200 shadow-2xl shadow-slate-200/50 overflow-hidden">
        <div className="px-10 py-8 bg-slate-50/50 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-4 italic font-black">
              <span className="text-[11px] uppercase tracking-widest text-primary underline underline-offset-8 decoration-2">
                {items.length} {showTrash ? 'Trashed Records' : 'Registered Lives'}
              </span>
            </div>
            <button 
              onClick={() => setShowTrash(!showTrash)}
              className={cn(
                "h-10 px-6 rounded-xl flex items-center gap-3 transition-all font-black text-[9px] uppercase tracking-widest",
                showTrash 
                  ? "bg-emergency/10 text-emergency border border-emergency/20" 
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              )}
            >
              {showTrash ? <UserCheck className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
              {showTrash ? 'View Active' : 'View Trash'}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder={showTrash ? "Search Trash..." : "Search name/mobile..."}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="bg-white border border-slate-200 rounded-2xl py-3 pl-12 pr-6 text-xs font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all w-full md:w-64"
              />
            </div>
            <button 
              onClick={fetchData}
              className="p-3 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all shadow-sm"
            >
              <RotateCcw className="w-5 h-5 text-slate-500" />
            </button>
          </div>
        </div>
        
        {loading ? (
          <div className="p-8 space-y-4">
            {Array(5).fill(0).map((_, i) => (
              <div key={i} className="h-16 bg-slate-50 rounded-2xl animate-pulse flex items-center px-6 gap-4">
                <div className="w-10 h-10 bg-slate-200 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-3 bg-slate-100 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="text-left border-b border-slate-50">
                  <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Identity Profile</th>
                  <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Communication Grid</th>
                  <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Clinical Vitals</th>
                  <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">Status</th>
                  <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.3em] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="group hover:bg-slate-50/50 transition-all duration-300">
                    <td className="px-10 py-8">
                      <div className="flex items-center gap-6">
                        <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-primary transition-all overflow-hidden shadow-sm group-hover:shadow-lg transform group-hover:scale-105">
                          {item.profile_photo ? (
                            <img src={item.profile_photo} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <UserCircle className="w-8 h-8" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-black text-slate-900 text-lg leading-tight">
                            {item.salutation_name && <span className="text-primary text-xs mr-1">{item.salutation_name}</span>}
                            {item.first_name} {item.last_name}
                          </h4>
                          <div className="flex items-center gap-2">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">ID {item.id.toString().padStart(6, '0')}</span>
                            {showTrash && item.deleted_at && (
                               <span className="text-[9px] font-black text-emergency uppercase tracking-widest ml-2 bg-emergency/5 px-2 py-1 rounded-lg">
                                 Deleted: {formatDate(item.deleted_at)}
                               </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-10 py-8">
                      <div className="flex flex-col gap-3 items-start text-left">
                        <div className="flex items-center gap-3 w-full justify-start">
                          <a href={`tel:${item.mobile}`} className="w-8 h-8 rounded-xl bg-primary/5 flex items-center justify-center shrink-0 hover:bg-primary/10 transition-colors">
                            <Phone className="w-4 h-4 text-primary" />
                          </a>
                          <a href={`tel:${item.mobile}`} className="text-[13px] font-black text-slate-700 tracking-tight hover:text-primary transition-colors">{item.mobile}</a>
                        </div>
                        <div className="flex items-center gap-3 w-full justify-start">
                          <a href={item.email ? `mailto:${item.email}` : '#'} className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 hover:bg-slate-200 transition-colors">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                          </a>
                          <a href={item.email ? `mailto:${item.email}` : '#'} className="text-[11px] font-bold text-slate-500 overflow-hidden text-ellipsis whitespace-nowrap hover:text-slate-700 transition-colors">{item.email || 'NO_DIGITAL_ADDR'}</a>
                        </div>
                        <div className="flex items-center gap-3 mt-1 opacity-60 w-full justify-start group/address">
                          <a 
                            href={item.city || item.address ? `https://maps.google.com/?q=${encodeURIComponent([item.address, item.city, item.district, item.state, item.pincode].filter(Boolean).join(', '))}` : '#'} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="w-8 h-8 flex items-center justify-center shrink-0 group-hover/address:bg-slate-100 rounded-xl transition-colors"
                          >
                            <MapPin className="w-4 h-4 text-slate-400" />
                          </a>
                          <a 
                            href={item.city || item.address ? `https://maps.google.com/?q=${encodeURIComponent([item.address, item.city, item.district, item.state, item.pincode].filter(Boolean).join(', '))}` : '#'} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-[9px] font-black text-slate-500 uppercase tracking-widest group-hover/address:text-slate-900 transition-colors line-clamp-2"
                          >
                            {[item.address, item.city, [item.district, item.pincode].filter(Boolean).join('-'), item.state].filter(Boolean).join(', ') || 'NO_ADDRESS'}
                          </a>
                        </div>
                      </div>
                    </td>
                    <td className="px-10 py-8">
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-emergency/5 flex items-center justify-center">
                            <Droplets className="w-4 h-4 text-emergency" />
                          </div>
                          <span className="text-sm font-black text-slate-800">{item.blood_group_name || 'N/A'}</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <div className={cn(
                            "text-[8px] font-black uppercase tracking-[0.1em] px-2 py-1 rounded w-max flex items-center gap-1.5",
                            item.is_verified 
                              ? "bg-success/10 text-success border border-success/10" 
                              : "bg-amber-500/10 text-amber-600 border border-amber-500/10"
                          )}>
                            {item.is_verified ? <CheckCircle className="w-2.5 h-2.5" /> : <AlertCircle className="w-2.5 h-2.5" />}
                            {item.is_verified ? 'Verified' : 'Pending'}
                          </div>
                          
                          {item.last_seen && new Date(item.last_seen).getTime() > Date.now() - 5 * 60000 && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50 border border-slate-100 rounded text-[7px] font-black text-slate-400 uppercase tracking-widest w-max">
                              <div className="w-1 h-1 rounded-full bg-success animate-pulse" />
                              Online
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-slate-300" />
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">DOB: {item.dob ? formatDate(item.dob) : 'UNSET'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-10 py-8 text-left">
                      <div className="flex flex-col gap-2 justify-center items-start">
                        <button 
                          onClick={() => handleToggleVerified(item.id, item.is_verified)}
                          className={cn(
                            "flex items-center gap-3 transition-all p-1.5 rounded-lg hover:bg-slate-100 w-max group/status",
                            item.is_verified ? "text-success" : "text-slate-300"
                          )}
                          title={item.is_verified ? "Revoke Verification" : "Verify Identity"}
                        >
                          {item.is_verified ? <ToggleRight className="w-7 h-7" /> : <ToggleLeft className="w-7 h-7" />}
                          <span className={cn(
                            "text-[10px] font-black uppercase tracking-[0.2em] transition-colors",
                            item.is_verified ? "text-success" : "text-slate-400"
                          )}>Verification</span>
                        </button>
                        <button 
                          onClick={() => handleToggleStatus(item.id, item.is_active)}
                          className={cn(
                            "flex items-center gap-3 transition-all p-1.5 rounded-lg hover:bg-slate-100 w-max group/status",
                            item.is_active ? "text-primary" : "text-slate-300"
                          )}
                          title={item.is_active ? "Set as Hidden" : "Set as Visible"}
                        >
                          {item.is_active ? <ToggleRight className="w-7 h-7" /> : <ToggleLeft className="w-7 h-7" />}
                          <span className={cn(
                            "text-[10px] font-black uppercase tracking-[0.2em] transition-colors",
                            item.is_active ? "text-primary/80" : "text-slate-400"
                          )}>Platform Status</span>
                        </button>
                      </div>
                    </td>
                    <td className="px-10 py-8">
                      <div className="flex items-center justify-end gap-3 text-right">
                        {showTrash ? (
                          <>
                            <button 
                              onClick={() => handleBeneficiaryRestore(item.id)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-success hover:border-success/20 transition-all shadow-sm"
                              title="Restore Beneficiary"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handlePermanentDelete(item.id)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-emergency hover:border-emergency/20 transition-all shadow-sm"
                              title="Super Admin: Permanently Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button 
                              onClick={() => setPreviewItem(item)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-primary hover:border-primary/20 transition-all shadow-sm"
                              title="Preview Identity Profile"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => startEdit(item)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-primary hover:border-primary/20 transition-all shadow-sm"
                              title="Edit Identity Profile"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleBeneficiaryDelete(item.id)}
                              className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-emergency hover:border-emergency/20 transition-all shadow-sm"
                              title="Move to Trash"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-32 text-center">
                      <div className="flex flex-col items-center gap-4 opacity-20">
                        <Database className="w-16 h-16" />
                        <p className="text-[11px] font-black uppercase tracking-[0.5em]">{searchTerm ? 'No Search Results' : 'Ledger Grid Empty'}</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function CaregiverForm({ onClose, editingId, showConfirm, showAlert, triggerEmail }: { 
  onClose: () => void, 
  editingId: number | null,
  showConfirm?: any,
  showAlert?: any,
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>
}) {
  const { settings } = useOrg();
  const [loading, setLoading] = useState(false);
  const [types, setTypes] = useState<any[]>([]);
  const [salutations, setSalutations] = useState<any[]>([]);
  const [bloodGroups, setBloodGroups] = useState<any[]>([]);
  const [specialityTypes, setSpecialityTypes] = useState<any[]>([]);
  const [allSpecialities, setAllSpecialities] = useState<any[]>([]);
  const [qualificationsMetadata, setQualificationsMetadata] = useState<any[]>([]);
  
  const [activeStep, setActiveStep] = useState(0); 
  const [localId, setLocalId] = useState<number | null>(editingId);
  const [completedSteps, setCompletedSteps] = useState<boolean[]>([false, false, false, false, false]);
  const [activeTypeIds, setActiveTypeIds] = useState<number[]>([]);
  const [facilityTypes, setFacilityTypes] = useState<any[]>([]);
  const [activeFacilityTypeIds, setActiveFacilityTypeIds] = useState<number[]>([]);
  
  const [formData, setFormData] = useState<any>({
    mobile: '',
    caregiver_type_id: '',
    caregiver_type_name: '',
    is_active: 1,
    profile: {
      salutation_id: '',
      first_name: '',
      last_name: '',
      gender: '',
      email: '',
      whatsapp: '',
      date_of_birth: '',
      blood_group_id: '',
      pincode: '',
      city: '',
      district: '',
      state: '',
      address: '',
      experience_years: '',
      profession: '',
      profile_photo: '',
      // Business/Diagnostic specific
      business_name: '',
      registration_number: '',
      registering_authority: '',
      gst_number: '',
      national_accreditation: '',
      global_accreditation: '',
      iso_standards: '',
      banner_photo: '',
      document_medical_license: '',
      document_identity_evidence: ''
    },
    specialities: [],
    diagnostic_services: [],
    facilities: [],
    associated_doctors: [],
    vehicles: [],
    qualifications: [],
    availability: []
  });

  const [cropperOpen, setCropperOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<'profile' | 'banner'>('profile');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>, target: 'profile' | 'banner' = 'profile') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedImage(reader.result as string);
        setCropTarget(target);
        setCropperOpen(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const [diagnosticTypes, setDiagnosticTypes] = useState<any[]>([]);
  const [allDiagnosticServices, setAllDiagnosticServices] = useState<any[]>([]);
  const [activeDiagnosticTypeIds, setActiveDiagnosticTypeIds] = useState<number[]>([]);

  const isDiagCenter = useMemo(() => {
    return formData.caregiver_type_name?.includes('Diagnostic');
  }, [formData.caregiver_type_name]);

  const isHospital = useMemo(() => {
    return formData.caregiver_type_name?.includes('Hospital') || formData.caregiver_type_name?.includes('Clinic');
  }, [formData.caregiver_type_name]);

  const isAmbulance = useMemo(() => {
    return formData.caregiver_type_name?.includes('Ambulance') || formData.caregiver_type_name?.includes('Mortuary');
  }, [formData.caregiver_type_name]);

  const isDrugStore = useMemo(() => {
    return formData.caregiver_type_name?.includes('Drug') || formData.caregiver_type_name?.includes('Pharmacy');
  }, [formData.caregiver_type_name]);

  const isIndividual = useMemo(() => {
    return formData.caregiver_type_name?.includes('Individual') || formData.caregiver_type_name === 'Individual Caregiver';
  }, [formData.caregiver_type_name]);

  const steps = useMemo(() => {
    if (isDiagCenter) return ['Select Type', 'POC Profile', 'Business Profile', 'Diagnostic Services', 'Availability'];
    if (isHospital) return ['Select Type', 'POC Profile', 'Business Profile', 'Specialities', 'Facilities', 'Doctors', 'Availability'];
    if (isAmbulance) return ['Select Type', 'POC Profile', 'Business Profile', 'Vehicles'];
    if (isDrugStore) return ['Select Type', 'POC Profile', 'Business Profile', 'Specialities', 'Availability'];
    return ['Select Type', 'Basic Profile', 'Specialities', 'Qualifications', 'Availability'];
  }, [isDiagCenter, isHospital, isAmbulance, isDrugStore]);

  const [facilitiesMetadata, setFacilitiesMetadata] = useState<any[]>([]);
  const [doctorsMetadata, setDoctorsMetadata] = useState<any[]>([]);
  const [citiesMetadata, setCitiesMetadata] = useState<any[]>([]);

  useEffect(() => {
    const d = formData;
    const newCompleted = new Array(steps.length).fill(false);
    
    steps.forEach((label, idx) => {
      if (label === 'Select Type') newCompleted[idx] = !!d.caregiver_type_id;
      if (label === 'POC Profile' || label === 'Basic Profile') newCompleted[idx] = !!d.profile?.first_name && !!d.mobile;
      if (label === 'Business Profile') newCompleted[idx] = !!d.profile?.business_name;
      if (label === 'Specialities') newCompleted[idx] = d.specialities && d.specialities.length > 0;
      if (label === 'Diagnostic Services') newCompleted[idx] = d.diagnostic_services && d.diagnostic_services.length > 0;
      if (label === 'Facilities') newCompleted[idx] = d.facilities && d.facilities.length > 0;
      if (label === 'Qualifications') newCompleted[idx] = d.qualifications && d.qualifications.length > 0;
      if (label === 'Availability') newCompleted[idx] = d.availability && d.availability.length > 0;
      if (label === 'Vehicles') newCompleted[idx] = d.vehicles && d.vehicles.length > 0;
      if (label === 'Doctors') newCompleted[idx] = true; // Optional
    });
    
    setCompletedSteps(newCompleted);
  }, [formData, steps]);
  
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [t, s, b, st, sp, q, dt, ds, fac, doc, cityRes, ft] = await Promise.all([
          fetch('/api/caregiver-types').then(r => r.json()),
          fetch('/api/salutations').then(r => r.json()),
          fetch('/api/blood-groups').then(r => r.json()),
          fetch('/api/speciality-types').then(r => r.json()),
          fetch('/api/specialities').then(r => r.json()),
          fetch('/api/qualifications').then(r => r.json()),
          fetch('/api/diagnostic-types').then(r => r.json()),
          fetch('/api/diagnostic-services').then(r => r.json()),
          fetch('/api/hospital-facilities').then(r => r.json()),
          fetch('/api/associatable-doctors').then(r => r.json()),
          fetch('/api/cities').then(r => r.json()),
          fetch('/api/facility-types').then(r => r.json())
        ]);
        if (t.status === 'success') setTypes(t.data);
        if (s.status === 'success') setSalutations(s.data);
        if (b.status === 'success') setBloodGroups(b.data);
        if (st.status === 'success') setSpecialityTypes(st.data);
        if (sp.status === 'success') setAllSpecialities(sp.data);
        if (q.status === 'success') setQualificationsMetadata(q.data);
        if (dt.status === 'success') setDiagnosticTypes(dt.data);
        if (ds.status === 'success') setAllDiagnosticServices(ds.data);
        if (fac.status === 'success') setFacilitiesMetadata(fac.data);
        if (doc.status === 'success') setDoctorsMetadata(doc.data);
        if (cityRes.status === 'success') setCitiesMetadata(cityRes.data);
        if (ft.status === 'success') setFacilityTypes(ft.data);

        if (editingId) {
          setLoading(true);
          const res = await fetch(`/api/caregivers/${editingId}`);
          const data = await res.json();
          if (data.status === 'success') {
            const d = data.data;
            const profile = d.profile || {};
            
            if (profile.date_of_birth) {
              const dob = new Date(profile.date_of_birth);
              if (!isNaN(dob.getTime())) {
                profile.date_of_birth = dob.toISOString().split('T')[0];
              } else {
                profile.date_of_birth = profile.date_of_birth.split('T')[0];
              }
            }

            setFormData({
              mobile: d.mobile,
              caregiver_type_id: d.caregiver_type_id,
              caregiver_type_name: d.type_name,
              is_active: d.is_active,
              profile: profile,
              specialities: d.specialities || [],
              diagnostic_services: d.diagnostic_services || [],
              facilities: d.facilities || [],
              associated_doctors: d.associated_doctors || [],
              vehicles: d.vehicles || [],
              qualifications: d.qualifications || [],
              availability: (d.availability || []).map((avail: any) => ({
                ...avail,
                booking_phone: avail.booking_phone || d.mobile || '',
                booking_whatsapp: avail.booking_whatsapp || profile.whatsapp || '',
                booking_form_url: avail.booking_form_url || ''
              }))
            });
            
            // Derive active speciality types
            if (d.specialities && d.specialities.length > 0 && sp.data) {
              const types = (sp.data as any[])
                .filter(s => d.specialities.includes(s.id))
                .map(s => s.speciality_type_id);
              setActiveTypeIds(Array.from(new Set(types)));
            }

            // Derive active diagnostic types
            if (d.diagnostic_services && d.diagnostic_services.length > 0 && ds.data) {
              const types = (ds.data as any[])
                .filter(s => d.diagnostic_services.includes(s.id))
                .map(s => s.diagnostic_type_id);
              setActiveDiagnosticTypeIds(Array.from(new Set(types)));
            }
            
            // Derive active facility types
            if (d.facilities && d.facilities.length > 0 && fac.data) {
              const types = (fac.data as any[])
                .filter(f => d.facilities.includes(f.id))
                .map(f => f.facility_type_id);
              setActiveFacilityTypeIds(Array.from(new Set(types)));
            }
            
            setActiveStep(1); 
          }
          setLoading(false);
        }
      } catch (e) { console.error(e); }
    };
    fetchData();
  }, [editingId]);

  const handlePincodeLookup = async (pincode: string, index?: number) => {
    if (pincode.length === 6) {
      try {
        const res = await fetch(`/api/pincodes/${pincode}`);
        const json = await res.json();
        if (json.status === 'success') {
          const { city, district, state } = json.data;
          if (index !== undefined) {
             const newAvail = [...formData.availability];
             newAvail[index] = {
               ...newAvail[index],
               city,
               district,
               state
             };
             setFormData({ ...formData, availability: newAvail });
          } else {
            setFormData({
              ...formData,
              profile: {
                ...formData.profile,
                city,
                district,
                state
              }
            });
          }
        }
      } catch (e) { console.error(e); }
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const targetId = localId || editingId;
      const url = targetId ? `/api/caregivers/${targetId}` : '/api/caregivers';
      const method = targetId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (data.status === 'success') {
        showAlert('Success', editingId ? 'Caregiver updated.' : 'Caregiver added.', 'success');
        onClose();
      } else {
        showAlert('Error', data.message || 'Operation failed', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Network fault', 'danger');
    }
    setLoading(false);
  };

  const addQualification = () => {
    setFormData({
      ...formData,
      qualifications: [...formData.qualifications, {
        qualification_id: '',
        year_of_passing: '',
        institute_name: '',
        registration_number: '',
        registration_authority: '',
        other: ''
      }]
    });
  };

  const addAvailability = () => {
    setFormData({
      ...formData,
      availability: [...formData.availability, {
        pincode: '',
        address: '',
        city: '',
        district: '',
        state: '',
        weekdays: [],
        time_slots: [{ start: '09:00', end: '21:00' }],
        is_24_7: 0,
        special_attraction: '',
        booking_phone: formData.mobile || '',
        booking_whatsapp: formData.profile.whatsapp || '',
        booking_form_url: ''
      }]
    });
  };

  const moveAvailability = (idx: number, direction: 'up' | 'down') => {
    const newAvail = [...formData.availability];
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= newAvail.length) return;
    
                    const [movedItem] = newAvail.splice(idx, 1);
    newAvail.splice(targetIdx, 0, movedItem);
    
    setFormData({ ...formData, availability: newAvail });
  };

  const timeOptions = Array.from({ length: 48 }, (_, i) => {
    const h = Math.floor(i / 2);
    const m = (i % 2) * 30;
    const ampm = h >= 12 ? 'pm' : 'am';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    const displayM = m === 0 ? '00' : m;
    const val = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    return { val, label: `${displayH}:${displayM}${ampm}` };
  });

  const removeQualification = (index: number) => {
    const newQuals = formData.qualifications.filter((_: any, i: number) => i !== index);
    setFormData({ ...formData, qualifications: newQuals });
  };

  const saveProgress = async (nextStep?: number) => {
    // Validate mobile before first save
    if (!localId && !formData.mobile) {
      showAlert('Required', 'Mobile number is required to start onboarding.', 'danger');
      setActiveStep(1); // Force return to profile step if mobile is missing
      return;
    }

    setLoading(true);
    try {
      const url = localId ? `/api/caregivers/${localId}` : '/api/caregivers';
      const method = localId ? 'PUT' : 'POST';
      
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      
      if (data.status === 'success') {
        if (!localId && data.id) {
          setLocalId(data.id);
          // Trigger Welcome Email
          if (triggerEmail && formData.profile?.email) {
            triggerEmail('welcome_mail', formData.profile.email, {
              name: `${formData.profile.first_name} ${formData.profile.last_name}`,
              org: settings?.org_name || 'Our Healthcare Network'
            });
          }
        }

        // Update completed status for the current step
        const newCompleted = [...completedSteps];
        newCompleted[activeStep] = true;
        setCompletedSteps(newCompleted);

        if (nextStep !== undefined) {
          setActiveStep(nextStep);
        } else {
          showAlert('Success', 'Profile finalized successfully.', 'success');
          onClose();
        }
      } else {
        showAlert('Error', data.message || 'Saving failed', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Network fault while saving', 'danger');
    }
    setLoading(false);
  };

  const handlePOCProfileSave = () => {
    if (!formData.mobile || !formData.profile.first_name) {
      showAlert('Required', 'Mobile and Name are required.', 'danger');
      return;
    }
    saveProgress(2);
  };

  const handleBusinessProfileSave = () => {
    if (!formData.profile.business_name) {
      showAlert('Required', 'Business Name is required.', 'danger');
      return;
    }
    saveProgress(3);
  };

  const handleDiagnosticServicesSave = () => {
    if (!formData.diagnostic_services || formData.diagnostic_services.length === 0) {
      showAlert('Required', 'Please select at least one diagnostic service.', 'danger');
      return;
    }
    saveProgress(4);
  };

  const currentStepLabel = steps[activeStep];

  return (
    <div className="bg-white border-t border-slate-200 min-h-screen animate-in fade-in duration-500">
      <div className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-100">
        <div className="px-6 md:px-10 py-6 md:py-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-lg">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight italic">
                {editingId 
                  ? (formData.caregiver_type_name ? `Edit ${formData.caregiver_type_name}` : 'Edit Professional')
                  : (formData.caregiver_type_name ? `Onboarding ${formData.caregiver_type_name}` : 'Onboard Caregiver')
                }
              </h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Registry Integration</p>
            </div>
          </div>
          <button onClick={onClose} className="p-3 hover:bg-slate-100 rounded-2xl transition-all">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        {activeStep > 0 && (
          <div className="px-6 md:px-10 py-5 flex items-center gap-4 overflow-x-auto whitespace-nowrap scrollbar-hide border-t border-slate-50 bg-slate-50/30 backdrop-blur-sm">
            {steps.slice(1).map((label, idx) => {
              const actualIdx = idx + 1;
              return (
                <div key={idx} className="flex items-center gap-4 group">
                  <div className={cn(
                    "flex items-center gap-3 px-5 py-2.5 rounded-2xl transition-all cursor-pointer",
                    activeStep === actualIdx 
                    ? "bg-primary/10 text-primary ring-1 ring-primary/20 shadow-[0_4px_12px_-4px_rgba(var(--primary),0.2)]" 
                    : completedSteps[actualIdx] 
                    ? "bg-success/10 text-success border border-success/20" 
                    : editingId 
                    ? "bg-white text-slate-600 border border-slate-200 cursor-pointer"
                    : "bg-white/50 text-slate-400 opacity-50 border border-slate-100"
                  )} onClick={() => (editingId || completedSteps[actualIdx] || actualIdx < activeStep) && saveProgress(actualIdx)}>
                    <div className={cn(
                      "w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black leading-none shadow-sm transition-all",
                      activeStep === actualIdx ? "bg-primary text-white scale-110" : completedSteps[actualIdx] ? "bg-success text-white" : "bg-slate-200 text-slate-500"
                    )}>
                      {completedSteps[actualIdx] && activeStep !== actualIdx ? <ShieldCheck className="w-3.5 h-3.5" /> : idx + 1}
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest">{label}</span>
                  </div>
                  {idx < steps.length - 2 && <ChevronRight className="w-4 h-4 text-slate-200" />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-6 md:px-10 py-8 md:py-12">
        {currentStepLabel === 'Select Type' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
            {types.map(type => {
              const IconComp = type.name === 'Diagnostic Center' ? Activity :
                              type.name === 'Hospital / Nursing Home / Clinic' ? Building2 :
                              type.name === 'Ambulance' ? Truck :
                              type.name === 'Mortuary Van' ? Skull :
                              type.name === 'Drug Store' ? Droplets :
                              type.name.toLowerCase().includes('nurse') ? Stethoscope : 
                              type.name.toLowerCase().includes('physio') ? Activity : Users;
              
              const description = type.desc || (
                type.name.toLowerCase().includes('nurse') ? "Specialized medical care and monitoring for clinical recovery." :
                type.name.toLowerCase().includes('physio') ? "Physical rehabilitation and movement therapy for mobility." :
                type.name.toLowerCase().includes('hospital') ? "Specialized healthcare institutional services." :
                type.name.toLowerCase().includes('ambulance') ? "Emergency medical transport and on-road response." :
                "Comprehensive professional assistance and support services."
              );

              return (
                <button 
                  type="button"
                  key={type.id}
                  onClick={() => {
                    setFormData({ ...formData, caregiver_type_id: type.id, caregiver_type_name: type.name });
                    saveProgress(1);
                  }}
                  className={cn(
                    "group p-6 bg-white border rounded-[32px] text-left transition-all",
                    formData.caregiver_type_id === type.id 
                    ? "border-success shadow-xl shadow-success/5 text-success scale-[1.02]" 
                    : "border-slate-200 text-slate-600 hover:border-success hover:shadow-xl hover:shadow-success/5 hover:text-success"
                  )}
                >
                  <IconComp className={cn(
                    "w-8 h-8 mb-4 transition-all",
                    formData.caregiver_type_id === type.id ? "opacity-100 scale-110" : "opacity-50 group-hover:opacity-100 group-hover:scale-110"
                  )} />
                  <div className="text-lg font-black tracking-tight mb-1">{type.name}</div>
                  <p className="text-[10px] font-bold opacity-60 uppercase tracking-widest">
                    {description}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {(currentStepLabel === 'POC Profile' || currentStepLabel === 'Basic Profile') && (
          <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4">
            <div className="flex items-center gap-8 bg-slate-50/50 p-8 rounded-[40px] border border-slate-100">
              <div className="relative group">
                <div className="w-24 h-24 rounded-full bg-white border-2 border-slate-200 overflow-hidden flex items-center justify-center shadow-inner">
                  {formData.profile.profile_photo ? (
                    <img src={formData.profile.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <UserCircle className="w-12 h-12 text-slate-200" />
                  )}
                </div>
                <label className="absolute -bottom-2 -right-2 w-10 h-10 bg-primary text-white rounded-2xl flex items-center justify-center shadow-lg cursor-pointer hover:scale-110 transition-transform">
                  <Pencil className="w-5 h-5" />
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept="image/*" 
                    onChange={handleImageSelect} 
                  />
                </label>
              </div>
              <div className="space-y-1">
                <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">{isDiagCenter ? 'Point of Contact (POC) Photo' : 'Professional Identity Photo'}</h4>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Registry Standard • High-Res Digital Verification</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Personal Details Row 1 */}
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Salutation</label>
                <select 
                  value={formData.profile.salutation_id || ''}
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, salutation_id: e.target.value } })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none appearance-none shadow-sm"
                >
                  <option value="">Select...</option>
                  {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">First Name</label>
                <input 
                  type="text" 
                  value={formData.profile.first_name || ''}
                  placeholder="Legal first name"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, first_name: e.target.value } })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Last Name</label>
                <input 
                  type="text" 
                  value={formData.profile.last_name || ''}
                  placeholder="Legal surname"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, last_name: e.target.value } })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                />
              </div>

              {/* Row 2 */}
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Gender</label>
                <select 
                  value={formData.profile.gender || ''}
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, gender: e.target.value } })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none appearance-none shadow-sm"
                >
                  <option value="">Select Gender...</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Contact Mobile</label>
                </div>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                    <span className="text-xs font-black text-slate-500">+91</span>
                  </div>
                  <input 
                    type="tel" 
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.mobile || ''}
                    placeholder="10 digit mobile"
                    onChange={e => setFormData({ ...formData, mobile: e.target.value.replace(/\D/g, '').substring(0, 10) })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-20 pr-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">WhatsApp No</label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                    <span className="text-xs font-black text-success">+91</span>
                  </div>
                  <input 
                    type="tel" 
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.profile.whatsapp || ''}
                    placeholder="WhatsApp for business"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, whatsapp: e.target.value.replace(/\D/g, '').substring(0, 10) } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-20 pr-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              </div>

              {/* Row 3 */}
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="email" 
                    pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                    value={formData.profile.email || ''}
                    placeholder="Caregiver identity"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, email: e.target.value } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Date of Birth</label>
                <input 
                  type="date"
                  value={formData.profile.date_of_birth || ''}
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, date_of_birth: e.target.value } })}
                  className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Blood Group</label>
                <div className="relative">
                  <Droplets className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-primary/50" />
                  <select 
                    value={formData.profile.blood_group_id || ''}
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, blood_group_id: e.target.value } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-5 text-sm font-bold text-slate-700 focus:outline-none appearance-none shadow-sm"
                  >
                    <option value="">Select...</option>
                    {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Area Pincode</label>
                <div className="relative">
                  <MapPin className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="text" 
                    maxLength={6} minLength={6} pattern="\d{6}"
                    value={formData.profile.pincode || ''}
                    placeholder="Enter 6-digit PIN"
                    onChange={e => {
                      const val = e.target.value.replace(/\D/g, '').substring(0, 6);
                      setFormData({ ...formData, profile: { ...formData.profile, pincode: val } });
                      if (val.length === 6) handlePincodeLookup(val);
                    }}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm tracking-widest text-left"
                  />
                </div>
              </div>

              {/* Row 4 (Autofilled) */}
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">City</label>
                <input 
                  type="text" 
                  value={formData.profile.city || ''} 
                  readOnly
                  placeholder="Autofilled from PIN"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, city: e.target.value } })}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-500 cursor-not-allowed uppercase shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">District</label>
                <input 
                  type="text" 
                  value={formData.profile.district || ''} 
                  readOnly
                  placeholder="Autofilled from PIN"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, district: e.target.value } })}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-500 cursor-not-allowed uppercase shadow-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">State / Province</label>
                <input 
                  type="text" 
                  value={formData.profile.state || ''} 
                  readOnly
                  placeholder="Autofilled from PIN"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, state: e.target.value } })}
                  className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-500 cursor-not-allowed uppercase shadow-sm"
                />
              </div>

              {isIndividual && (
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Profession</label>
                  <input 
                    type="text" 
                    value={formData.profile.profession || ''}
                    placeholder="e.g. Doctor, Pharmacist, Nurse"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, profession: e.target.value } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              )}
              {isIndividual && (
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Registration Number</label>
                  <input 
                    type="text" 
                    value={formData.profile.registration_number || ''}
                    placeholder="Medical Registration No"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registration_number: e.target.value } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              )}
              {isIndividual && (
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Professional Experience</label>
                  <div className="relative">
                    <Activity className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <select 
                      value={formData.profile.experience_years || ''}
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, experience_years: e.target.value } })}
                      className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-12 pr-5 text-sm font-bold text-slate-700 focus:outline-none appearance-none shadow-sm"
                    >
                      <option value="">Select Level...</option>
                      {EXPERIENCE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Account Visibility</label>
                <div className="flex items-center gap-4 h-14 px-5 bg-white border border-slate-200 rounded-2xl shadow-sm">
                  <button 
                    type="button"
                    onClick={() => setFormData({ ...formData, is_active: (formData.is_active === 1 || formData.is_active === true) ? 0 : 1 })}
                    className="flex items-center gap-3 w-full"
                  >
                    {(formData.is_active === 1 || formData.is_active === true) ? <ToggleRight className="w-8 h-8 text-primary" /> : <ToggleLeft className="w-8 h-8 text-slate-300" />}
                    <span className="text-xs font-black uppercase tracking-widest text-slate-600">
                      {(formData.is_active === 1 || formData.is_active === true) ? 'Active Professional' : 'On-Hold Professional'}
                    </span>
                  </button>
                </div>
              </div>

              {isIndividual && (
                <div className="md:col-span-3 space-y-6 pt-6 border-t border-slate-100">
                  <h5 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400 italic">Documentary Attachments</h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-4">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Medical License</label>
                      <div className="flex items-center gap-4">
                        <div className="flex-1 h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 flex items-center justify-between group">
                          <span className="text-xs font-bold text-slate-500 truncate max-w-[200px]">
                            {formData.profile.document_medical_license ? 'License_Artifact.bin' : 'No document attached'}
                          </span>
                          {formData.profile.document_medical_license && (
                            <button 
                              type="button"
                              onClick={() => window.open(formData.profile.document_medical_license)}
                              className="text-primary hover:text-primary/70 transition-colors"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <label className="w-14 h-14 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-400 hover:text-primary hover:border-primary/30 cursor-pointer shadow-sm transition-all">
                          <Upload className="w-5 h-5" />
                          <input 
                            type="file" 
                            className="hidden" 
                            accept="image/*,application/pdf" 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = () => {
                                  setFormData({
                                    ...formData,
                                    profile: { ...formData.profile, document_medical_license: reader.result as string }
                                  });
                                };
                                reader.readAsDataURL(file);
                              }
                            }} 
                          />
                        </label>
                      </div>
                    </div>
                    <div className="space-y-4">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Identity Evidence</label>
                      <div className="flex items-center gap-4">
                        <div className="flex-1 h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 flex items-center justify-between group">
                          <span className="text-xs font-bold text-slate-500 truncate max-w-[200px]">
                            {formData.profile.document_identity_evidence ? 'Identity_Artifact.bin' : 'No document attached'}
                          </span>
                          {formData.profile.document_identity_evidence && (
                            <button 
                              type="button"
                              onClick={() => window.open(formData.profile.document_identity_evidence)}
                              className="text-primary hover:text-primary/70 transition-colors"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <label className="w-14 h-14 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-400 hover:text-primary hover:border-primary/30 cursor-pointer shadow-sm transition-all">
                          <Upload className="w-5 h-5" />
                          <input 
                            type="file" 
                            className="hidden" 
                            accept="image/*,application/pdf" 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = () => {
                                  setFormData({
                                    ...formData,
                                    profile: { ...formData.profile, document_identity_evidence: reader.result as string }
                                  });
                                };
                                reader.readAsDataURL(file);
                              }
                            }} 
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Full Address */}
              <div className="md:col-span-3 space-y-2">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Residential House/Street Address</label>
                <textarea 
                  value={formData.profile.address || ''}
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, address: e.target.value } })}
                  placeholder="Flat No, Wing, Building Name, Landmark, Street"
                  rows={3}
                  className="w-full bg-white border border-slate-200 rounded-[32px] py-5 px-6 text-sm font-bold text-slate-700 focus:outline-none transition-all shadow-sm resize-none"
                />
              </div>
            </div>
          </div>
        )}
        {currentStepLabel === 'Business Profile' && (
          <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50/50 p-10 rounded-[48px] border border-slate-100 space-y-10">
              <div className="flex items-center gap-10">
                <div className="relative group">
                  <div className="w-64 h-32 rounded-3xl bg-white border-2 border-dashed border-slate-200 overflow-hidden flex items-center justify-center shadow-inner group-hover:border-primary/30 transition-all">
                    {formData.profile.banner_photo ? (
                      <img src={formData.profile.banner_photo} alt="Banner" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center space-y-2 opacity-50">
                        <ImageIcon className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">Banner Photo (Min 1200x500)</p>
                      </div>
                    )}
                  </div>
                  <label className="absolute -bottom-3 -right-3 w-12 h-12 bg-white text-slate-900 rounded-2xl flex items-center justify-center shadow-xl border border-slate-100 cursor-pointer hover:bg-primary hover:text-white transition-all scale-90 group-hover:scale-100">
                    <Pencil className="w-5 h-5" />
                    <input 
                      type="file" 
                      ref={bannerInputRef} 
                      className="hidden" 
                      accept="image/*" 
                      onChange={(e) => handleImageSelect(e, 'banner')} 
                    />
                  </label>
                </div>
                <div className="space-y-1 flex-1">
                  <h4 className="text-[12px] font-black uppercase tracking-[0.4em] text-slate-900 italic">Business Showcase Banner</h4>
                  <p className="text-[10px] text-slate-400 font-bold leading-relaxed max-w-md">This banner will be the primary visual identity for your business on mobile devices. Upload a high-quality landscape image for optimal presentation.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-slate-100">
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Business Name</label>
                  <input 
                    type="text" 
                    value={formData.profile.business_name || ''}
                    placeholder="Enter legal business name"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, business_name: e.target.value } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">GST Number</label>
                  <input 
                    type="text" 
                    maxLength={15}
                    pattern="^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$"
                    value={formData.profile.gst_number || ''}
                    placeholder="Enter 15-digit GSTIN"
                    title="Please enter a valid 15-digit GSTIN"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, gst_number: e.target.value.toUpperCase() } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm uppercase placeholder:normal-case"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Registration Number</label>
                  <input 
                    type="text" 
                    value={formData.profile.registration_number || ''}
                    placeholder="Govt. registration ID"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registration_number: e.target.value } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Registering Authority</label>
                  <input 
                    type="text" 
                    value={formData.profile.registering_authority || ''}
                    placeholder="Issuing authority name"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registering_authority: e.target.value } })}
                    className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              </div>

              <div className="pt-10 border-t border-slate-100">
                <h5 className="text-[10px] font-black uppercase tracking-[0.5em] text-slate-400 mb-8 italic">Accreditation & Certifications</h5>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                   <div className="space-y-2">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">National Accreditation</label>
                      <textarea 
                        value={formData.profile.national_accreditation || ''}
                        placeholder="NABL, NABH etc."
                        onChange={e => setFormData({ ...formData, profile: { ...formData.profile, national_accreditation: e.target.value } })}
                        rows={3}
                        className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                      />
                   </div>
                   <div className="space-y-2">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Global Accreditation</label>
                      <textarea 
                        value={formData.profile.global_accreditation || ''}
                        placeholder="CAP, JCI etc."
                        onChange={e => setFormData({ ...formData, profile: { ...formData.profile, global_accreditation: e.target.value } })}
                        rows={3}
                        className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                      />
                   </div>
                   <div className="space-y-2">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">ISO Standards</label>
                      <textarea 
                        value={formData.profile.iso_standards || ''}
                        placeholder="ISO 9001, ISO 15189"
                        onChange={e => setFormData({ ...formData, profile: { ...formData.profile, iso_standards: e.target.value } })}
                        rows={3}
                        className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                      />
                   </div>
                </div>
              </div>
            </div>
          </div>
        )}


        {currentStepLabel === 'Specialities' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            {/* Type Selection Header */}
            <div className="bg-slate-50 p-8 rounded-[40px] border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <Stethoscope className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                  <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">Clinical Specialisations</h4>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Select speciality categories to define expertise</p>
              </div>
              <div className="w-full md:w-72">
                <select 
                  className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-black uppercase tracking-widest text-slate-600 focus:outline-none shadow-sm cursor-pointer"
                  onChange={(e) => {
                    const id = parseInt(e.target.value);
                    if (id && !activeTypeIds.includes(id)) {
                      setActiveTypeIds([...activeTypeIds, id]);
                    }
                  }}
                  value={""}
                >
                  <option value="">+ Add Speciality Group</option>
                  {specialityTypes.filter(t => !activeTypeIds.includes(t.id)).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Selected Type Sections */}
            <div className="space-y-8">
              {activeTypeIds.length === 0 && (
                 <div className="py-20 border-2 border-dashed border-slate-100 rounded-[40px] flex flex-col items-center justify-center gap-4 opacity-30">
                    <Activity className="w-12 h-12" />
                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">Select a speciality group above to begin</p>
                 </div>
              )}
              {activeTypeIds.map(typeId => {
                const type = specialityTypes.find(t => t.id === typeId);
                const specs = allSpecialities.filter(s => s.speciality_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
                    <div className="flex items-center justify-between">
                       <h5 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-900 italic flex items-center gap-3">
                         <div className="w-2 h-2 rounded-full bg-primary" />
                         {type?.name}
                       </h5>
                       <button 
                         onClick={() => {
                           setActiveTypeIds(activeTypeIds.filter(id => id !== typeId));
                           const specsInType = specs.map(s => s.id);
                           setFormData({
                             ...formData,
                             specialities: formData.specialities.filter((id: number) => !specsInType.includes(id))
                           });
                         }}
                         className="p-2 hover:bg-emergency/10 rounded-xl text-slate-300 hover:text-emergency transition-all"
                       >
                         <Trash2 className="w-4 h-4" />
                       </button>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {specs.map(spec => {
                        const isSelected = formData.specialities.includes(spec.id);
                        return (
                          <button 
                            key={spec.id}
                            onClick={() => {
                              const current = formData.specialities;
                              if (isSelected) {
                                setFormData({ ...formData, specialities: current.filter((id: number) => id !== spec.id) });
                              } else {
                                setFormData({ ...formData, specialities: [...current, spec.id] });
                              }
                            }}
                            className={cn(
                              "px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 group relative",
                              isSelected 
                              ? "bg-slate-900 text-white shadow-xl translate-y-[-2px]" 
                              : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {spec.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-primary" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentStepLabel === 'Diagnostic Services' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-8 rounded-[40px] border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <Activity className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                  <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">Diagnostic Specialisations</h4>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Select speciality categories to define your diagnostic expertise</p>
              </div>
              <div className="w-full md:w-72">
                <select 
                  className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-black uppercase tracking-widest text-slate-600 focus:outline-none shadow-sm cursor-pointer hover:border-primary/30 transition-all"
                  onChange={(e) => {
                    const id = parseInt(e.target.value);
                    if (id && !activeDiagnosticTypeIds.includes(id)) {
                      setActiveDiagnosticTypeIds([...activeDiagnosticTypeIds, id]);
                    }
                  }}
                  value=""
                >
                  <option value="">+ Add Speciality Group</option>
                  {diagnosticTypes.filter(t => !activeDiagnosticTypeIds.includes(t.id)).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-8">
              {activeDiagnosticTypeIds.length === 0 && (
                 <div className="py-20 border-2 border-dashed border-slate-100 rounded-[40px] flex flex-col items-center justify-center gap-4 opacity-30">
                    <Database className="w-12 h-12" />
                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">Select a speciality group above to begin</p>
                 </div>
              )}
              {activeDiagnosticTypeIds.map(typeId => {
                const type = diagnosticTypes.find(t => t.id === typeId);
                const services = allDiagnosticServices.filter(s => s.diagnostic_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
                    <div className="flex items-center justify-between">
                       <h5 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-900 italic flex items-center gap-3">
                         <div className="w-2 h-2 rounded-full bg-primary" />
                         {type?.name}
                       </h5>
                       <button 
                         onClick={() => {
                           setActiveDiagnosticTypeIds(activeDiagnosticTypeIds.filter(id => id !== typeId));
                           const servicesInType = services.map(s => s.id);
                           setFormData({
                             ...formData,
                             diagnostic_services: formData.diagnostic_services.filter((id: number) => !servicesInType.includes(id))
                           });
                         }}
                         className="p-2 hover:bg-emergency/10 rounded-xl text-slate-300 hover:text-emergency transition-all"
                       >
                         <Trash2 className="w-4 h-4" />
                       </button>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {services.map(service => {
                        const isSelected = formData.diagnostic_services.includes(service.id);
                        return (
                          <button 
                            key={service.id}
                            id={`diag-svc-${service.id}`}
                            onClick={() => {
                              const current = formData.diagnostic_services;
                              if (isSelected) {
                                setFormData({ ...formData, diagnostic_services: current.filter((id: number) => id !== service.id) });
                              } else {
                                setFormData({ ...formData, diagnostic_services: [...current, service.id] });
                              }
                            }}
                            className={cn(
                              "px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 group relative",
                              isSelected 
                              ? "bg-slate-900 text-white shadow-xl translate-y-[-2px]" 
                              : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {service.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-primary" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentStepLabel === 'Qualifications' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
             <div className="bg-slate-50 p-8 rounded-[40px] border border-slate-100 flex items-center gap-6 mb-4">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <GraduationCap className="w-8 h-8" />
              </div>
              <div className="flex-1">
                <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">Academic Records</h4>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Professional certifications and medical registrations</p>
              </div>
            </div>
            {formData.qualifications.map((q: any, idx: number) => (
              <div key={idx} className="p-6 bg-slate-50/50 rounded-3xl border border-slate-100 relative group grid grid-cols-1 md:grid-cols-3 gap-4">
                <button onClick={() => removeQualification(idx)} className="absolute -top-2 -right-2 w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center text-slate-400 hover:text-emergency transition-all shadow-md">
                  <X className="w-4 h-4" />
                </button>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Qualification</label>
                  <select 
                    value={q.qualification_id || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].qualification_id = e.target.value;
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  >
                    <option value="">Select</option>
                    {qualificationsMetadata.map(qm => <option key={qm.id} value={qm.id}>{qm.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1 relative">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Passing Year</label>
                  <input 
                    type="text"
                    list="yearList"
                    pattern="\d{4}"
                    placeholder="YYYY"
                    value={q.year_of_passing || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].year_of_passing = e.target.value.replace(/\D/g, '').substring(0, 4);
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                  <datalist id="yearList">
                    {Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i).map(year => (
                      <option key={year} value={year} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Reg Number</label>
                  <input 
                    type="text"
                    value={q.registration_number || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].registration_number = e.target.value;
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1 md:col-span-3">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Institute</label>
                  <input 
                    type="text"
                    value={q.institute_name || ''}
                    onChange={e => {
                      const newQuals = [...formData.qualifications];
                      newQuals[idx].institute_name = e.target.value;
                      setFormData({ ...formData, qualifications: newQuals });
                    }}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold"
                  />
                </div>
              </div>
            ))}
            <button onClick={addQualification} className="w-full h-14 border-2 border-dashed border-slate-200 rounded-2xl flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-primary transition-all">
              <UserPlus className="w-4 h-4" />
              Add Professional Certification
            </button>
          </div>
        )}

        {currentStepLabel === 'Facilities' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-8 rounded-[40px] border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <LayoutGrid className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">Hospital Facilities</h4>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Select facility categories to define hospital infrastructure</p>
              </div>
              <div className="w-full md:w-72">
                <select 
                  className="w-full h-12 bg-white border border-slate-200 rounded-xl px-4 text-xs font-black uppercase tracking-widest text-slate-600 focus:outline-none shadow-sm cursor-pointer hover:border-primary/30 transition-all"
                  onChange={(e) => {
                    const id = parseInt(e.target.value);
                    if (id && !activeFacilityTypeIds.includes(id)) {
                      setActiveFacilityTypeIds([...activeFacilityTypeIds, id]);
                    }
                  }}
                  value=""
                >
                  <option value="">+ Add Facility Group</option>
                  {facilityTypes.filter(t => !activeFacilityTypeIds.includes(t.id)).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-8">
              {activeFacilityTypeIds.length === 0 && (
                 <div className="py-20 border-2 border-dashed border-slate-100 rounded-[40px] flex flex-col items-center justify-center gap-4 opacity-30">
                    <Building2 className="w-12 h-12" />
                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">Select a facility group above to begin</p>
                 </div>
              )}
              {activeFacilityTypeIds.map(typeId => {
                const type = facilityTypes.find(t => t.id === typeId);
                const facilities = facilitiesMetadata.filter(f => f.facility_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
                    <div className="flex items-center justify-between">
                       <h5 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-900 italic flex items-center gap-3">
                         <div className="w-2 h-2 rounded-full bg-primary" />
                         {type?.name}
                       </h5>
                       <button 
                         onClick={() => {
                           setActiveFacilityTypeIds(activeFacilityTypeIds.filter(id => id !== typeId));
                           const facilitiesInType = facilities.map(f => f.id);
                           setFormData({
                             ...formData,
                             facilities: formData.facilities.filter((id: number) => !facilitiesInType.includes(id))
                           });
                         }}
                         className="p-2 hover:bg-emergency/10 rounded-xl text-slate-300 hover:text-emergency transition-all"
                       >
                         <Trash2 className="w-4 h-4" />
                       </button>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {facilities.map(facility => {
                         const isSelected = formData.facilities.includes(facility.id);
                         return (
                           <button 
                             key={facility.id}
                             onClick={() => {
                               const current = formData.facilities;
                               if (isSelected) {
                                 setFormData({ ...formData, facilities: current.filter((id: number) => id !== facility.id) });
                               } else {
                                 setFormData({ ...formData, facilities: [...current, facility.id] });
                               }
                             }}
                             className={cn(
                               "px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 group relative",
                               isSelected 
                               ? "bg-slate-900 text-white shadow-xl translate-y-[-2px]" 
                               : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                             )}
                           >
                             {facility.name}
                             {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-primary" />}
                           </button>
                         );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentStepLabel === 'Doctors' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-8 rounded-[40px] border border-slate-100 flex items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <UserCheck className="w-8 h-8" />
              </div>
              <div className="flex-1">
                <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">Associated Doctors</h4>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Assign existing individual doctors to this hospital</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {doctorsMetadata.map(doc => (
                <button
                  key={doc.id}
                  onClick={() => {
                    const current = formData.associated_doctors || [];
                    if (current.includes(doc.id)) {
                      setFormData({ ...formData, associated_doctors: current.filter((id: number) => id !== doc.id) });
                    } else {
                      setFormData({ ...formData, associated_doctors: [...current, doc.id] });
                    }
                  }}
                  className={cn(
                    "p-5 rounded-3xl border-2 transition-all flex items-center gap-4 text-left",
                    formData.associated_doctors?.includes(doc.id)
                    ? "bg-slate-900 border-slate-900 text-white shadow-xl"
                    : "bg-white border-slate-100 text-slate-600 hover:border-primary/30"
                  )}
                >
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-slate-100 flex-shrink-0">
                    {doc.profile_photo ? (
                      <img src={doc.profile_photo} alt={doc.first_name} className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle className="w-full h-full p-2 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-black uppercase tracking-widest truncate">{doc.first_name} {doc.last_name}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{doc.type_name}</p>
                  </div>
                  {formData.associated_doctors?.includes(doc.id) && (
                    <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4 text-white" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {currentStepLabel === 'Vehicles' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">Fleet Management</h4>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Register vehicles and their specific registration details</p>
              </div>
              <button
                onClick={() => setFormData({
                  ...formData,
                  vehicles: [...(formData.vehicles || []), { vehicle_number: '', type: '', model: '' }]
                })}
                className="px-6 h-12 bg-primary text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg hover:brightness-110 flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Add Vehicle
              </button>
            </div>
            <div className="grid grid-cols-1 gap-6">
              {(formData.vehicles || []).map((v: any, vIdx: number) => (
                <div key={vIdx} className="bg-white p-8 rounded-[40px] border border-slate-200 shadow-sm relative group">
                  <button
                    onClick={() => {
                      const newVehs = [...formData.vehicles];
                      newVehs.splice(vIdx, 1);
                      setFormData({ ...formData, vehicles: newVehs });
                    }}
                    className="absolute -top-3 -right-3 w-10 h-10 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-300 hover:text-emergency transition-all shadow-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="space-y-2">
                       <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Vehicle Reg No</label>
                       <input
                         type="text"
                         value={v.vehicle_number}
                         placeholder="WB 01 AB 1234"
                         onChange={e => {
                           const newVehs = [...formData.vehicles];
                           newVehs[vIdx].vehicle_number = e.target.value.toUpperCase();
                           setFormData({ ...formData, vehicles: newVehs });
                         }}
                         className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold font-mono"
                       />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Vehicle Type</label>
                       <select
                         value={v.type}
                         onChange={e => {
                           const newVehs = [...formData.vehicles];
                           newVehs[vIdx].type = e.target.value;
                           setFormData({ ...formData, vehicles: newVehs });
                         }}
                         className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold"
                       >
                         <option value="">Select Type</option>
                         <option value="Basic Life Support">BLS (Basic Life Support)</option>
                         <option value="Advanced Life Support">ALS (Advanced Life Support)</option>
                         <option value="Patient Transport">Patient Transport</option>
                         <option value="Hearse">Hearse / Mortuary</option>
                       </select>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Model / Make</label>
                       <input
                         type="text"
                         value={v.model}
                         placeholder="Force Traveler, Omni, etc."
                         onChange={e => {
                           const newVehs = [...formData.vehicles];
                           newVehs[vIdx].model = e.target.value;
                           setFormData({ ...formData, vehicles: newVehs });
                         }}
                         className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold"
                       />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
                    <div className="space-y-2">
                       <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">Contact <span className="text-emergency">*</span></label>
                       <div className="relative">
                         <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-100 rounded-l-xl flex items-center justify-center px-4 w-14">
                           <span className="text-xs font-black text-slate-500">+91</span>
                         </div>
                         <input
                           type="tel"
                           maxLength={10} minLength={10} pattern="\d{10}"
                           value={v.contact_number}
                           placeholder="10 digit mobile"
                           onChange={e => {
                             const newVehs = [...formData.vehicles];
                             newVehs[vIdx].contact_number = e.target.value.replace(/\D/g, '').substring(0, 10);
                             setFormData({ ...formData, vehicles: newVehs });
                           }}
                           className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl pl-16 pr-4 text-xs font-bold font-mono"
                         />
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">City operation</label>
                       <select
                         value={v.city}
                         onChange={e => {
                           const newVehs = [...formData.vehicles];
                           newVehs[vIdx].city = e.target.value;
                           setFormData({ ...formData, vehicles: newVehs });
                         }}
                         className="w-full h-12 bg-slate-50 border border-slate-100 rounded-xl px-4 text-xs font-bold"
                       >
                         <option value="">Select City</option>
                         {citiesMetadata?.map((c: any) => (
                           <option key={c.name} value={c.name}>{c.name}</option>
                         ))}
                       </select>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Image</label>
                       <div className="flex items-center gap-4">
                         {v.vehicle_image ? (
                           <img src={v.vehicle_image} alt="" className="w-12 h-12 object-cover rounded-xl border border-slate-200" />
                         ) : (
                           <div className="w-12 h-12 border border-slate-200 rounded-xl flex items-center justify-center text-slate-300">
                             <ImageIcon className="w-4 h-4" />
                           </div>
                         )}
                         <label className="flex-1 text-center py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-widest rounded-xl transition-colors cursor-pointer">
                           Upload
                           <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                             const file = e.target.files?.[0];
                             if (file) {
                               const reader = new FileReader();
                               reader.onload = () => {
                                 const newVehs = [...formData.vehicles];
                                 newVehs[vIdx].vehicle_image = reader.result as string;
                                 setFormData({ ...formData, vehicles: newVehs });
                               };
                               reader.readAsDataURL(file);
                             }
                           }} />
                         </label>
                       </div>
                    </div>
                  </div>
                </div>
              ))}
              {(formData.vehicles || []).length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-[40px] flex flex-col items-center justify-center gap-4 opacity-30">
                   <Truck className="w-12 h-12" />
                   <p className="text-[9px] font-black uppercase tracking-[0.3em]">No vehicles registered yet</p>
                </div>
              )}
            </div>
          </div>
        )}

        {currentStepLabel === 'Availability' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            {formData.availability.map((a: any, idx: number) => (
              <div key={idx} className="bg-white rounded-[40px] border border-slate-200 overflow-hidden shadow-sm relative group">
                <div className="p-8 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-800 italic">Service Location {idx + 1}</h4>
                      <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1">Regional Deployment Config</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mr-2">
                      <button 
                        type="button"
                        onClick={() => moveAvailability(idx, 'up')}
                        disabled={idx === 0}
                        className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-primary disabled:opacity-30 border-r border-slate-100 transition-colors"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button 
                        type="button"
                        onClick={() => moveAvailability(idx, 'down')}
                        disabled={idx === formData.availability.length - 1}
                        className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-primary disabled:opacity-30 transition-colors"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                    <button 
                      onClick={() => setFormData({ ...formData, availability: formData.availability.filter((_: any, i: number) => i !== idx) })}
                      className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-400 hover:text-emergency hover:border-emergency/20 transition-all shadow-sm"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-8 space-y-8">
                  {/* Location Info */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Pincode</label>
                      <input 
                        type="text"
                        maxLength={6} minLength={6} pattern="\d{6}"
                        placeholder="6 Digit PIN"
                        value={a.pincode || ''}
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '').substring(0, 6);
                          const newAvail = [...formData.availability];
                          newAvail[idx].pincode = val;
                          setFormData({ ...formData, availability: newAvail });
                          if (val.length === 6) handlePincodeLookup(val, idx);
                        }}
                        className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 tracking-widest text-left focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-2">
                       <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Serviceable Address / Landmarks</label>
                       <input 
                         type="text"
                         placeholder="Specific street, region or hub name"
                         value={a.address || ''}
                         onChange={e => {
                           const newAvail = [...formData.availability];
                           newAvail[idx].address = e.target.value;
                           setFormData({ ...formData, availability: newAvail });
                         }}
                         className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none"
                       />
                    </div>
                  </div>

                  {/* Regional Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                     <div className="space-y-1">
                        <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest block">City</span>
                        <p className="text-sm font-bold text-slate-600">{a.city || '---'}</p>
                     </div>
                     <div className="space-y-1">
                        <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest block">District</span>
                        <p className="text-sm font-bold text-slate-600">{a.district || '---'}</p>
                     </div>
                     <div className="space-y-1">
                        <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest block">State</span>
                        <p className="text-sm font-bold text-slate-600">{a.state || '---'}</p>
                     </div>
                  </div>

                  {/* Geo-Coordinates Info */}
                  <div className="flex items-center justify-between mt-2 mb-4">
                    <h5 className="font-black text-slate-900 text-sm italic">Geo-Coordinates Info</h5>
                    <button
                      type="button"
                      onClick={() => {
                        if ('geolocation' in navigator) {
                          navigator.geolocation.getCurrentPosition(
                            (pos) => {
                              const newAvail = [...formData.availability];
                              newAvail[idx].latitude = pos.coords.latitude;
                              newAvail[idx].longitude = pos.coords.longitude;
                              setFormData({ ...formData, availability: newAvail });
                            },
                            (err) => {
                              console.error("Geolocation error:", err);
                              alert("Unable to retrieve your location. Please check browser permissions.");
                            },
                            { timeout: 10000, enableHighAccuracy: true }
                          );
                        } else {
                          alert("Geolocation is not supported by your browser.");
                        }
                      }}
                      className="flex items-center gap-2 bg-primary/10 text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors cursor-pointer"
                    >
                      <MapPin className="w-4 h-4" /> Capture Current Location
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2">Latitude <MapPin className="w-3 h-3 text-primary" /></label>
                       <input 
                         type="number" step="any"
                         placeholder="e.g. 28.6139"
                         value={a.latitude || ''}
                         onChange={e => {
                           const newAvail = [...formData.availability];
                           newAvail[idx].latitude = e.target.value;
                           setFormData({ ...formData, availability: newAvail });
                         }}
                         className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none"
                       />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2">Longitude <MapPin className="w-3 h-3 text-primary" /></label>
                       <input 
                         type="number" step="any"
                         placeholder="e.g. 77.2090"
                         value={a.longitude || ''}
                         onChange={e => {
                           const newAvail = [...formData.availability];
                           newAvail[idx].longitude = e.target.value;
                           setFormData({ ...formData, availability: newAvail });
                         }}
                         className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none"
                       />
                    </div>
                  </div>

                  {/* Booking Contact Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Booking Phone No</label>
                      <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                          <span className="text-xs font-black text-slate-500">+91</span>
                        </div>
                        <input 
                          type="tel"
                          maxLength={10} minLength={10} pattern="\d{10}"
                          placeholder="10 digit mobile"
                          value={a.booking_phone || ''}
                          onChange={e => {
                            const newAvail = [...formData.availability];
                            newAvail[idx].booking_phone = e.target.value.replace(/\D/g, '').substring(0, 10);
                            setFormData({ ...formData, availability: newAvail });
                          }}
                          className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-20 pr-5 text-sm font-bold text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Booking WhatsApp No</label>
                      <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-2xl flex items-center justify-center px-4 w-16">
                          <span className="text-xs font-black text-success">+91</span>
                        </div>
                        <input 
                          type="tel"
                          maxLength={10} minLength={10} pattern="\d{10}"
                          placeholder="WhatsApp Bookings"
                          value={a.booking_whatsapp || ''}
                          onChange={e => {
                            const newAvail = [...formData.availability];
                            newAvail[idx].booking_whatsapp = e.target.value.replace(/\D/g, '').substring(0, 10);
                            setFormData({ ...formData, availability: newAvail });
                          }}
                          className="w-full h-14 bg-white border border-slate-200 rounded-2xl pl-20 pr-5 text-sm font-bold text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Booking Form URL</label>
                    <input 
                      type="url"
                      placeholder="https://example.com/booking-form"
                      value={a.booking_form_url || ''}
                      onChange={e => {
                        const newAvail = [...formData.availability];
                        newAvail[idx].booking_form_url = e.target.value;
                        setFormData({ ...formData, availability: newAvail });
                      }}
                      className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold text-slate-700 focus:outline-none"
                    />
                  </div>

                  {/* Day Selection */}
                  <div className="space-y-4">
                     <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Operational Days</label>
                     <div className="flex flex-wrap gap-2">
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                          <button 
                            key={day}
                            onClick={() => {
                              const newAvail = [...formData.availability];
                              const d = newAvail[idx].weekdays;
                              newAvail[idx].weekdays = d.includes(day) ? d.filter((item: string) => item !== day) : [...d, day];
                              setFormData({ ...formData, availability: newAvail });
                            }}
                            className={cn(
                              "px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all",
                              a.weekdays.includes(day) ? "bg-slate-900 text-white shadow-lg" : "bg-slate-50 text-slate-400 border border-slate-100 hover:bg-slate-100"
                            )}
                          >
                            {day}
                          </button>
                        ))}
                     </div>
                  </div>

                  {/* Status Toggle 24/7 */}
                  <div className="flex items-center gap-4 p-5 bg-primary/5 rounded-[32px] border border-primary/10">
                     <button 
                       type="button"
                       onClick={() => {
                         const newAvail = [...formData.availability];
                         newAvail[idx].is_24_7 = newAvail[idx].is_24_7 ? 0 : 1;
                         setFormData({ ...formData, availability: newAvail });
                       }}
                       className="flex items-center gap-4 w-full"
                     >
                       {a.is_24_7 ? <ToggleRight className="w-10 h-10 text-primary" /> : <ToggleLeft className="w-10 h-10 text-slate-300" />}
                       <div className="text-left">
                          <h5 className="font-black text-slate-900 text-sm italic">24/7 Availability Coverage</h5>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Continuous Professional Presence</p>
                       </div>
                     </button>
                  </div>

                  {/* Time Slots (Conditionally shown) */}
                  {!a.is_24_7 && (
                    <div className="space-y-6 animate-in slide-in-from-top-4 duration-300">
                       <div className="flex items-center justify-between">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 text-primary">Shift Configuration</label>
                          <button 
                            onClick={() => {
                              const newAvail = [...formData.availability];
                              newAvail[idx].time_slots = [...newAvail[idx].time_slots, { start: '09:00', end: '21:00' }];
                              setFormData({ ...formData, availability: newAvail });
                            }}
                            className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-2 hover:brightness-90"
                          >
                             <Plus className="w-3 h-3" /> Add Range
                          </button>
                       </div>
                       {a.time_slots.map((ts: any, tsIdx: number) => (
                         <div key={tsIdx} className="flex items-center gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                            <div className="flex-1 grid grid-cols-2 gap-4">
                               <div className="space-y-1">
                                  <span className="text-[8px] font-bold text-slate-400 uppercase ml-1">From</span>
                                  <select 
                                    value={ts.start || ''}
                                    onChange={e => {
                                      const newAvail = [...formData.availability];
                                      newAvail[idx].time_slots[tsIdx].start = e.target.value;
                                      setFormData({ ...formData, availability: newAvail });
                                    }}
                                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-700"
                                  >
                                    {timeOptions.map(opt => <option key={opt.val} value={opt.val}>{opt.label}</option>)}
                                  </select>
                               </div>
                               <div className="space-y-1">
                                  <span className="text-[8px] font-bold text-slate-400 uppercase ml-1">To</span>
                                  <select 
                                    value={ts.end || ''}
                                    onChange={e => {
                                      const newAvail = [...formData.availability];
                                      newAvail[idx].time_slots[tsIdx].end = e.target.value;
                                      setFormData({ ...formData, availability: newAvail });
                                    }}
                                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-bold text-slate-700"
                                  >
                                    {timeOptions.map(opt => <option key={opt.val} value={opt.val}>{opt.label}</option>)}
                                  </select>
                               </div>
                            </div>
                            <button 
                              onClick={() => {
                                const newAvail = [...formData.availability];
                                newAvail[idx].time_slots = newAvail[idx].time_slots.filter((_: any, i: number) => i !== tsIdx);
                                if (newAvail[idx].time_slots.length === 0) newAvail[idx].time_slots = [{ start: '09:00', end: '21:00' }];
                                setFormData({ ...formData, availability: newAvail });
                              }}
                              className="w-8 h-8 flex items-center justify-center text-slate-300 hover:text-emergency transition-colors"
                            >
                               <X className="w-4 h-4" />
                            </button>
                         </div>
                       ))}
                    </div>
                  )}

                  {/* Highlighted Special Attraction */}
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center justify-between gap-2">
                       <div className="flex items-center gap-2">
                         <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> 
                         Regional USP / Highlight
                       </div>
                       <button 
                         type="button"
                         onClick={() => {
                           const url = prompt('Enter the destination URL (e.g. https://google.com):');
                           if (url) {
                             const textarea = document.getElementById(`special-attr-${idx}`) as HTMLTextAreaElement;
                             if (textarea) {
                               const start = textarea.selectionStart;
                               const end = textarea.selectionEnd;
                               const text = textarea.value;
                               const selected = text.substring(start, end) || 'link text';
                               const before = text.substring(0, start);
                               const after = text.substring(end);
                               const newVal = `${before}[${selected}](${url})${after}`;
                               
                               const newAvail = [...formData.availability];
                               newAvail[idx].special_attraction = newVal;
                               setFormData({ ...formData, availability: newAvail });
                             }
                           }
                         }}
                         className="flex items-center gap-1 text-[9px] text-primary hover:underline hover:text-primary-dark transition-colors"
                       >
                         <Link2 className="w-3 h-3" /> Add Link
                       </button>
                    </label>
                    <div className="relative group/attr">
                       <div className="absolute inset-0 bg-amber-500/5 rounded-[32px] blur-xl opacity-0 group-hover/attr:opacity-100 transition-opacity" />
                       <textarea 
                         id={`special-attr-${idx}`}
                         value={a.special_attraction || ''}
                         placeholder="Explain what makes this service node special (e.g. specialized equipment, emergency backup available)"
                         onChange={e => {
                           const newAvail = [...formData.availability];
                           newAvail[idx].special_attraction = e.target.value;
                           setFormData({ ...formData, availability: newAvail });
                         }}
                         rows={2}
                         className="w-full bg-white border-2 border-amber-100 rounded-[32px] py-6 px-8 text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-400 relative transition-all placeholder:text-slate-300"
                       />
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <button 
              onClick={addAvailability}
              className="w-full h-24 border-2 border-dashed border-slate-200 rounded-[40px] flex flex-col items-center justify-center gap-2 text-slate-400 hover:border-primary hover:text-primary transition-all group bg-slate-50/20"
            >
              <div className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm">
                <Plus className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-black uppercase tracking-[0.3em]">Deploy New Service Location</span>
            </button>
          </div>
        )}
      </div>

      <div className="p-10 border-t border-slate-100 bg-white/80 backdrop-blur-md sticky bottom-0 flex items-center justify-between shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.05)]">
        <button 
          onClick={() => activeStep > 0 && setActiveStep(prev => prev - 1)}
          disabled={activeStep === 0}
          className="px-8 h-12 border border-slate-200 rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center gap-2 hover:bg-white disabled:opacity-30 transition-all"
        >
          Back
        </button>
        <div className="flex items-center gap-4">
          <button 
            onClick={() => saveProgress()}
            className="h-12 px-6 bg-white border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest hover:border-primary hover:text-primary transition-all shadow-sm"
          >
            Draft Entry
          </button>
          <button 
            onClick={() => {
              if (activeStep === steps.length - 1) {
                handleSubmit();
              } else {
                const label = steps[activeStep];
                if (label === 'Select Type' && !formData.caregiver_type_id) {
                  showAlert('Selection Required', 'Please select a caregiver type to proceed.', 'danger');
                  return;
                }
                if (label === 'POC Profile' || label === 'Basic Profile') {
                  handlePOCProfileSave();
                } else if (label === 'Business Profile') {
                  handleBusinessProfileSave();
                } else if (label === 'Diagnostic Services') {
                  handleDiagnosticServicesSave();
                } else if (label === 'Facilities' && isHospital && (!formData.facilities || formData.facilities.length === 0)) {
                  showAlert('Required', 'Please select at least one facility.', 'danger');
                } else {
                  saveProgress(activeStep + 1);
                }
              }
            }}
            disabled={loading}
            className="px-8 min-w-[160px] h-12 bg-slate-900 text-white rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg hover:brightness-110 transition-all disabled:opacity-50"
          >
            {loading ? <RotateCcw className="w-5 h-5 animate-spin mx-auto" /> : (
              activeStep === steps.length - 1 ? 'Finalize Onboarding' : 'Sync & Proceed'
            )}
          </button>
        </div>
      </div>

      {cropperOpen && selectedImage && (
        <ImageCropperModal 
          image={selectedImage}
          aspectRatio={cropTarget === 'banner' ? 1200/500 : 1}
          outputSize={cropTarget === 'banner' ? { width: 1200, height: 500 } : { width: 512, height: 512 }}
          onCropComplete={base64 => {
            if (cropTarget === 'banner') {
              setFormData({ ...formData, profile: { ...formData.profile, banner_photo: base64 } });
            } else {
              setFormData({ ...formData, profile: { ...formData.profile, profile_photo: base64 } });
            }
            setCropperOpen(false);
          }}
          onCancel={() => setCropperOpen(false)}
        />
      )}
    </div>
  );
}