import {
  ShieldCheck, UserCheck, Eye, Trash2, LogOut, MapPin, Search, Menu,
  ArrowRight, Settings, Mail, FileText, Database, Bell, UserCircle,
  Droplets, Users, GraduationCap, Stethoscope, Activity, ClipboardList,
  ChevronRight, ChevronDown, X, Pencil, ChevronUp, Power, Link2,
  UserPlus, Phone, Smartphone, Building2, Hospital, HardDrive, RotateCcw, Archive, Plus, Zap, HeartPulse, Syringe, Pill, Microscope, Skull, CheckCircle, AlertCircle, Save, Ambulance,
  ShieldAlert, CheckCircle2, CircleDashed, EyeOff, CalendarCheck,
  AtSign, Server, History, Lock, Map, Calendar, AlertTriangle, Info, Download, Upload, LayoutGrid, CheckSquare, Truck, Image as ImageIcon, Sparkles, ExternalLink
} from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon } from '@/src/components/atoms/Components';
import PreloaderScreen from '@/src/components/atoms/Preloader';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { useState, useEffect, useMemo, FormEvent, FC, ChangeEvent, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn, formatDate } from '@/src/lib/utils';
import { useNavigate } from 'react-router-dom';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { motion, AnimatePresence } from 'motion/react';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { SmartAIAssistant } from '@/src/components/molecules/SmartAIAssistant';
import { useOrg } from '@/src/contexts/OrgContext';

// Clears the local admin session and sends the user back to the login screen.
const handleAdminUnauthorized = () => {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_email');
  window.location.href = '/admin';
};

// Counts how many admin API calls failed (non-ok response or non-success status).
const countFailedRequests = async (requests: Promise<Response>[]): Promise<number> => {
  const responses = await Promise.all(requests);
  let failed = 0;
  for (const res of responses) {
    let json: any = null;
    try { json = await res.json(); } catch { /* non-JSON response */ }
    if (!res.ok || json?.status !== 'success') failed++;
  }
  return failed;
};

// Exports rows to a downloadable Excel file.
const exportRowsToExcel = (filename: string, rows: Record<string, any>[]) => {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');
  XLSX.writeFile(workbook, filename);
};

// Minimal sanitizer for user-authored HTML previews (strip <script>, on*= handlers, javascript: URLs).
const sanitizeHtml = (raw: string): string => {
  if (!raw) return '';
  return raw
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/\bon[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/=\s*("|')\s*javascript:[^"']*\1/gi, '="#"');
};

// Browsers block window.open() with large base64 data URLs; open via a Blob URL instead.
const openDocumentUrl = (dataUrl: string) => {
  if (!dataUrl) return;
  if (!dataUrl.startsWith('data:')) {
    window.open(dataUrl, '_blank');
    return;
  }
  fetch(dataUrl)
    .then(res => res.blob())
    .then(blob => {
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        URL.revokeObjectURL(url);
      } else {
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    })
    .catch(() => window.open(dataUrl, '_blank'));
};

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
  const sidebarStorageKey = `admin_sidebar_open_${(localStorage.getItem('admin_email') || 'admin@modaaktar.com').toLowerCase()}`;
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem(sidebarStorageKey);
    return saved === null ? true : saved === 'true';
  });

  useEffect(() => {
    localStorage.setItem(sidebarStorageKey, String(sidebarOpen));
  }, [sidebarStorageKey, sidebarOpen]);
  const [openFlyout, setOpenFlyout] = useState<{ id: string; top: number; left: number } | null>(null);
  useEffect(() => {
    if (sidebarOpen) setOpenFlyout(null);
  }, [sidebarOpen]);
  const [stats, setStats] = useState<any>(null);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
  const [dropdownNotifications, setDropdownNotifications] = useState<any[]>([]);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [showGlobalSearchResults, setShowGlobalSearchResults] = useState(false);
  const [handshakeSearch, setHandshakeSearch] = useState('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void; type?: 'success' | 'info' | 'danger' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const globalSearchRef = useRef<HTMLDivElement>(null);
  const globalSearchInputRef = useRef<HTMLInputElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const adminEmail = localStorage.getItem('admin_email') || 'admin@modaaktar.com';
  const adminRawName = adminEmail.split('@')[0] || 'Admin';
  const adminDisplayName = adminRawName.charAt(0).toUpperCase() + adminRawName.slice(1);
  const adminInitials = adminDisplayName.slice(0, 2).toUpperCase();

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
    if (type !== 'danger') {
      showToast(message || title, undefined, false, type);
      return;
    }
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
    { id: 'contact_analytics', label: 'Contact Analytics', icon: Icons.BarChart3 },
    { id: 'ratings', label: 'Ratings', icon: Icons.Star },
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

  const showToast = (message: string, undo?: () => void, persistent = false, type: 'success' | 'info' | 'danger' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, undo, type });
    if (!persistent) {
      toastTimerRef.current = setTimeout(() => setToast(null), 4500);
    }
  };
  const showUndoToast = (message: string, undo: () => void) => showToast(message, undo, true);

  const fetchDashboardStats = () => {
    fetch('/api/admin/dashboard-stats')
      .then(res => {
        if (res.status === 401) {
          handleAdminUnauthorized();
          return null;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (!data) return;
        if (data.status === 'success') {
          setStats(data.data);
          setDashboardError(null);
        } else {
          setDashboardError(data.message || 'Unable to load dashboard metrics.');
        }
      })
      .catch(err => {
        console.error('Failed to fetch dashboard stats:', err);
        setDashboardError('Unable to reach dashboard metrics API. Check server connection.');
      });
  };

  const fetchDropdownNotifications = () => {
    fetch('/api/notifications')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success') {
          const recentNotifs = data.data.slice(0, 10);
          setDropdownNotifications(recentNotifs);

          const lastReadText = localStorage.getItem('admin_last_read_notifications');
          const lastReadTimestamp = lastReadText ? new Date(lastReadText).getTime() : 0;

          if (recentNotifs.length > 0 && new Date(recentNotifs[0].created_at).getTime() > lastReadTimestamp) {
            setHasUnreadNotifications(true);
          } else {
            setHasUnreadNotifications(false);
          }
        }
      })
      .catch(err => console.error('Failed to fetch notifications:', err));
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (globalSearchRef.current && !globalSearchRef.current.contains(e.target as Node)) {
        setShowGlobalSearchResults(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setShowNotificationsDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        globalSearchInputRef.current?.focus();
        globalSearchInputRef.current?.select();
        setShowGlobalSearchResults(true);
        return;
      }
      if (e.key === 'Escape') {
        setShowGlobalSearchResults(false);
        setShowNotificationsDropdown(false);
        setDialog(prev => (prev.show ? { ...prev, show: false } : prev));
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!isSuperAdmin) return;

    fetchDashboardStats();
    fetchDropdownNotifications();

    let statsInterval: ReturnType<typeof setInterval>;
    if (activeMenu === 'verification') { // activeMenu 'verification' means dashboard in admin panel
      statsInterval = setInterval(() => {
        if (document.hidden) return;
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
    fetch('/api/caregivers?includeInactive=true')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success') {
          // Map backend format to local UI format if needed, or just use as is
          // The UI uses image, name, profession, isVerified
          const mapped = data.data.map((c: any) => ({
            id: c.id.toString(),
            name: c.display_name,
            email: c.display_email,
            mobile: c.mobile || '',
            profession: c.type_name,
            image: c.display_image || 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=200',
            isVerified: !!c.is_verified,
            is_verified: !!c.is_verified,
            is_deleted: !!c.is_deleted,
            type: c.business_name ? 'Business' : 'Individual'
          }));
          setCaregivers(mapped);
        }
      })
      .catch(err => console.error('Failed to fetch caregivers:', err));

    return () => {
      if (statsInterval) clearInterval(statsInterval);
    };
  }, [isSuperAdmin, activeMenu]);

  const toggleVerify = async (id: string, isUndo = false) => {
    const caregiver = caregivers.find(c => c.id === id);
    if (!caregiver || verifyingId === id) return;

    const nextVerified = !caregiver.isVerified;
    setVerifyingId(id);
    try {
      const res = await fetch(`/api/caregivers/${id}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_verified: nextVerified ? 1 : 0 })
      });
      const json = await res.json();
      if (res.ok && json.status === 'success') {
        setCaregivers(prev => prev.map(c =>
          c.id === id ? { ...c, isVerified: nextVerified, is_verified: nextVerified } : c
        ));
        fetchDashboardStats();
        if (!isUndo) {
          showToast(
            `${caregiver.name || 'Provider'} ${nextVerified ? 'verified' : 'moved to pending'}.`,
            () => toggleVerify(id, true)
          );
        } else {
          setToast(null);
        }
      } else {
        showAlert('Verification Failed', json.message || 'Could not update provider verification status.', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Network Error', 'Failed to reach the server while updating verification status.', 'danger');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleCaregiverDelete = async (id: string) => {
    showConfirm(
      'Permanent Removal',
      'Are you sure you want to permanently remove this provider application?',
      async () => {
        try {
          const response = await fetch(`/api/caregivers/${id}/permanent`, { method: 'DELETE' });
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

  const searchableSections = useMemo(() => {
    const items: { id: string; label: string; group?: string; icon: any }[] = [];
    const walk = (list: MenuItem[], group?: string) => {
      list.forEach(item => {
        if (item.subItems?.length) {
          walk(item.subItems, item.label);
        } else {
          items.push({ id: item.id, label: item.label, group, icon: item.icon });
        }
      });
    };
    walk(menuStructure);
    return items;
  }, []);

  const filteredPendingHandshakes = useMemo(() => {
    const q = handshakeSearch.trim().toLowerCase();
    return caregivers.filter((c: any) => {
      if (c.isVerified || c.is_deleted) return false;
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.profession || '').toLowerCase().includes(q) ||
        (c.mobile || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      );
    });
  }, [caregivers, handshakeSearch]);

  if (!authReady) return <PreloaderScreen label="Verifying Admin Token..." />;
  if (!isSuperAdmin) return null;

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-primary text-white/70 pt-6">
      <div className={cn("flex items-center mb-10 shrink-0", !sidebarOpen && !mobileSidebarOpen ? "lg:justify-center lg:px-0 gap-4 px-6 pl-8" : "gap-4 px-6 pl-8")}>
        <div className={cn("w-10 h-10 bg-white/10 backdrop-blur-md flex items-center justify-center shadow-lg shadow-black/20 shrink-0 overflow-hidden border border-white/10 group transition-all duration-300", !sidebarOpen && !mobileSidebarOpen ? "lg:rounded-full rounded-xl" : "rounded-xl")}>
          {settings?.admin_logo ? (
            <BrandAssetImage
              src={settings.admin_logo}
              alt="Logo"
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
            />
          ) : (
            <ShieldCheck className="w-6 h-6 text-white" />
          )}
        </div>
        <div className={cn("transition-opacity duration-300", !sidebarOpen && !mobileSidebarOpen && "lg:hidden lg:opacity-0")}>
          <h1 className="font-black text-xl tracking-tighter text-white italic leading-none whitespace-nowrap">{settings?.org_name || 'MoDaaktar'}</h1>
          <p className="text-[8px] font-black uppercase text-white/50 tracking-widest mt-1">Superadmin Console</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 custom-scrollbar pb-4">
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
              openFlyout={openFlyout}
              setOpenFlyout={setOpenFlyout}
              isDarkTheme={true}
            />
          ))}
        </nav>
      </div>

      <div className="mt-auto p-3 border-t border-white/10 shrink-0 bg-primary">
        <div className={cn(
          "flex items-center rounded-2xl bg-white/10 border border-white/10 p-2.5 transition-all",
          !sidebarOpen && !mobileSidebarOpen ? "lg:flex-col lg:gap-2.5 lg:p-2" : "justify-between gap-2.5"
        )}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/20 border border-white/15 flex items-center justify-center font-bold text-xs text-white shrink-0">
              {adminInitials}
            </div>
            <div className={cn("min-w-0", !sidebarOpen && !mobileSidebarOpen && "lg:hidden")}>
              <p className="text-xs font-bold text-white truncate leading-tight">{adminDisplayName}</p>
              <p className="text-[10px] font-medium text-white/60 truncate leading-tight mt-0.5">Superadmin</p>
            </div>
          </div>
          <Tooltip content="Logout" side="top">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex bg-slate-50 min-h-screen items-start">
      {/* Desktop Sidebar */}
      <aside className={cn(
        "hidden lg:flex flex-col transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] sticky top-3 h-[calc(100vh-24px)] z-[60] shrink-0 ml-3",
        sidebarOpen ? "w-64" : "w-20"
      )}>
        <div className="flex flex-col h-full bg-primary shadow-xl rounded-3xl overflow-hidden">
          {renderSidebarContent()}
        </div>
        <Tooltip content={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"} side="right" className="absolute -right-4 top-6 z-[70]">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className="w-8 h-8 bg-primary border border-white/20 rounded-full flex items-center justify-center text-white shadow-xl hover:scale-110 transition-transform group"
          >
            {sidebarOpen ? <ChevronRight className="w-4 h-4 rotate-180" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </Tooltip>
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
        {renderSidebarContent()}
        <button
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="absolute right-4 top-6 text-white/50 hover:text-white transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        {/* Top Header */}
        <header className="h-14 bg-slate-50/85 backdrop-blur-md border-b border-slate-200/60 flex items-center justify-between px-4 md:px-6 sticky top-0 z-50">
          <div className="flex items-center gap-3 flex-1">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div ref={globalSearchRef} className="relative max-w-sm w-full hidden md:block">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                ref={globalSearchInputRef}
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  setShowGlobalSearchResults(true);
                }}
                onFocus={() => setShowGlobalSearchResults(true)}
                placeholder="Search sections or providers..."
                aria-label="Search sections or providers"
                className="w-full pl-9 pr-16 py-1.5 bg-white border border-slate-200/80 rounded-full text-xs focus:ring-2 focus:ring-primary/10 transition-all placeholder:text-slate-400"
              />
              {globalSearch ? (
                <button
                  type="button"
                  onClick={() => { setGlobalSearch(''); setShowGlobalSearchResults(false); }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden lg:inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-bold text-slate-400 bg-slate-50 border border-slate-200 rounded-md absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  {typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}
                </kbd>
              )}
              {showGlobalSearchResults && globalSearch.trim().length > 0 && (() => {
                const q = globalSearch.trim().toLowerCase();
                const matchedSections = searchableSections.filter(s =>
                  s.label.toLowerCase().includes(q) || (s.group || '').toLowerCase().includes(q)
                ).slice(0, 5);
                const matchedCaregivers = caregivers.filter(c =>
                  !c.is_deleted && (
                    (c.name || '').toLowerCase().includes(q) ||
                    (c.profession || '').toLowerCase().includes(q) ||
                    (c.mobile || '').toLowerCase().includes(q)
                  )
                ).slice(0, 5);
                return (
                  <div className="absolute left-0 right-0 top-full mt-2 bg-white border border-slate-100 rounded-2xl shadow-2xl overflow-hidden z-[80] max-h-96 overflow-y-auto">
                    {matchedSections.length > 0 && (
                      <div className="p-2 border-b border-slate-50">
                        <p className="px-3 py-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">Sections</p>
                        {matchedSections.map(sec => {
                          const IconComp = sec.icon;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => {
                                setIsAddingCaregiver(false);
                                setActiveMenu(sec.id);
                                setShowGlobalSearchResults(false);
                                setGlobalSearch('');
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-50 text-left transition-colors"
                            >
                              <div className="flex items-center gap-2.5">
                                <IconComp className="w-4 h-4 text-primary" />
                                <span className="text-xs font-bold text-slate-800">{sec.label}</span>
                              </div>
                              {sec.group && <span className="text-[10px] font-semibold text-slate-400">{sec.group}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {matchedCaregivers.length > 0 && (
                      <div className="p-2">
                        <p className="px-3 py-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">Providers</p>
                        {matchedCaregivers.map(cg => (
                          <button
                            key={cg.id}
                            type="button"
                            onClick={() => {
                              setEditingCaregiverId(Number(cg.id));
                              setIsAddingCaregiver(true);
                              setShowGlobalSearchResults(false);
                              setGlobalSearch('');
                            }}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-50 text-left transition-colors"
                          >
                            <div>
                              <p className="text-xs font-bold text-slate-900">{cg.name || 'Incomplete Profile'}</p>
                              <p className="text-[10px] text-slate-400">{cg.profession} {cg.mobile ? `• ${cg.mobile}` : ''}</p>
                            </div>
                            <span className={cn(
                              "px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider",
                              cg.isVerified ? "bg-success/10 text-success" : "bg-amber-50 text-amber-600"
                            )}>
                              {cg.isVerified ? 'Verified' : 'Pending'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {matchedSections.length === 0 && matchedCaregivers.length === 0 && (
                      <div className="px-4 py-6 text-center text-xs font-semibold text-slate-400">
                        No sections or providers match "{globalSearch}"
                      </div>
                    )}
                  </div>
                );
              })()}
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
              <div ref={notificationsRef} className="relative">
                <Tooltip content="Notifications" side="bottom">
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
                    aria-label="Notifications"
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
                </Tooltip>
                {showNotificationsDropdown && (
                  <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-slate-100 rounded-3xl shadow-2xl overflow-hidden z-[80]">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-black text-slate-900 uppercase tracking-wider">Notifications</p>
                        <p className="text-[10px] font-semibold text-slate-400">Recent system broadcasts</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotificationsDropdown(false);
                          setIsAddingCaregiver(false);
                          setActiveMenu('notifications');
                        }}
                        className="text-[10px] font-black uppercase tracking-widest text-primary hover:underline"
                      >
                        Manage All
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-50">
                      {dropdownNotifications.length === 0 ? (
                        <div className="px-6 py-10 text-center">
                          <Bell className="w-7 h-7 text-slate-200 mx-auto mb-2" />
                          <p className="text-xs font-bold text-slate-400">No active notifications</p>
                        </div>
                      ) : (
                        dropdownNotifications.map((n: any) => (
                          <div key={n.id} className="px-5 py-3.5 hover:bg-slate-50/70 transition-colors">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-black text-slate-900 line-clamp-1">{n.title || 'Notification'}</p>
                              <span className="text-[9px] font-bold text-slate-400 shrink-0">
                                {n.created_at ? formatDate(n.created_at) : ''}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                              {String(n.message || '').replace(/<[^>]*>/g, '')}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Dynamic Canvas Area */}
        <main className="w-full flex-1 overflow-x-hidden">
          <div className="max-w-7xl mx-auto p-4 md:p-6">
            {isAddingCaregiver ? (
              <CaregiverForm
                onClose={() => {
                  setIsAddingCaregiver(false);
                  setEditingCaregiverId(null);
                  // Refresh caregivers for verification desk
                  fetch('/api/caregivers?includeInactive=true')
                    .then(res => res.json())
                    .then(data => {
                      if (data.status === 'success') {
                        const mapped = data.data.map((c: any) => ({
                          id: c.id.toString(),
                          name: c.display_name,
                          email: c.display_email,
                          mobile: c.mobile || '',
                          profession: c.type_name,
                          image: c.display_image || 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=200',
                          isVerified: !!c.is_verified,
                          is_verified: !!c.is_verified,
                          is_deleted: !!c.is_deleted,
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
            ) : activeMenu === 'verification' ? (() => {
              const caregiverTypes = stats?.caregiverTypes || [];
              const totalCaregivers = caregiverTypes.reduce((sum: number, t: any) => sum + (Number(t.total) || 0), 0);
              const verifiedCaregivers = caregiverTypes.reduce((sum: number, t: any) => sum + (Number(t.verified) || 0), 0);
              const activeCaregivers = caregiverTypes.reduce((sum: number, t: any) => sum + (Number(t.active) || 0), 0);
              const verificationRate = totalCaregivers > 0 ? Math.round((verifiedCaregivers / totalCaregivers) * 100) : 0;
              const pendingCount = caregivers.filter((c: any) => !c.isVerified && !c.is_deleted).length;
              const hour = new Date().getHours();
              const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
              const iconMap: Record<string, any> = {
                'Individual Caregiver': UserCircle,
                'Hospital': Hospital,
                'Drug Store': Pill,
                'Ambulance': Ambulance,
                'Mortuary Van': Truck,
                'Diagnostic Center': Microscope
              };

              return (
                <div className="space-y-5">
                  {/* Minimal Command Header */}
                  <div className="relative bg-gradient-to-r from-primary to-[#2DD4BF] rounded-2xl px-6 py-4 overflow-hidden shadow-md shadow-primary/15">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-white/10 rounded-full blur-2xl -mr-16 -mt-16" />
                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-white/80 text-[11px] font-semibold mb-0.5">
                          <span className={cn("w-1.5 h-1.5 rounded-full", dbStatus === 'connected' ? 'bg-lime-300' : 'bg-rose-300')} />
                          <span>{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                          <span>•</span>
                          <span>Odisha Health Network</span>
                        </div>
                        <h2 className="text-xl md:text-2xl font-black text-white tracking-tight">
                          {greeting}, {adminDisplayName}
                        </h2>
                        <p className="text-white/85 text-xs font-medium mt-0.5">
                          {pendingCount > 0
                            ? `${pendingCount} pending ${pendingCount === 1 ? 'approval' : 'approvals'} across ${stats?.activeDistricts || 0} districts • ${verificationRate}% verified`
                            : `All providers verified across ${stats?.activeDistricts || 0} active districts`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          onClick={() => { setEditingCaregiverId(null); setIsAddingCaregiver(true); }}
                          className="px-3.5 py-2 bg-white/15 backdrop-blur-md border border-white/25 text-white rounded-xl text-xs font-bold hover:bg-white/25 transition-all flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Caregiver
                        </button>
                        <button
                          onClick={() => setActiveMenu('caregivers')}
                          className="px-3.5 py-2 bg-white text-primary rounded-xl text-xs font-bold hover:shadow-md transition-all flex items-center gap-1.5"
                        >
                          <Users className="w-3.5 h-3.5" /> Directory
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

                  {dashboardError && dbStatus !== 'error' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                        <p className="text-xs font-bold text-amber-900">{dashboardError}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => fetchDashboardStats()}
                        className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition-colors shrink-0"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {/* Executive KPI Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <StatCard
                      label="Total Caregivers"
                      value={totalCaregivers}
                      icon={Stethoscope}
                      color="primary"
                      badge={`${verificationRate}% Verified`}
                      progress={verificationRate}
                      footerText={`${activeCaregivers} active • ${verifiedCaregivers} verified`}
                      onClick={() => setActiveMenu('caregivers')}
                    />
                    <StatCard
                      label="Total Beneficiaries"
                      value={stats?.beneficiaries?.total || 0}
                      icon={Users}
                      color="success"
                      badge={`${stats?.beneficiaries?.online || 0} Online`}
                      footerText={`${stats?.beneficiaries?.active || 0} active • ${stats?.beneficiaries?.verified || 0} verified`}
                      onClick={() => setActiveMenu('beneficiaries')}
                    />
                    <StatCard
                      label="Pending Approvals"
                      value={pendingCount}
                      icon={ShieldAlert}
                      color={pendingCount > 0 ? "emergency" : "success"}
                      badge={pendingCount > 0 ? "Needs Review" : "All Clear"}
                      footerText={pendingCount > 0 ? "Awaiting admin verification" : "Verification queue is empty"}
                      onClick={() => setActiveMenu('caregivers')}
                    />
                    <StatCard
                      label="Active Districts"
                      value={stats?.activeDistricts || 0}
                      icon={MapPin}
                      color="primary"
                      isLiveHub={true}
                      footerText="Verified district coverage"
                      onClick={() => setActiveMenu('caregivers')}
                    />
                  </div>

                  {/* Main Operational Split: Queue (2/3) + Network Mix & Launchpad (1/3) */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
                    {/* Pending Verifications Queue */}
                    <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-emergency/10 flex items-center justify-center text-emergency shrink-0">
                            <Icons.ShieldAlert className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-black text-slate-900 tracking-tight">Verification Queue</h3>
                              <span className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-bold",
                                pendingCount > 0 ? "bg-emergency/10 text-emergency" : "bg-success/10 text-success"
                              )}>
                                {filteredPendingHandshakes.length}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">Review provider details or approve directly</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="relative flex-1 sm:flex-initial">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                            <input
                              type="text"
                              value={handshakeSearch}
                              onChange={(e) => setHandshakeSearch(e.target.value)}
                              placeholder="Search queue..."
                              aria-label="Search verification queue"
                              className="pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200/70 rounded-full text-xs focus:ring-2 focus:ring-primary/15 w-full sm:w-40"
                            />
                            {handshakeSearch && (
                              <button
                                type="button"
                                onClick={() => setHandshakeSearch('')}
                                aria-label="Clear queue search"
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <button onClick={() => setActiveMenu('caregivers')} className="h-8 px-3 bg-slate-900 text-white font-bold text-[11px] rounded-lg hover:bg-black transition-all shrink-0">
                            View All
                          </button>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="text-left bg-slate-50/70 border-b border-slate-100">
                              <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Provider</th>
                              <th className="px-3 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Category</th>
                              <th className="px-3 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Mobile</th>
                              <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredPendingHandshakes.slice(0, 6).map((row: any) => (
                              <tr key={row.id} className="group hover:bg-slate-50/70 transition-colors">
                                <td className="px-5 py-2.5">
                                  <button
                                    type="button"
                                    onClick={() => { setEditingCaregiverId(Number(row.id)); setIsAddingCaregiver(true); }}
                                    className="flex items-center gap-2.5 text-left"
                                  >
                                    <div className="w-8 h-8 rounded-lg border border-slate-100 overflow-hidden shrink-0 bg-slate-50 flex items-center justify-center">
                                      {row.image ? (
                                        <img src={row.image} alt="" className="w-full h-full object-cover" />
                                      ) : (
                                        <UserCircle className="w-5 h-5 text-slate-300" />
                                      )}
                                    </div>
                                    <div>
                                      <p className="text-xs font-bold text-slate-900 group-hover:text-primary transition-colors">{row.name || 'Incomplete Profile'}</p>
                                      <p className="text-[11px] text-slate-400">{row.type || 'Provider'}</p>
                                    </div>
                                  </button>
                                </td>
                                <td className="px-3 py-2.5">
                                  <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                    {row.profession || 'Awaiting Data'}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-[11px] font-mono text-slate-600">{row.mobile || '—'}</td>
                                <td className="px-5 py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => { setEditingCaregiverId(Number(row.id)); setIsAddingCaregiver(true); }}
                                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold hover:bg-slate-200 transition-all"
                                    >
                                      Review
                                    </button>
                                    <button
                                      type="button"
                                      disabled={verifyingId === row.id}
                                      onClick={() => toggleVerify(row.id)}
                                      className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-bold hover:opacity-90 disabled:opacity-50 transition-all"
                                    >
                                      {verifyingId === row.id ? 'Verifying...' : 'Verify'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                            {filteredPendingHandshakes.length === 0 && (
                              <tr>
                                <td colSpan={4} className="px-6 py-10 text-center">
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center text-success">
                                      <Icons.ShieldCheck className="w-5 h-5" />
                                    </div>
                                    <div>
                                      <p className="text-xs font-bold text-slate-800">
                                        {handshakeSearch ? 'No matching providers in queue' : 'All caught up!'}
                                      </p>
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        {handshakeSearch ? 'Try another name, category, or mobile number.' : 'Every registered provider is currently verified.'}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Right Rail: Caregiver Network Mix + Quick Launchpad */}
                    <div className="space-y-4">
                      {/* Caregiver Network Mix */}
                      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4">
                        <div className="flex items-center justify-between mb-3.5">
                          <div>
                            <h3 className="text-sm font-black text-slate-900 tracking-tight">Provider Mix</h3>
                            <p className="text-[11px] text-slate-500">By category</p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold">
                            {totalCaregivers} Total
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {caregiverTypes.length === 0 ? (
                            <p className="text-xs text-slate-400 py-4 text-center">Loading category breakdown...</p>
                          ) : (
                            caregiverTypes.map((type: any) => {
                              const IconComp = iconMap[type.name] || Stethoscope;
                              const count = Number(type.total) || 0;
                              const verified = Number(type.verified) || 0;
                              const pct = totalCaregivers > 0 ? Math.round((count / totalCaregivers) * 100) : 0;
                              return (
                                <button
                                  key={type.id}
                                  type="button"
                                  onClick={() => setActiveMenu('caregivers')}
                                  className="w-full text-left group"
                                >
                                  <div className="flex items-center justify-between mb-1">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="w-7 h-7 rounded-lg bg-primary/5 text-primary flex items-center justify-center shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                                        <IconComp className="w-3.5 h-3.5" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-800 truncate">{type.name}</p>
                                        <p className="text-[10px] text-slate-400">{verified} verified • {type.active || 0} active</p>
                                      </div>
                                    </div>
                                    <span className="text-xs font-black text-slate-900 shrink-0 ml-2">{count}</span>
                                  </div>
                                  <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-primary to-[#2DD4BF] rounded-full transition-all duration-500"
                                      style={{ width: `${Math.max(pct, count > 0 ? 6 : 0)}%` }}
                                    />
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Quick Launchpad */}
                      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4">
                        <h3 className="text-sm font-black text-slate-900 tracking-tight mb-0.5">Quick Actions</h3>
                        <p className="text-[11px] text-slate-500 mb-3">Frequent admin workflows</p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveMenu('notifications')}
                            className="p-2.5 rounded-xl bg-slate-50 hover:bg-primary/5 border border-slate-100 hover:border-primary/20 text-left transition-all group"
                          >
                            <Bell className="w-3.5 h-3.5 text-primary mb-1" />
                            <p className="text-xs font-bold text-slate-800 group-hover:text-primary">Broadcast</p>
                            <p className="text-[10px] text-slate-400">Send alert</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveMenu('beneficiaries')}
                            className="p-2.5 rounded-xl bg-slate-50 hover:bg-success/5 border border-slate-100 hover:border-success/20 text-left transition-all group"
                          >
                            <UserCircle className="w-3.5 h-3.5 text-success mb-1" />
                            <p className="text-xs font-bold text-slate-800 group-hover:text-success">Beneficiaries</p>
                            <p className="text-[10px] text-slate-400">User directory</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!expandedMenus.includes('settings')) setExpandedMenus(prev => [...prev, 'settings']);
                              setActiveMenu('org_settings');
                            }}
                            className="p-2.5 rounded-xl bg-slate-50 hover:bg-primary/5 border border-slate-100 hover:border-primary/20 text-left transition-all group"
                          >
                            <Settings className="w-3.5 h-3.5 text-slate-600 group-hover:text-primary mb-1" />
                            <p className="text-xs font-bold text-slate-800 group-hover:text-primary">Org Settings</p>
                            <p className="text-[10px] text-slate-400">Branding & keys</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!expandedMenus.includes('settings')) setExpandedMenus(prev => [...prev, 'settings']);
                              setActiveMenu('backup_restore');
                            }}
                            className="p-2.5 rounded-xl bg-slate-50 hover:bg-primary/5 border border-slate-100 hover:border-primary/20 text-left transition-all group"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-slate-600 group-hover:text-primary mb-1" />
                            <p className="text-xs font-bold text-slate-800 group-hover:text-primary">Backups</p>
                            <p className="text-[10px] text-slate-400">Snapshot</p>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })() : activeMenu === 'org_settings' ? (
              <OrgSettingsManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'smtp_settings' ? (
              <SMTPSettingsManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'email_templates' ? (
              <EmailTemplatesManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'backup_restore' ? (
              <BackupRestoreManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'beneficiaries' ? (
              <BeneficiaryManager showConfirm={showConfirm} showAlert={showAlert} triggerEmail={triggerEmail} onRefreshStats={fetchDashboardStats} onShowUndoToast={showUndoToast} />
            ) : activeMenu === 'caregivers' ? (
              <CaregiverManager showConfirm={showConfirm} showAlert={showAlert} triggerEmail={triggerEmail} onRefreshStats={fetchDashboardStats} onShowUndoToast={showUndoToast} />
            ) : activeMenu === 'notifications' ? (
              <NotificationManager showConfirm={showConfirm} showAlert={showAlert} onShowUndoToast={showUndoToast} />
            ) : activeMenu === 'contact_analytics' ? (
              <ContactAnalyticsManager />
            ) : activeMenu === 'ratings' ? (
              <RatingModerationManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'salutations' ? (
              <EntityManager
                title="Salutations"
                endpoint="salutations"
                subtitle="Manage professional titles and greeting prefixes for the platform."
                placeholder="e.g. Dr., Mr., Prof."
                showConfirm={showConfirm}
                showAlert={showAlert}
                onShowUndoToast={showUndoToast}
              />
            ) : activeMenu === 'blood_group' ? (
              <EntityManager
                title="Blood Groups"
                endpoint="blood-groups"
                subtitle="Manage available blood groups in the system."
                placeholder="e.g. A+, O-, B+"
                showConfirm={showConfirm}
                showAlert={showAlert}
                onShowUndoToast={showUndoToast}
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
                onShowUndoToast={showUndoToast}
              />
            ) : activeMenu === 'qualifications' ? (
              <EntityManager
                title="Qualifications"
                endpoint="qualifications"
                subtitle="Manage educational and professional certifications."
                placeholder="e.g. MBBS, GNM, B.Sc Nursing"
                showConfirm={showConfirm}
                showAlert={showAlert}
                onShowUndoToast={showUndoToast}
              />
            ) : activeMenu === 'hospital_facilities' ? (
              <EntityManager
                title="Hospital Facilities"
                endpoint="hospital-facilities"
                subtitle="Manage available amenities and features at hospitals."
                placeholder="e.g. ICU, Emergency, Pharmacy, Parking"
                showConfirm={showConfirm}
                showAlert={showAlert}
                onShowUndoToast={showUndoToast}
              />
            ) : activeMenu === 'diagnostic_types' ? (
              <EntityManager
                title="Diagnostic Types"
                endpoint="diagnostic-types"
                subtitle="Categorize different types of lab tests and scans."
                placeholder="e.g. Radiology, Pathology"
                showConfirm={showConfirm}
                showAlert={showAlert}
                onShowUndoToast={showUndoToast}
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
                onShowUndoToast={showUndoToast}
              />
            ) : activeMenu === 'speciality_types' ? (
              <EntityManager
                title="Speciality Types"
                endpoint="speciality-types"
                subtitle="Broad groupings for medical specialisations."
                placeholder="e.g. Cardiology, Orthopedics"
                showConfirm={showConfirm}
                showAlert={showAlert}
                onShowUndoToast={showUndoToast}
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
                onShowUndoToast={showUndoToast}
              />
            ) : (
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
                <div className="w-24 h-24 bg-slate-100 rounded-[32px] flex items-center justify-center mb-8 border border-slate-200 shadow-inner">
                  <Settings className="w-10 h-10 text-slate-300 animate-[spin_8s_linear_infinite]" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Coming Soon</h2>
                <p className="text-slate-500 text-xs font-medium max-w-sm mx-auto leading-relaxed">
                  This section is currently being updated.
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

      {/* Compact Minimal Confirmation & Error Dialog */}
      {dialog.show && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-dialog-title"
          onClick={() => setDialog(prev => ({ ...prev, show: false }))}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="p-5 flex items-start gap-3.5">
              <div className={cn(
                "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                dialog.type === 'danger' ? "bg-emergency/10 text-emergency" : dialog.type === 'success' ? "bg-success/10 text-success" : "bg-primary/10 text-primary"
              )}>
                {dialog.type === 'danger' ? <AlertTriangle className="w-5 h-5" /> : dialog.type === 'success' ? <ShieldCheck className="w-5 h-5" /> : <Info className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="admin-dialog-title" className="text-sm font-black text-slate-900 tracking-tight capitalize">{dialog.title}</h3>
                <p className="text-slate-600 text-xs font-medium leading-relaxed mt-1">{dialog.message}</p>
              </div>
            </div>

            <div className="px-5 py-3.5 flex items-center justify-end gap-2 bg-slate-50/70 border-t border-slate-100">
              {dialog.showCancel && (
                <button
                  type="button"
                  onClick={() => setDialog(prev => ({ ...prev, show: false }))}
                  className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-100 transition-all"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (dialog.onConfirm) dialog.onConfirm();
                  setDialog(prev => ({ ...prev, show: false }));
                }}
                className={cn(
                  "px-4 h-9 rounded-xl font-bold text-xs text-white transition-all active:scale-95",
                  dialog.type === 'danger' ? "bg-emergency hover:opacity-90" : dialog.type === 'success' ? "bg-success hover:opacity-90" : "bg-primary hover:opacity-90"
                )}
              >
                {dialog.showCancel ? 'Confirm' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Feedback & Undo Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[9998] flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-4 duration-200 max-w-sm"
        >
          {toast.type === 'danger' ? (
            <AlertCircle className="w-4 h-4 text-emergency shrink-0" />
          ) : toast.type === 'info' ? (
            <Info className="w-4 h-4 text-[#2DD4BF] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          )}
          <span className="text-xs font-semibold leading-snug">{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={async () => {
                const fn = toast.undo;
                setToast(null);
                if (fn) await fn();
              }}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-black text-white transition-colors"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-white/50 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

const ITEMS_PER_PAGE = 20;

function Pagination({
  currentPage,
  totalItems,
  onPageChange,
  pageSize
}: {
  currentPage: number,
  totalItems: number,
  onPageChange: (page: number) => void,
  pageSize?: number
}) {
  const size = pageSize && pageSize > 0 ? pageSize : ITEMS_PER_PAGE;
  const totalPages = Math.ceil(totalItems / size);

  // Keep the current page valid after deletions/searches shrink the list.
  useEffect(() => {
    if (currentPage > totalPages && currentPage > 1) {
      onPageChange(Math.max(1, totalPages));
    }
  }, [currentPage, totalPages, onPageChange]);

  if (totalPages <= 1) return null;

  const getPageNumbers = () => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: (number | 'ellipsis')[] = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    if (start > 2) pages.push('ellipsis');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  };

  return (
    <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/40">
      <p className="text-[11px] font-semibold text-slate-500">
        Showing <span className="font-bold text-slate-900">{(currentPage - 1) * size + 1}</span>–<span className="font-bold text-slate-900">{Math.min(currentPage * size, totalItems)}</span> of <span className="font-bold text-slate-900">{totalItems}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
          className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-primary disabled:opacity-30 transition-all active:scale-95"
        >
          <ChevronRight className="w-3.5 h-3.5 rotate-180" />
        </button>

        <div className="flex items-center gap-1">
          {getPageNumbers().map((page, idx) =>
            page === 'ellipsis' ? (
              <span key={`e-${idx}`} className="px-1.5 text-xs text-slate-400">…</span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                aria-current={currentPage === page ? 'page' : undefined}
                className={cn(
                  "w-7 h-7 rounded-lg font-bold text-xs transition-all active:scale-95",
                  currentPage === page
                    ? "bg-primary text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-600 hover:text-slate-900"
                )}
              >
                {page}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
          className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-primary disabled:opacity-30 transition-all active:scale-95"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function ViewModeToggle({
  viewMode,
  onChange,
}: {
  viewMode: 'table' | 'cards';
  onChange: (mode: 'table' | 'cards') => void;
}) {
  return (
    <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5" role="group" aria-label="View mode">
      <Tooltip content="Table view" side="top">
        <button
          type="button"
          onClick={() => onChange('table')}
          aria-pressed={viewMode === 'table'}
          aria-label="Table view"
          className={cn(
            "p-1.5 rounded-lg text-[11px] font-bold flex items-center transition-all",
            viewMode === 'table' ? "bg-primary text-white shadow-xs" : "text-slate-500 hover:text-slate-800"
          )}
        >
          <Icons.List className="w-3.5 h-3.5" />
        </button>
      </Tooltip>
      <Tooltip content="Card view" side="top">
        <button
          type="button"
          onClick={() => onChange('cards')}
          aria-pressed={viewMode === 'cards'}
          aria-label="Card view"
          className={cn(
            "p-1.5 rounded-lg text-[11px] font-bold flex items-center transition-all",
            viewMode === 'cards' ? "bg-primary text-white shadow-xs" : "text-slate-500 hover:text-slate-800"
          )}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
        </button>
      </Tooltip>
    </div>
  );
}

function VerifySwitch({
  checked,
  onChange,
  label = 'Verified',
  title,
  color = 'success',
}: {
  checked: boolean;
  onChange: () => void;
  label?: string;
  title?: string;
  color?: 'success' | 'primary';
}) {
  const activeText = color === 'primary' ? 'text-primary' : 'text-success';
  const activeBg = color === 'primary' ? 'bg-primary' : 'bg-success';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title || (checked ? 'Revoke Verification' : 'Verify')}
      onClick={onChange}
      className={cn(
        "inline-flex items-center gap-2 px-1.5 py-0.5 rounded-lg transition-all hover:bg-slate-100/80",
        checked ? activeText : "text-slate-500"
      )}
    >
      <span
        className={cn(
          "relative inline-flex items-center w-9 h-5 rounded-full transition-colors duration-200 p-0.5 shrink-0",
          checked ? activeBg : "bg-slate-200"
        )}
      >
        <span
          className={cn(
            "w-4 h-4 rounded-full bg-white shadow-xs flex items-center justify-center transition-transform duration-200",
            checked ? cn("translate-x-4", activeText) : "translate-x-0 text-slate-400"
          )}
        >
          {checked ? (
            <Icons.Check className="w-2.5 h-2.5 stroke-[3]" />
          ) : (
            <X className="w-2.5 h-2.5 stroke-[2.5]" />
          )}
        </span>
      </span>
      {label && <span className="text-[11px] font-bold">{label}</span>}
    </button>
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
  openFlyout?: { id: string; top: number; left: number } | null;
  setOpenFlyout?: (val: { id: string; top: number; left: number } | null) => void;
  level?: number;
}

const StatCard = ({ label, value, icon: Icon, color, onClick, badge, progress, footerText, isLiveHub }: any) => {
  const colorMap: any = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    emergency: "bg-emergency/10 text-emergency",
  };
  const badgeMap: any = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    emergency: "bg-emergency/10 text-emergency",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer group relative overflow-hidden flex flex-col justify-between"
    >
      <div className="flex justify-between items-center gap-2">
        <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0", colorMap[color] || colorMap.primary)}>
          <Icon className="w-4 h-4" />
        </div>
        {isLiveHub ? (
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            Live
          </div>
        ) : badge ? (
          <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold", badgeMap[color] || badgeMap.primary)}>
            {badge}
          </span>
        ) : null}
      </div>

      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-500">{label}</span>
          <p className="text-2xl font-black text-slate-900 tracking-tight leading-none">
            {value}
          </p>
        </div>
        {typeof progress === 'number' && (
          <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mt-2.5">
            <div
              className="h-full bg-gradient-to-r from-primary to-[#2DD4BF] rounded-full transition-all duration-500"
              style={{ width: `${Math.max(progress, progress > 0 ? 5 : 0)}%` }}
            />
          </div>
        )}
        {footerText && (
          <p className="text-[11px] text-slate-400 font-medium mt-1.5 truncate">{footerText}</p>
        )}
      </div>
    </button>
  );
};

const hasActiveDescendant = (item: MenuItem, activeMenu: string): boolean => {
  if (item.id === activeMenu) return true;
  return item.subItems ? item.subItems.some((sub) => hasActiveDescendant(sub, activeMenu)) : false;
};

const SidebarMenuItem: FC<SidebarMenuItemProps & { isDarkTheme?: boolean; onSelectLeaf?: () => void }> = ({
  item, activeMenu, setActiveMenu, expandedMenus, toggleMenu, sidebarOpen, mobileSidebarOpen, setMobileSidebarOpen, openFlyout, setOpenFlyout, level = 0, isDarkTheme = false, onSelectLeaf
}) => {
  const isExpanded = expandedMenus.includes(item.id);
  const isActive = activeMenu === item.id;
  const isCollapsed = !sidebarOpen && !mobileSidebarOpen && level === 0;
  const isChildActive = !isActive && hasActiveDescendant(item, activeMenu);
  const flyoutOpen = Boolean(isCollapsed && openFlyout?.id === item.id);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  const getFlyoutPosition = () => {
    if (!buttonRef.current) return { top: 16, left: 96 };
    const rect = buttonRef.current.getBoundingClientRect();
    const estimatedHeight = Math.min(420, (item.subItems?.length || 1) * 44 + 120);
    const maxTop = Math.max(12, window.innerHeight - estimatedHeight - 12);
    return {
      top: Math.min(rect.top, maxTop),
      left: rect.right + 12,
    };
  };

  useEffect(() => {
    if (!flyoutOpen || !setOpenFlyout) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current && !buttonRef.current.contains(target) &&
        flyoutRef.current && !flyoutRef.current.contains(target)
      ) {
        setOpenFlyout(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenFlyout(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [flyoutOpen, setOpenFlyout]);

  const buttonEl = (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => {
        if (isCollapsed && item.subItems && setOpenFlyout) {
          if (flyoutOpen) {
            setOpenFlyout(null);
          } else {
            const pos = getFlyoutPosition();
            setOpenFlyout({ id: item.id, ...pos });
          }
          return;
        }
        if (item.subItems) {
          toggleMenu(item.id);
        } else {
          setActiveMenu(item.id);
          if (setMobileSidebarOpen) setMobileSidebarOpen(false);
          if (onSelectLeaf) onSelectLeaf();
        }
      }}
      aria-label={isCollapsed ? item.label : undefined}
      aria-expanded={item.subItems ? (isCollapsed ? flyoutOpen : isExpanded) : undefined}
      className={cn(
        "w-full flex items-center rounded-2xl transition-all duration-300 group relative",
        isCollapsed ? "justify-center px-0 py-3.5" : "gap-4 px-4 py-3.5",
        isActive
          ? "bg-white text-primary shadow-lg shadow-black/10"
          : (isCollapsed && (isChildActive || flyoutOpen))
            ? "bg-white/15 text-white"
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
      {!isCollapsed && (
        <span className={cn(
          "text-[13px] font-black uppercase tracking-widest flex-1 text-left whitespace-nowrap overflow-hidden transition-opacity",
          level > 0 && "text-[12px]"
        )}>
          {item.label}
        </span>
      )}
      {item.subItems && !isCollapsed && (
        <div className="shrink-0">
          {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </div>
      )}
    </button>
  );

  return (
    <div className="space-y-1">
      {isCollapsed && !item.subItems ? (
        <Tooltip content={item.label} side="right" className="w-full block">
          {buttonEl}
        </Tooltip>
      ) : (
        buttonEl
      )}

      {item.subItems && isExpanded && !isCollapsed && (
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
              onSelectLeaf={onSelectLeaf}
            />
          ))}
        </div>
      )}

      {isCollapsed && item.subItems && flyoutOpen && openFlyout && createPortal(
        <div
          ref={flyoutRef}
          style={{ top: openFlyout.top, left: openFlyout.left }}
          className="fixed z-[120] min-w-[240px] max-w-[280px] max-h-[calc(100vh-24px)] overflow-y-auto custom-scrollbar bg-primary border border-white/15 rounded-2xl shadow-2xl shadow-black/30 p-2 text-white"
        >
          <div className="px-3 py-1.5 mb-1 border-b border-white/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-white/60">{item.label}</p>
          </div>
          <div className="space-y-1">
            {item.subItems.map((sub) => (
              <SidebarMenuItem
                key={sub.id}
                item={sub}
                activeMenu={activeMenu}
                setActiveMenu={setActiveMenu}
                expandedMenus={expandedMenus}
                toggleMenu={toggleMenu}
                sidebarOpen={true}
                mobileSidebarOpen={mobileSidebarOpen}
                setMobileSidebarOpen={setMobileSidebarOpen}
                level={level + 1}
                isDarkTheme={isDarkTheme}
                onSelectLeaf={() => setOpenFlyout?.(null)}
              />
            ))}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

function ServiceEntityManager({
  title, endpoint, subtitle, placeholder, parentEndpoint, parentLabel, showConfirm, showAlert, onShowUndoToast
}: {
  title: string,
  endpoint: string,
  subtitle: string,
  placeholder: string,
  parentEndpoint: string,
  parentLabel: string,
  showConfirm: any,
  showAlert: any,
  onShowUndoToast?: (message: string, undo: () => void) => void
}) {
  const [items, setItems] = useState<{ id: number, name: string, is_active: number, sort_order: number, diagnostic_type_id: number, speciality_type_id: number, type_name: string, keywords?: string }[]>([]);
  const [parents, setParents] = useState<{ id: number, name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [selectedParentId, setSelectedParentId] = useState<string>('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editKeywords, setEditKeywords] = useState('');
  const [editParentId, setEditParentId] = useState<string>('');
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkParentId, setBulkParentId] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showTrash, setShowTrash] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const singularTitle = title.endsWith('ies')
    ? `${title.slice(0, -3)}y`
    : title.endsWith('s')
      ? title.slice(0, -1)
      : title;

  const fetchData = async () => {
    setLoading(true);
    try {
      const [itemsRes, parentsRes] = await Promise.all([
        fetch(`/api/${endpoint}${showTrash ? '?trashed=true' : '?includeInactive=true'}`),
        fetch(`/api/${parentEndpoint}`)
      ]);
      if (itemsRes.status === 401 || parentsRes.status === 401) {
        handleAdminUnauthorized();
        return;
      }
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
      const res = await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
      const json = await res.json().catch(() => null);
      fetchData();
      if (res.ok && json?.status === 'success') {
        showAlert('Success', 'Record restored successfully.', 'success');
      } else {
        showAlert('Error', json?.message || 'Failed to restore record.', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to restore record.', 'danger');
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
        body: JSON.stringify({ name: newName, type_id: parseInt(selectedParentId), keywords: newKeywords.trim() || null })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setNewName('');
        setNewKeywords('');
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
      const payload: Record<string, unknown> = { name: editName, keywords: editKeywords.trim() || null };
      const parsedParentId = parseInt(editParentId);
      if (!Number.isNaN(parsedParentId)) payload.type_id = parsedParentId;
      const res = await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === 'success') {
        setEditingId(null);
        fetchData();
      } else {
        showAlert('Error', 'Failed to update: ' + (data?.message || 'Unknown error'), 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Error connecting to server', 'danger');
    }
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

  const handleReorderDrop = async (fromIndex: number, toIndex: number) => {
    setDraggedIndex(null);
    setDragOverIndex(null);
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
      return;
    }

    const newItems = [...items];
    const [moved] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, moved);

    const orders = newItems.map((item, i) => ({ id: item.id, sort_order: (i + 1) * 10 }));
    setItems(newItems.map((item, i) => ({ ...item, sort_order: (i + 1) * 10 })));

    try {
      const res = await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== 'success') {
        fetchData();
        showAlert('Error', 'Failed to save the new order.', 'danger');
      }
    } catch (e) {
      console.error(e);
      fetchData();
      showAlert('Error', 'Failed to save the new order.', 'danger');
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
      const res = await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== 'success') {
        fetchData();
        showAlert('Error', 'Failed to save the new order.', 'danger');
      }
    } catch (e) {
      console.error(e);
      fetchData();
      showAlert('Error', 'Failed to save the new order.', 'danger');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map(i => i.id));
    }
  };

  const handleExport = () => {
    const rows = filteredItems.map(item => ({
      'Name': item.name,
      'Type': item.type_name || 'Uncategorized',
      'Keywords': item.keywords || '',
      'Status': item.is_active ? 'Active' : 'Inactive',
      'Sort Order': item.sort_order
    }));
    if (rows.length === 0) {
      showAlert('Warning', 'Nothing to export.', 'info');
      return;
    }
    exportRowsToExcel(`${endpoint}-export.xlsx`, rows);
  };

  const filteredItems = items.filter(item => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      (item.name || '').toLowerCase().includes(search) ||
      (item.type_name || '').toLowerCase().includes(search) ||
      (item.keywords || '').toLowerCase().includes(search)
    );
  });
  const paginatedItems = filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const handleBulkStatus = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/${endpoint}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: isActive ? 1 : 0 })
          })
        )
      );
      if (failedCount > 0) {
        await fetchData();
        showAlert('Error', `${failedCount} of ${selectedIds.length} ${title.toLowerCase()} failed to update.`, 'danger');
        return;
      }
      setItems(prev => prev.map(i => selectedIds.includes(i.id) ? { ...i, is_active: isActive ? 1 : 0 } : i));
      showAlert('Updated', `${selectedIds.length} ${title.toLowerCase()} ${isActive ? 'activated' : 'deactivated'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchData();
      showAlert('Error', 'Failed to update selected items.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const count = selectedIds.length;
      const failedCount = await countFailedRequests(
        selectedIds.map(id => fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' }))
      );
      setSelectedIds([]);
      await fetchData();
      if (failedCount > 0) {
        showAlert('Error', `${failedCount} of ${count} ${title.toLowerCase()} failed to restore.`, 'danger');
      } else {
        showAlert('Restored', `${count} ${title.toLowerCase()} restored from trash.`, 'success');
      }
    } catch (e) {
      console.error(e);
      await fetchData();
      showAlert('Error', 'Failed to restore selected items.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const targetIds = [...selectedIds];
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Permanent Deletion' : 'Move Selected to Trash',
      isPermanent
        ? `Permanently delete ${targetIds.length} selected ${title.toLowerCase()}? This cannot be undone.`
        : `Move ${targetIds.length} selected ${title.toLowerCase()} to trash?`,
      async () => {
        setBulkBusy(true);
        try {
          const failedCount = await countFailedRequests(
            targetIds.map(id => fetch(`/api/${endpoint}/${id}${isPermanent ? '?force=true' : ''}`, { method: 'DELETE' }))
          );
          setSelectedIds([]);
          await fetchData();
          if (failedCount > 0) {
            showAlert('Error', `${failedCount} of ${targetIds.length} ${title.toLowerCase()} failed to delete.`, 'danger');
          } else if (isPermanent) {
            showAlert('Deleted', `${targetIds.length} items permanently deleted.`, 'success');
          } else if (onShowUndoToast) {
            onShowUndoToast(`${targetIds.length} ${title.toLowerCase()} moved to trash.`, async () => {
              const failedRestores = await countFailedRequests(targetIds.map(id => fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' })));
              fetchData();
              if (failedRestores > 0) {
                showAlert('Error', `${failedRestores} of ${targetIds.length} ${title.toLowerCase()} failed to restore.`, 'danger');
              }
            });
          }
        } catch (e) {
          console.error(e);
          await fetchData();
          showAlert('Error', 'Failed to delete selected items.', 'danger');
        } finally {
          setBulkBusy(false);
        }
      }
    );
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
            if (isPermanent) {
              showAlert('Success', 'Record removed forever.', 'success');
            } else if (onShowUndoToast) {
              onShowUndoToast(`${title.slice(0, -1)} moved to trash.`, async () => {
                await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
                fetchData();
              });
            } else {
              showAlert('Success', 'Record moved to trash.', 'success');
            }
          } else {
            showAlert('Error', 'Operation failed: ' + (result.message || 'Server error'), 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Network error. Please try again.', 'danger');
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

          showAlert("Success", `Import complete. ${json.count} items added.`, "success");
          fetchData();
        } else {
          showAlert("Error", json.message || "Import failed.", "danger");
        }
      } catch (e) {
        console.error(e);
        showAlert("Error", "Network error during import.", "danger");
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">{title}</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 h-9 bg-white border border-slate-200 px-3.5 rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all active:scale-95"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          {(endpoint === 'specialities' || endpoint === 'diagnostic-services') && (
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="flex items-center gap-1.5 h-9 bg-white border border-slate-200 px-3.5 rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all active:scale-95"
            >
              <Upload className="w-3.5 h-3.5" /> Import CSV / Excel
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-1">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-4 border-b border-slate-100 pb-3">Add {singularTitle}</h3>
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500">{parentLabel}</label>
                <select
                  value={selectedParentId || ''}
                  onChange={e => setSelectedParentId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                >
                  <option value="">Select {parentLabel}...</option>
                  {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500">{singularTitle} Name</label>
                <input
                  type="text"
                  value={newName || ''}
                  onChange={e => setNewName(e.target.value)}
                  placeholder={placeholder}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500">Keywords <span className="font-normal text-slate-400">(comma separated)</span></label>
                <input
                  type="text"
                  value={newKeywords || ''}
                  onChange={e => setNewKeywords(e.target.value)}
                  placeholder="e.g. heart specialist, cardiac doctor"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                />
              </div>
              <button
                type="submit"
                className="w-full h-10 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-black transition-all active:scale-[0.98]"
              >
                Add {singularTitle}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50/50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">{showTrash ? 'Trash' : `Active ${title}`} ({filteredItems.length})</span>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={showTrash ? 'Search trash...' : `Search ${title.toLowerCase()}...`}
                    aria-label={`Search ${title}`}
                    value={searchTerm}
                    onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                    className="bg-white border border-slate-200 rounded-full py-1.5 pl-9 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all w-full sm:w-52"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => { setSearchTerm(''); setCurrentPage(1); }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
                <button
                  type="button"
                  onClick={() => { setShowTrash(!showTrash); setCurrentPage(1); setSelectedIds([]); }}
                  className={cn(
                    "px-3 py-1 rounded-lg text-[11px] font-bold transition-all border",
                    showTrash ? "bg-emergency/10 text-emergency border-emergency/20" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  {showTrash ? 'View Active' : 'View Trash'}
                </button>
              </div>
            </div>

            {selectedIds.length > 1 && (
              <div className="px-5 py-2.5 border-b border-primary/15 bg-primary/5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
                <span className="text-xs font-bold text-primary">{selectedIds.length} items selected</span>
                <div className="flex items-center gap-2">
                  {showTrash ? (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleBulkRestore}
                      className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore Selected
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => handleBulkStatus(true)}
                        className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Activate
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => handleBulkStatus(false)}
                        className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Power className="w-3.5 h-3.5" />
                        Deactivate
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={handleBulkDelete}
                    className="h-8 px-3 rounded-lg bg-emergency text-white text-[11px] font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {showTrash ? 'Delete Permanently' : 'Move to Trash'}
                  </button>
                  <Tooltip content="Clear selection">
                    <button type="button" aria-label="Clear selection" onClick={() => setSelectedIds([])} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </Tooltip>
                </div>
              </div>
            )}

            {loading ? (
              <div className="p-5 space-y-2.5">
                {Array(5).fill(0).map((_, i) => (
                  <div key={i} className="h-11 bg-slate-50 rounded-xl animate-pulse flex items-center px-4 gap-3">
                    <div className="w-7 h-7 bg-slate-200 rounded-lg" />
                    <div className="flex-1 h-3 bg-slate-200 rounded w-1/3" />
                  </div>
                ))}
              </div>
            ) : viewMode === 'cards' ? (
              <>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {paginatedItems.map((item, i) => {
                    const index = items.findIndex(x => x.id === item.id);
                    const canDrag = !showTrash && editingId !== item.id;
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        draggable={canDrag}
                        onDragStart={canDrag ? (e) => { setDraggedIndex(index); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                        onDragOver={canDrag ? (e) => { e.preventDefault(); if (dragOverIndex !== index) setDragOverIndex(index); } : undefined}
                        onDrop={canDrag ? (e) => { e.preventDefault(); if (draggedIndex !== null) handleReorderDrop(draggedIndex, index); } : undefined}
                        onDragEnd={() => { setDraggedIndex(null); setDragOverIndex(null); }}
                        className={cn(
                          "p-3.5 rounded-xl border bg-white transition-all flex flex-col justify-between gap-3",
                          canDrag && "cursor-grab active:cursor-grabbing",
                          draggedIndex === index ? "opacity-40 border-primary/40" : dragOverIndex === index ? "border-primary ring-2 ring-primary/20 bg-primary/5" : isSelected ? "border-primary bg-primary/[0.02] ring-1 ring-primary/20" : "border-slate-200/80 hover:border-primary/30"
                        )}
                      >
                        {editingId === item.id ? (
                          <div className="space-y-2">
                            <select value={editParentId || ''} onChange={e => setEditParentId(e.target.value)} className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                              {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                            <input type="text" value={editName || ''} onChange={e => setEditName(e.target.value)} className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800" autoFocus />
                            <input type="text" value={editKeywords || ''} onChange={e => setEditKeywords(e.target.value)} placeholder="Keywords (comma separated)" className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700" />
                          </div>
                        ) : (
                          <div className="flex items-start gap-2.5">
                            <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} className="mt-0.5" />
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-primary uppercase tracking-wider">{item.type_name || 'Uncategorized'}</span>
                              <p className={`font-bold text-sm mt-0.5 ${item.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}`}>{item.name}</p>
                              {item.keywords && <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2" title={item.keywords}>{item.keywords}</p>}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-bold" title="Drag card to reorder">
                              <Icons.GripVertical className="w-3 h-3 text-slate-400" />
                              {index + 1}
                            </span>
                            <VerifySwitch
                              checked={!!item.is_active}
                              onChange={() => handleToggleStatus(item.id, item.is_active)}
                              label={item.is_active ? 'Active' : 'Inactive'}
                              title={item.is_active ? 'Deactivate' : 'Activate'}
                              color="primary"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            {editingId === item.id ? (
                              <>
                                <button type="button" aria-label="Save changes" onClick={() => handleUpdate(item.id)} className="p-1.5 bg-success/10 text-success rounded-lg"><ShieldCheck className="w-3.5 h-3.5" /></button>
                                <button type="button" aria-label="Cancel edit" onClick={() => setEditingId(null)} className="p-1.5 bg-slate-100 text-slate-500 rounded-lg"><X className="w-3.5 h-3.5" /></button>
                              </>
                            ) : (
                              <>
                                {showTrash ? (
                                  <button type="button" title="Restore" aria-label={`Restore ${item.name}`} onClick={() => handleRestore(item.id)} className="p-1.5 bg-success/10 text-success rounded-lg"><ShieldCheck className="w-3.5 h-3.5" /></button>
                                ) : (
                                  <button type="button" title="Edit" aria-label={`Edit ${item.name}`} onClick={() => { setEditingId(item.id); setEditName(item.name); setEditKeywords(item.keywords || ''); setEditParentId(String(item.speciality_type_id || item.diagnostic_type_id || '')); }} className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-primary"><Pencil className="w-3.5 h-3.5" /></button>
                                )}
                                <button type="button" title="Delete" aria-label={`Delete ${item.name}`} onClick={() => handleDelete(item.id)} className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency"><Trash2 className="w-3.5 h-3.5" /></button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <div className="col-span-full p-10 text-center text-xs font-semibold text-slate-400">
                      {showTrash ? 'Trash is empty' : `No ${title.toLowerCase()} added yet`}
                    </div>
                  )}
                </div>
                <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
              </>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left border-b border-slate-100 bg-slate-50/50">
                        <th className="pl-4 pr-2 py-2.5 w-10">
                          <Checkbox
                            checked={filteredItems.length > 0 && selectedIds.length === filteredItems.length}
                            indeterminate={selectedIds.length > 0 && selectedIds.length < filteredItems.length}
                            onChange={toggleSelectAll}
                            aria-label={`Select all ${title}`}
                          />
                        </th>
                        <th className="px-3 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider w-16">Order</th>
                        <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">{singularTitle}</th>
                        <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider w-24 text-center">Status</th>
                        <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedItems.map((item, i) => {
                        const index = items.findIndex(x => x.id === item.id);
                        const canDrag = !showTrash && editingId !== item.id;
                        const isSelected = selectedIds.includes(item.id);
                        return (
                          <tr
                            key={item.id}
                            draggable={canDrag}
                            onDragStart={canDrag ? (e) => { setDraggedIndex(index); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                            onDragOver={canDrag ? (e) => { e.preventDefault(); if (dragOverIndex !== index) setDragOverIndex(index); } : undefined}
                            onDrop={canDrag ? (e) => { e.preventDefault(); if (draggedIndex !== null) handleReorderDrop(draggedIndex, index); } : undefined}
                            onDragEnd={() => { setDraggedIndex(null); setDragOverIndex(null); }}
                            className={cn(
                              "group transition-colors",
                              canDrag && "cursor-grab active:cursor-grabbing",
                              draggedIndex === index ? "opacity-40 bg-primary/5" : dragOverIndex === index ? "bg-primary/10 ring-1 ring-inset ring-primary/30" : isSelected ? "bg-primary/[0.03]" : "hover:bg-slate-50/70"
                            )}
                          >
                            <td className="pl-4 pr-2 py-2.5">
                              <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} />
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="inline-flex items-center gap-1.5 text-slate-500" title="Drag row to reorder">
                                <Icons.GripVertical className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" />
                                <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                                  {index + 1}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              {editingId === item.id ? (
                                <div className="space-y-1.5">
                                  <select
                                    value={editParentId || ''}
                                    onChange={e => setEditParentId(e.target.value)}
                                    className="bg-white border border-primary/25 rounded-lg px-2.5 py-1 font-semibold text-slate-700 text-xs focus:outline-none"
                                  >
                                    {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                  </select>
                                  <input
                                    type="text"
                                    value={editName || ''}
                                    onChange={e => setEditName(e.target.value)}
                                    className="bg-white border border-primary/25 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none block w-full"
                                    autoFocus
                                  />
                                  <input
                                    type="text"
                                    value={editKeywords || ''}
                                    onChange={e => setEditKeywords(e.target.value)}
                                    placeholder="Keywords (comma separated)"
                                    className="bg-white border border-primary/25 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none block w-full"
                                  />
                                </div>
                              ) : (
                                <div className="flex flex-col">
                                  <span className="text-[10px] font-bold text-primary uppercase tracking-wider">{item.type_name || 'Uncategorized'}</span>
                                  <span className={`font-bold text-sm ${item.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}`}>{item.name}</span>
                                  {item.keywords && <span className="text-[10px] text-slate-400 truncate max-w-[320px]" title={item.keywords}>{item.keywords}</span>}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <VerifySwitch
                                checked={!!item.is_active}
                                onChange={() => handleToggleStatus(item.id, item.is_active)}
                                label={item.is_active ? 'Active' : 'Inactive'}
                                title={item.is_active ? 'Deactivate' : 'Activate'}
                                color="primary"
                              />
                            </td>
                            <td className="px-5 py-2.5 text-right">
                              <div className="flex justify-end gap-1.5">
                                {editingId === item.id ? (
                                  <>
                                    <button type="button" aria-label="Save changes" onClick={() => handleUpdate(item.id)} className="p-1.5 bg-success/10 text-success rounded-lg hover:bg-success hover:text-white transition-all"><ShieldCheck className="w-3.5 h-3.5" /></button>
                                    <button type="button" aria-label="Cancel edit" onClick={() => setEditingId(null)} className="p-1.5 bg-slate-100 text-slate-500 rounded-lg hover:bg-slate-200 transition-all"><X className="w-3.5 h-3.5" /></button>
                                  </>
                                ) : (
                                  <>
                                    {showTrash ? (
                                      <button
                                        type="button"
                                        title="Restore"
                                        aria-label={`Restore ${item.name}`}
                                        onClick={() => handleRestore(item.id)}
                                        className="p-1.5 bg-success/10 text-success rounded-lg hover:bg-success hover:text-white transition-all"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        title="Edit"
                                        aria-label={`Edit ${item.name}`}
                                        onClick={() => {
                                          setEditingId(item.id);
                                          setEditName(item.name);
                                          setEditKeywords(item.keywords || '');
                                          setEditParentId(String(item.speciality_type_id || item.diagnostic_type_id || ''));
                                        }}
                                        className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-primary hover:bg-primary/10 transition-all"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title={showTrash ? "Delete permanently" : "Move to trash"}
                                      aria-label={`Delete ${item.name}`}
                                      onClick={() => handleDelete(item.id)}
                                      className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredItems.length === 0 && (
                        <tr>
                          <td colSpan={5} className="p-10 text-center">
                            <span className="text-xs font-semibold text-slate-400">
                              {showTrash ? 'Trash is empty' : `No ${title.toLowerCase()} added yet`}
                            </span>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
              </>
            )}
          </div>
        </div>
      </div>
      {showBulkModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowBulkModal(false)} />
          <div
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">Batch Import</h3>
                <p className="text-[11px] font-semibold text-slate-400">Upload CSV or Excel file</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowBulkModal(false)}
                className="p-2 bg-white rounded-xl border border-slate-200 text-slate-400 hover:text-slate-900 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between p-4 bg-primary/5 rounded-2xl border border-primary/10">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-white rounded-xl flex items-center justify-center shadow-xs">
                    <Download className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-xs font-bold text-slate-700">Sample Template</span>
                </div>
                <button
                  type="button"
                  onClick={downloadSampleCSV}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-primary hover:bg-primary hover:text-white transition-all"
                >
                  Download
                </button>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500">Target {parentLabel}</label>
                  <select
                    value={bulkParentId || ''}
                    onChange={e => setBulkParentId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                  >
                    <option value="">Select category...</option>
                    {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500">Source File (.csv, .xlsx)</label>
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
                      className="flex items-center justify-between w-full h-12 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl px-4 cursor-pointer hover:bg-slate-100 transition-all group"
                    >
                      <span className="text-xs font-semibold text-slate-500 truncate max-w-[220px] group-hover:text-slate-900">
                        {selectedFile ? selectedFile.name : 'Choose file...'}
                      </span>
                      <Upload className="w-4 h-4 text-primary" />
                    </label>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleBulkUpload}
                  disabled={bulkUploading}
                  className="w-full h-11 bg-primary text-white rounded-xl font-bold text-xs shadow-md shadow-primary/20 hover:opacity-95 active:scale-95 transition-all disabled:opacity-50"
                >
                  {bulkUploading ? 'Importing...' : `Import ${title}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EntityManager({ title, endpoint, subtitle, placeholder, showConfirm, showAlert, hasDescription = false, onShowUndoToast }: {
  title: string,
  endpoint: string,
  subtitle: string,
  placeholder: string,
  showConfirm: any,
  showAlert: any,
  hasDescription?: boolean,
  onShowUndoToast?: (message: string, undo: () => void) => void
}) {
  const [items, setItems] = useState<{ id: number, name: string, is_active: number, sort_order: number, description?: string, icon?: string, bg_image?: string, icon_image?: string, keywords?: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newIcon, setNewIcon] = useState('Stethoscope');
  const [newBgImage, setNewBgImage] = useState('');
  const [newIconImage, setNewIconImage] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editKeywords, setEditKeywords] = useState('');
  const [editIcon, setEditIcon] = useState('Stethoscope');
  const [editBgImage, setEditBgImage] = useState('');
  const [editIconImage, setEditIconImage] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showTrash, setShowTrash] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const singularTitle = title.endsWith('ies')
    ? `${title.slice(0, -3)}y`
    : title.endsWith('s')
      ? title.slice(0, -1)
      : title;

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
      const res = await fetch(`/api/${endpoint}${showTrash ? '?trashed=true' : '?includeInactive=true'}`);
      if (res.status === 401) {
        handleAdminUnauthorized();
        return;
      }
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
    setNewBgImage('');
    setNewIconImage('');
    setCurrentPage(1);
  }, [endpoint, showTrash]);

  const handleRestore = async (id: number) => {
    try {
      const res = await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
      const json = await res.json().catch(() => null);
      fetchItems();
      if (res.ok && json?.status === 'success') {
        showAlert('Success', 'Record restored successfully.', 'success');
      } else {
        showAlert('Error', json?.message || 'Failed to restore record.', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to restore record.', 'danger');
    }
  };

  const handleBgImageUpload = (e: ChangeEvent<HTMLInputElement>, target: 'new' | 'edit') => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (target === 'new') setNewBgImage(result);
      else setEditBgImage(result);
      input.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleIconImageUpload = (e: ChangeEvent<HTMLInputElement>, target: 'new' | 'edit') => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (target === 'new') setNewIconImage(result);
      else setEditIconImage(result);
      input.value = '';
    };
    reader.readAsDataURL(file);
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
          keywords: newKeywords.trim() || null,
          icon: isCaregiverType ? newIcon : undefined,
          bg_image: isCaregiverType ? newBgImage : undefined,
          icon_image: isCaregiverType ? newIconImage : undefined
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setNewName('');
        setNewDescription('');
        setNewKeywords('');
        setNewIcon('Stethoscope');
        setNewBgImage('');
        setNewIconImage('');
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
      const res = await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName,
          description: editDescription,
          keywords: editKeywords.trim() || null,
          icon: isCaregiverType ? editIcon : undefined,
          bg_image: isCaregiverType ? editBgImage : undefined,
          icon_image: isCaregiverType ? editIconImage : undefined
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setEditingId(null);
        fetchItems();
      } else {
        showAlert('Error', 'Failed to update: ' + (data.message || 'Unknown error'), 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Error connecting to server', 'danger');
    }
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

  const handleReorderDrop = async (fromIndex: number, toIndex: number) => {
    setDraggedIndex(null);
    setDragOverIndex(null);
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
      return;
    }

    const newItems = [...items];
    const [moved] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, moved);

    const orders = newItems.map((item, i) => ({
      id: item.id,
      sort_order: (i + 1) * 10
    }));

    setItems(newItems.map((item, i) => ({ ...item, sort_order: (i + 1) * 10 })));

    try {
      const res = await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== 'success') {
        fetchItems();
        showAlert('Error', 'Failed to save the new order.', 'danger');
      }
    } catch (e) {
      console.error(e);
      fetchItems();
      showAlert('Error', 'Failed to save the new order.', 'danger');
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
      const res = await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== 'success') {
        fetchItems(); // Rollback UI if failed
        showAlert('Error', 'Failed to save the new order.', 'danger');
      }
    } catch (e) {
      console.error(e);
      fetchItems(); // Rollback UI if failed
      showAlert('Error', 'Failed to save the new order.', 'danger');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map(i => i.id));
    }
  };

  const handleExport = () => {
    const rows = filteredItems.map(item => ({
      'Name': item.name,
      ...(hasDescription ? { 'Description': item.description || '' } : {}),
      'Keywords': item.keywords || '',
      'Status': item.is_active ? 'Active' : 'Inactive',
      'Sort Order': item.sort_order
    }));
    if (rows.length === 0) {
      showAlert('Warning', 'Nothing to export.', 'info');
      return;
    }
    exportRowsToExcel(`${endpoint}-export.xlsx`, rows);
  };

  const handleBulkUpload = async () => {
    if (!selectedFile) {
      showAlert('Warning', 'Please select a file first.', 'info');
      return;
    }
    setBulkUploading(true);

    const processData = async (rows: any[]) => {
      if (rows.length === 0) {
        showAlert('Error', 'The selected file is empty.', 'danger');
        setBulkUploading(false);
        return;
      }
      const entries = rows
        .map(row => ({
          name: row.name || row.Name || row[Object.keys(row)[0]] || '',
          description: row.description || row.Description || ''
        }))
        .filter(e => typeof e.name === 'string' && e.name.trim() !== '');

      if (entries.length === 0) {
        showAlert('Error', "No valid names found in the file. Ensure you have a 'name' column.", 'danger');
        setBulkUploading(false);
        return;
      }

      try {
        const res = await fetch(`/api/${endpoint}/bulk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: entries })
        });
        const json = await res.json();
        if (json.status === 'success') {
          setSelectedFile(null);
          setShowBulkModal(false);
          const fileInput = document.getElementById('entity-bulk-file-input') as HTMLInputElement;
          if (fileInput) fileInput.value = '';
          showAlert('Success', `Import complete. ${json.count} items added.`, 'success');
          fetchItems();
        } else {
          showAlert('Error', json.message || 'Import failed.', 'danger');
        }
      } catch (e) {
        console.error(e);
        showAlert('Error', 'Network error during import.', 'danger');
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
          showAlert('Error', 'Failed to parse CSV file.', 'danger');
          setBulkUploading(false);
        }
      });
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const worksheet = workbook.Sheets[workbook.SheetNames[0]];
          processData(XLSX.utils.sheet_to_json(worksheet));
        } catch (err) {
          console.error(err);
          showAlert('Error', 'Failed to parse Excel file.', 'danger');
          setBulkUploading(false);
        }
      };
      reader.onerror = () => {
        showAlert('Error', 'Error reading file.', 'danger');
        setBulkUploading(false);
      };
      reader.readAsArrayBuffer(selectedFile);
    }
  };

  const downloadSampleCSV = () => {
    const header = hasDescription ? 'name,description\n' : 'name\n';
    const data = hasDescription
      ? 'Sample Entry,Description of the entry\nAnother Entry,Another description\n'
      : 'Sample Entry\nAnother Entry\n';
    const blob = new Blob([header + data], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${endpoint}_sample.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredItems = items.filter(item => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      (item.name || '').toLowerCase().includes(search) ||
      (item.keywords || '').toLowerCase().includes(search) ||
      (hasDescription && (item.description || '').toLowerCase().includes(search))
    );
  });
  const paginatedItems = filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const handleBulkStatus = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/${endpoint}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: isActive ? 1 : 0 })
          })
        )
      );
      if (failedCount > 0) {
        await fetchItems();
        showAlert('Error', `${failedCount} of ${selectedIds.length} ${title.toLowerCase()} failed to update.`, 'danger');
        return;
      }
      setItems(prev => prev.map(i => selectedIds.includes(i.id) ? { ...i, is_active: isActive ? 1 : 0 } : i));
      showAlert('Updated', `${selectedIds.length} ${title.toLowerCase()} ${isActive ? 'activated' : 'deactivated'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchItems();
      showAlert('Error', 'Failed to update selected items.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const count = selectedIds.length;
      const failedCount = await countFailedRequests(
        selectedIds.map(id => fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' }))
      );
      setSelectedIds([]);
      await fetchItems();
      if (failedCount > 0) {
        showAlert('Error', `${failedCount} of ${count} ${title.toLowerCase()} failed to restore.`, 'danger');
      } else {
        showAlert('Restored', `${count} ${title.toLowerCase()} restored from trash.`, 'success');
      }
    } catch (e) {
      console.error(e);
      await fetchItems();
      showAlert('Error', 'Failed to restore selected items.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const targetIds = [...selectedIds];
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Permanent Deletion' : 'Move Selected to Trash',
      isPermanent
        ? `Permanently delete ${targetIds.length} selected ${title.toLowerCase()}? This cannot be undone.`
        : `Move ${targetIds.length} selected ${title.toLowerCase()} to trash?`,
      async () => {
        setBulkBusy(true);
        try {
          const failedCount = await countFailedRequests(
            targetIds.map(id => fetch(`/api/${endpoint}/${id}${isPermanent ? '?force=true' : ''}`, { method: 'DELETE' }))
          );
          setSelectedIds([]);
          await fetchItems();
          if (failedCount > 0) {
            showAlert('Error', `${failedCount} of ${targetIds.length} ${title.toLowerCase()} failed to delete.`, 'danger');
          } else if (isPermanent) {
            showAlert('Deleted', `${targetIds.length} items permanently deleted.`, 'success');
          } else if (onShowUndoToast) {
            onShowUndoToast(`${targetIds.length} ${title.toLowerCase()} moved to trash.`, async () => {
              const failedRestores = await countFailedRequests(targetIds.map(id => fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' })));
              fetchItems();
              if (failedRestores > 0) {
                showAlert('Error', `${failedRestores} of ${targetIds.length} ${title.toLowerCase()} failed to restore.`, 'danger');
              }
            });
          }
        } catch (e) {
          console.error(e);
          await fetchItems();
          showAlert('Error', 'Failed to delete selected items.', 'danger');
        } finally {
          setBulkBusy(false);
        }
      }
    );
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
            if (!isPermanent && onShowUndoToast) {
              onShowUndoToast(`${title.slice(0, -1)} moved to trash.`, async () => {
                await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
                fetchItems();
              });
            }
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">{title}</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 h-9 bg-white border border-slate-200 px-3.5 rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all active:scale-95"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="flex items-center gap-1.5 h-9 bg-white border border-slate-200 px-3.5 rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all active:scale-95"
          >
            <Upload className="w-3.5 h-3.5" /> Import CSV / Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-1">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-4 border-b border-slate-100 pb-3">Add {singularTitle}</h3>
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500">{singularTitle} Name</label>
                <input
                  type="text"
                  value={newName || ''}
                  onChange={e => setNewName(e.target.value)}
                  placeholder={placeholder}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500">Keywords <span className="font-normal text-slate-400">(comma separated)</span></label>
                <input
                  type="text"
                  value={newKeywords || ''}
                  onChange={e => setNewKeywords(e.target.value)}
                  placeholder="e.g. alternative names, short forms"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                />
              </div>

              {hasDescription && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500">Description</label>
                  <textarea
                    value={newDescription || ''}
                    onChange={e => setNewDescription(e.target.value)}
                    placeholder="Brief description..."
                    rows={2}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all resize-none"
                  />
                </div>
              )}

              {isCaregiverType && (
                <>
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-500">Assign Icon</label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {AVAILABLE_ICONS.map(I => (
                        <button
                          key={I.name}
                          type="button"
                          aria-label={`Select ${I.name} icon`}
                          onClick={() => setNewIcon(I.name)}
                          className={cn(
                            "w-9 h-9 rounded-lg flex items-center justify-center transition-all",
                            newIcon === I.name ? "bg-primary text-white shadow-xs" : "bg-slate-50 text-slate-400 hover:bg-slate-100"
                          )}
                        >
                          <I.icon className="w-4 h-4" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-500">Custom Icon <span className="font-semibold text-slate-400">(Optional)</span></label>
                      {newIconImage && (
                        <button type="button" onClick={() => setNewIconImage('')} className="text-[10px] font-bold text-emergency hover:underline">
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {newIconImage && (
                        <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                          <img src={newIconImage} alt="Custom icon preview" className="w-full h-full object-contain" />
                        </div>
                      )}
                      <label className="flex-1 h-9 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 transition-colors">
                        <Upload className="w-3.5 h-3.5 text-slate-500" />
                        <span className="text-[11px] font-bold text-slate-600">{newIconImage ? 'Change Icon' : 'Upload Icon'}</span>
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleIconImageUpload(e, 'new')} />
                      </label>
                    </div>
                    {newIconImage && (
                      <p className="text-[10px] font-semibold text-slate-400">Uploaded icon will be used instead of the preset icon.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-500">App Card Background Image</label>
                      {newBgImage && (
                        <button type="button" onClick={() => setNewBgImage('')} className="text-[10px] font-bold text-emergency hover:underline">
                          Remove
                        </button>
                      )}
                    </div>
                    {newBgImage && (
                      <div className="h-20 w-full rounded-xl overflow-hidden border border-slate-200 relative">
                        <img src={newBgImage} alt="Category background preview" className="w-full h-full object-cover" />
                      </div>
                    )}
                    <label className="w-full h-9 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 transition-colors">
                      <Upload className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-[11px] font-bold text-slate-600">{newBgImage ? 'Change Image' : 'Upload Image'}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBgImageUpload(e, 'new')} />
                    </label>
                  </div>
                </>
              )}

              <button
                type="submit"
                className="w-full h-10 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-black transition-all active:scale-[0.98]"
              >
                Add {singularTitle}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50/50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">{showTrash ? 'Trash' : `Active ${title}`} ({filteredItems.length})</span>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={showTrash ? 'Search trash...' : `Search ${title.toLowerCase()}...`}
                    aria-label={`Search ${title}`}
                    value={searchTerm}
                    onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                    className="bg-white border border-slate-200 rounded-full py-1.5 pl-9 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all w-full sm:w-52"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => { setSearchTerm(''); setCurrentPage(1); }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
                <button
                  type="button"
                  onClick={() => { setShowTrash(!showTrash); setCurrentPage(1); setSelectedIds([]); }}
                  className={cn(
                    "px-3 py-1 rounded-lg text-[11px] font-bold transition-all border",
                    showTrash ? "bg-emergency/10 text-emergency border-emergency/20" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  {showTrash ? 'View Active' : 'View Trash'}
                </button>
              </div>
            </div>

            {selectedIds.length > 1 && (
              <div className="px-5 py-2.5 border-b border-primary/15 bg-primary/5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
                <span className="text-xs font-bold text-primary">{selectedIds.length} items selected</span>
                <div className="flex items-center gap-2">
                  {showTrash ? (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleBulkRestore}
                      className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore Selected
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => handleBulkStatus(true)}
                        className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Activate
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => handleBulkStatus(false)}
                        className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Power className="w-3.5 h-3.5" />
                        Deactivate
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={handleBulkDelete}
                    className="h-8 px-3 rounded-lg bg-emergency text-white text-[11px] font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {showTrash ? 'Delete Permanently' : 'Move to Trash'}
                  </button>
                  <Tooltip content="Clear selection">
                    <button type="button" aria-label="Clear selection" onClick={() => setSelectedIds([])} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </Tooltip>
                </div>
              </div>
            )}

            {loading ? (
              <div className="p-5 space-y-2.5">
                {Array(5).fill(0).map((_, i) => (
                  <div key={i} className="h-11 bg-slate-50 rounded-xl animate-pulse flex items-center px-4 gap-3">
                    <div className="w-7 h-7 bg-slate-200 rounded-lg" />
                    <div className="flex-1 h-3 bg-slate-200 rounded w-1/3" />
                  </div>
                ))}
              </div>
            ) : viewMode === 'cards' ? (
              <>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {paginatedItems.map((item, i) => {
                    const index = items.findIndex(x => x.id === item.id);
                    const canDrag = !showTrash && editingId !== item.id;
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        draggable={canDrag}
                        onDragStart={canDrag ? (e) => { setDraggedIndex(index); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                        onDragOver={canDrag ? (e) => { e.preventDefault(); if (dragOverIndex !== index) setDragOverIndex(index); } : undefined}
                        onDrop={canDrag ? (e) => { e.preventDefault(); if (draggedIndex !== null) handleReorderDrop(draggedIndex, index); } : undefined}
                        onDragEnd={() => { setDraggedIndex(null); setDragOverIndex(null); }}
                        className={cn(
                          "p-3.5 rounded-xl border bg-white transition-all flex flex-col justify-between gap-3",
                          canDrag && "cursor-grab active:cursor-grabbing",
                          draggedIndex === index ? "opacity-40 border-primary/40" : dragOverIndex === index ? "border-primary ring-2 ring-primary/20 bg-primary/5" : isSelected ? "border-primary bg-primary/[0.02] ring-1 ring-primary/20" : "border-slate-200/80 hover:border-primary/30"
                        )}
                      >
                        {editingId === item.id ? (
                          <div className="space-y-2">
                            <input type="text" value={editName || ''} onChange={e => setEditName(e.target.value)} className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800" autoFocus />
                            <input type="text" value={editKeywords || ''} onChange={e => setEditKeywords(e.target.value)} placeholder="Keywords (comma separated)" className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700" />
                            {hasDescription && (
                              <textarea value={editDescription || ''} onChange={e => setEditDescription(e.target.value)} rows={2} placeholder="Description..." className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 resize-none" />
                            )}
                            {isCaregiverType && (
                              <>
                                <div className="flex items-center gap-2 pt-1">
                                  {editIconImage && (
                                    <img src={editIconImage} alt="Icon" className="w-10 h-10 rounded-lg object-contain border border-slate-200 bg-slate-50 shrink-0" />
                                  )}
                                  <label className="flex-1 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-100 text-[10px] font-bold text-slate-600">
                                    <Upload className="w-3 h-3" /> {editIconImage ? 'Replace Icon' : 'Upload Icon (Optional)'}
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleIconImageUpload(e, 'edit')} />
                                  </label>
                                  {editIconImage && (
                                    <button type="button" onClick={() => setEditIconImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-[10px] font-bold">
                                      Clear
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  {editBgImage && (
                                    <img src={editBgImage} alt="Preview" className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                                  )}
                                  <label className="flex-1 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-100 text-[10px] font-bold text-slate-600">
                                    <Upload className="w-3 h-3" /> {editBgImage ? 'Replace BG' : 'Upload BG'}
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBgImageUpload(e, 'edit')} />
                                  </label>
                                  {editBgImage && (
                                    <button type="button" onClick={() => setEditBgImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-[10px] font-bold">
                                      Clear
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {isCaregiverType && item.bg_image && (
                              <div className="h-20 w-full rounded-lg overflow-hidden border border-slate-200/80 bg-slate-100">
                                <img src={item.bg_image} alt={item.name} className="w-full h-full object-cover" />
                              </div>
                            )}
                            <div className="flex items-start gap-2.5">
                              <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} className="mt-0.5" />
                              {isCaregiverType && (item.icon_image || item.icon) && (
                                <div className="w-8 h-8 rounded-lg bg-primary/5 flex items-center justify-center shrink-0 overflow-hidden">
                                  {item.icon_image ? (
                                    <img src={item.icon_image} alt={item.name} className="w-full h-full object-contain" />
                                  ) : (() => {
                                    const IconComp = AVAILABLE_ICONS.find(ic => ic.name === item.icon)?.icon || AlertTriangle;
                                    return <IconComp className="w-4 h-4 text-primary" />;
                                  })()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className={`font-bold text-sm truncate ${item.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}`}>{item.name}</p>
                                {hasDescription && item.description && (
                                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{item.description}</p>
                                )}
                                {item.keywords && <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2" title={item.keywords}>{item.keywords}</p>}
                              </div>
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-bold" title="Drag card to reorder">
                              <Icons.GripVertical className="w-3 h-3 text-slate-400" />
                              {index + 1}
                            </span>
                            <VerifySwitch
                              checked={!!item.is_active}
                              onChange={() => handleToggleStatus(item.id, item.is_active)}
                              label={item.is_active ? 'Active' : 'Inactive'}
                              title={item.is_active ? 'Deactivate' : 'Activate'}
                              color="primary"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            {editingId === item.id ? (
                              <>
                                <button type="button" aria-label="Save changes" onClick={() => handleUpdate(item.id)} className="p-1.5 bg-success/10 text-success rounded-lg"><ShieldCheck className="w-3.5 h-3.5" /></button>
                                <button type="button" aria-label="Cancel edit" onClick={() => setEditingId(null)} className="p-1.5 bg-slate-100 text-slate-500 rounded-lg"><X className="w-3.5 h-3.5" /></button>
                              </>
                            ) : (
                              <>
                                {showTrash ? (
                                  <button type="button" title="Restore" aria-label={`Restore ${item.name}`} onClick={() => handleRestore(item.id)} className="p-1.5 bg-success/10 text-success rounded-lg"><ShieldCheck className="w-3.5 h-3.5" /></button>
                                ) : (
                                  <button type="button" title="Edit" aria-label={`Edit ${item.name}`} onClick={() => { setEditingId(item.id); setEditName(item.name); setEditDescription(item.description || ''); setEditKeywords(item.keywords || ''); if (isCaregiverType) { setEditIcon(item.icon || 'Stethoscope'); setEditBgImage(item.bg_image || ''); setEditIconImage(item.icon_image || ''); } }} className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-primary"><Pencil className="w-3.5 h-3.5" /></button>
                                )}
                                <button type="button" title="Delete" aria-label={`Delete ${item.name}`} onClick={() => handleDelete(item.id)} className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency"><Trash2 className="w-3.5 h-3.5" /></button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <div className="col-span-full p-10 text-center text-xs font-semibold text-slate-400">
                      {showTrash ? 'Trash is empty' : `No ${title.toLowerCase()} added yet`}
                    </div>
                  )}
                </div>
                <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
              </>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left border-b border-slate-100 bg-slate-50/50">
                        <th className="pl-4 pr-2 py-2.5 w-10">
                          <Checkbox
                            checked={filteredItems.length > 0 && selectedIds.length === filteredItems.length}
                            indeterminate={selectedIds.length > 0 && selectedIds.length < filteredItems.length}
                            onChange={toggleSelectAll}
                            aria-label={`Select all ${title}`}
                          />
                        </th>
                        <th className="px-3 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider w-16">Order</th>
                        <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">{singularTitle}</th>
                        <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider w-24 text-center">Status</th>
                        <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedItems.map((item, i) => {
                        const index = items.findIndex(x => x.id === item.id);
                        const canDrag = !showTrash && editingId !== item.id;
                        const isSelected = selectedIds.includes(item.id);
                        return (
                          <tr
                            key={item.id}
                            draggable={canDrag}
                            onDragStart={canDrag ? (e) => { setDraggedIndex(index); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                            onDragOver={canDrag ? (e) => { e.preventDefault(); if (dragOverIndex !== index) setDragOverIndex(index); } : undefined}
                            onDrop={canDrag ? (e) => { e.preventDefault(); if (draggedIndex !== null) handleReorderDrop(draggedIndex, index); } : undefined}
                            onDragEnd={() => { setDraggedIndex(null); setDragOverIndex(null); }}
                            className={cn(
                              "group transition-colors",
                              canDrag && "cursor-grab active:cursor-grabbing",
                              draggedIndex === index ? "opacity-40 bg-primary/5" : dragOverIndex === index ? "bg-primary/10 ring-1 ring-inset ring-primary/30" : isSelected ? "bg-primary/[0.03]" : "hover:bg-slate-50/70"
                            )}
                          >
                            <td className="pl-4 pr-2 py-2.5">
                              <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} />
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="inline-flex items-center gap-1.5 text-slate-500" title="Drag row to reorder">
                                <Icons.GripVertical className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" />
                                <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                                  {index + 1}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              {editingId === item.id ? (
                                <div className="space-y-2">
                                  <input
                                    type="text"
                                    value={editName || ''}
                                    onChange={e => setEditName(e.target.value)}
                                    className="w-full bg-white border border-primary/25 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none"
                                    autoFocus
                                  />
                                  <input
                                    type="text"
                                    value={editKeywords || ''}
                                    onChange={e => setEditKeywords(e.target.value)}
                                    placeholder="Keywords (comma separated)"
                                    className="w-full bg-white border border-primary/25 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none"
                                  />
                                  {hasDescription && (
                                    <textarea
                                      value={editDescription || ''}
                                      onChange={e => setEditDescription(e.target.value)}
                                      placeholder="Description..."
                                      className="w-full bg-white border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 focus:outline-none resize-none"
                                      rows={2}
                                    />
                                  )}
                                  {isCaregiverType && (
                                    <div className="space-y-2">
                                      <div className="grid grid-cols-7 gap-1 bg-slate-50 p-1.5 rounded-lg">
                                        {AVAILABLE_ICONS.map(I => (
                                          <button
                                            key={I.name}
                                            type="button"
                                            onClick={() => setEditIcon(I.name)}
                                            className={cn(
                                              "w-7 h-7 rounded-md flex items-center justify-center transition-all",
                                              editIcon === I.name ? "bg-primary text-white" : "bg-white text-slate-400"
                                            )}
                                          >
                                            <I.icon className="w-3.5 h-3.5" />
                                          </button>
                                        ))}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        {editIconImage && (
                                          <img src={editIconImage} alt="Icon" className="w-9 h-9 rounded-lg object-contain border border-slate-200 bg-slate-50 shrink-0" />
                                        )}
                                        <label className="px-2.5 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer hover:bg-slate-100 text-[11px] font-bold text-slate-600">
                                          <Upload className="w-3 h-3" /> {editIconImage ? 'Change Custom Icon' : 'Upload Custom Icon'}
                                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleIconImageUpload(e, 'edit')} />
                                        </label>
                                        {editIconImage && (
                                          <button type="button" onClick={() => setEditIconImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-[10px] font-bold">
                                            Remove
                                          </button>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        {editBgImage && (
                                          <img src={editBgImage} alt="BG" className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0" />
                                        )}
                                        <label className="px-2.5 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer hover:bg-slate-100 text-[11px] font-bold text-slate-600">
                                          <Upload className="w-3 h-3" /> {editBgImage ? 'Change App BG Image' : 'Upload App BG Image'}
                                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBgImageUpload(e, 'edit')} />
                                        </label>
                                        {editBgImage && (
                                          <button type="button" onClick={() => setEditBgImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-[10px] font-bold">
                                            Remove
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="flex flex-col">
                                  <div className="flex items-center gap-2.5">
                                    {isCaregiverType && (item.icon_image || item.icon) && (
                                      <div className="w-7 h-7 rounded-lg bg-primary/5 flex items-center justify-center shrink-0 overflow-hidden">
                                        {item.icon_image ? (
                                          <img src={item.icon_image} alt={item.name} className="w-full h-full object-contain" />
                                        ) : (() => {
                                          const IconComp = AVAILABLE_ICONS.find(i => i.name === item.icon)?.icon || AlertTriangle;
                                          return <IconComp className="w-3.5 h-3.5 text-primary" />;
                                        })()}
                                      </div>
                                    )}
                                    {isCaregiverType && item.bg_image && (
                                      <img src={item.bg_image} alt={item.name} className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                                    )}
                                    <span className={`font-bold text-sm ${item.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}`}>{item.name}</span>
                                  </div>
                                  {hasDescription && item.description && (
                                    <span className="text-[11px] text-slate-500 mt-0.5">{item.description}</span>
                                  )}
                                  {item.keywords && <span className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[320px]" title={item.keywords}>{item.keywords}</span>}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <VerifySwitch
                                checked={!!item.is_active}
                                onChange={() => handleToggleStatus(item.id, item.is_active)}
                                label={item.is_active ? 'Active' : 'Inactive'}
                                title={item.is_active ? 'Deactivate' : 'Activate'}
                                color="primary"
                              />
                            </td>
                            <td className="px-5 py-2.5 text-right">
                              <div className="flex justify-end gap-1.5">
                                {editingId === item.id ? (
                                  <>
                                    <button type="button" aria-label="Save changes" onClick={() => handleUpdate(item.id)} className="p-1.5 bg-success/10 text-success rounded-lg hover:bg-success hover:text-white transition-all"><ShieldCheck className="w-3.5 h-3.5" /></button>
                                    <button type="button" aria-label="Cancel edit" onClick={() => setEditingId(null)} className="p-1.5 bg-slate-100 text-slate-500 rounded-lg hover:bg-slate-200 transition-all"><X className="w-3.5 h-3.5" /></button>
                                  </>
                                ) : (
                                  <>
                                    {showTrash ? (
                                      <button
                                        type="button"
                                        title="Restore"
                                        aria-label={`Restore ${item.name}`}
                                        onClick={() => handleRestore(item.id)}
                                        className="p-1.5 bg-success/10 text-success rounded-lg hover:bg-success hover:text-white transition-all"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        title="Edit"
                                        aria-label={`Edit ${item.name}`}
                                        onClick={() => {
                                          setEditingId(item.id);
                                          setEditName(item.name);
                                          setEditDescription(item.description || '');
                                          setEditKeywords(item.keywords || '');
                                          if (isCaregiverType) {
                                            setEditIcon(item.icon || 'Stethoscope');
                                            setEditBgImage(item.bg_image || '');
                                            setEditIconImage(item.icon_image || '');
                                          }
                                        }}
                                        className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-primary hover:bg-primary/10 transition-all"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title={showTrash ? "Delete permanently" : "Move to trash"}
                                      aria-label={`Delete ${item.name}`}
                                      onClick={() => handleDelete(item.id)}
                                      className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredItems.length === 0 && (
                        <tr>
                          <td colSpan={5} className="p-10 text-center">
                            <span className="text-xs font-semibold text-slate-400">
                              {showTrash ? 'Trash is empty' : `No ${title.toLowerCase()} added yet`}
                            </span>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
              </>
            )}
          </div>
        </div>
      </div>

      {showBulkModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowBulkModal(false)} />
          <div
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">Batch Import</h3>
                <p className="text-[11px] font-semibold text-slate-400">Upload CSV or Excel file</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowBulkModal(false)}
                className="p-2 bg-white rounded-xl border border-slate-200 text-slate-400 hover:text-slate-900 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between p-4 bg-primary/5 rounded-2xl border border-primary/10">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-white rounded-xl flex items-center justify-center shadow-xs">
                    <Download className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-xs font-bold text-slate-700">Sample Template</span>
                </div>
                <button
                  type="button"
                  onClick={downloadSampleCSV}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-primary hover:bg-primary hover:text-white transition-all"
                >
                  Download
                </button>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500">Source File (.csv, .xlsx)</label>
                  <div className="relative">
                    <input
                      id="entity-bulk-file-input"
                      type="file"
                      accept=".csv, .xlsx, .xls"
                      onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <label
                      htmlFor="entity-bulk-file-input"
                      className="flex items-center justify-between w-full h-12 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl px-4 cursor-pointer hover:bg-slate-100 transition-all group"
                    >
                      <span className="text-xs font-semibold text-slate-500 truncate max-w-[220px] group-hover:text-slate-900">
                        {selectedFile ? selectedFile.name : 'Choose file...'}
                      </span>
                      <Upload className="w-4 h-4 text-primary" />
                    </label>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleBulkUpload}
                  disabled={bulkUploading}
                  className="w-full h-11 bg-primary text-white rounded-xl font-bold text-xs shadow-md shadow-primary/20 hover:opacity-95 active:scale-95 transition-all disabled:opacity-50"
                >
                  {bulkUploading ? 'Importing...' : `Import ${title}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const DEFAULT_THEME_COLORS = {
  brand_color: '#0B4D8F',
  accent_color: '#2DD4BF',
  success_color: '#7AAF34',
  error_color: '#F43F5E',
  warning_color: '#F59E0B',
  info_color: '#3B82F6',
  heading_text_color: '#0F172A',
  body_text_color: '#64748B',
  heading_font: 'Ubuntu',
  body_font: 'Inter'
};

function OrgSettingsManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const { refresh: refreshOrgSettings } = useOrg();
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
    ...DEFAULT_THEME_COLORS,
    preloader_icon: ''
  });
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'identity' | 'branding' | 'developer'>('identity');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [revealedKeys, setRevealedKeys] = useState<Record<number, boolean>>({});
  const [removedKeyBackup, setRemovedKeyBackup] = useState<{ index: number; item: any } | null>(null);
  const [assetDimensions, setAssetDimensions] = useState<Record<string, { width: number; height: number } | null>>({});

  useEffect(() => {
    fetch('/api/org-settings')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && json.data.id) {
          const hydrated = { ...json.data };
          (Object.keys(DEFAULT_THEME_COLORS) as (keyof typeof DEFAULT_THEME_COLORS)[]).forEach((key) => {
            if (!hydrated[key]) hydrated[key] = DEFAULT_THEME_COLORS[key];
          });
          setData(hydrated);
          setSavedSnapshot(JSON.stringify(hydrated));
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  const isDirty = savedSnapshot !== '' && JSON.stringify(data) !== savedSnapshot;

  const getFieldError = (field: string): string | null => {
    if (!touched[field]) return null;
    if (field === 'org_name' && !String(data.org_name || '').trim()) return 'Organization name is required.';
    if (field === 'address' && !String(data.address || '').trim()) return 'Physical address is required.';
    if (field === 'support_number' && data.support_number && !/^\d{10}$/.test(String(data.support_number))) {
      return 'Enter a valid 10-digit phone number.';
    }
    if (field === 'email' && data.email && !/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(String(data.email))) {
      return 'Enter a valid email address.';
    }
    if (field === 'website' && data.website && !/^https?:\/\/.+\..+/.test(String(data.website))) {
      return 'Enter a valid URL starting with http:// or https://.';
    }
    return null;
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, field: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAssetDimensions(prev => ({ ...prev, [field]: null }));
    const isJson = file.name.toLowerCase().endsWith('.json') || file.type === 'application/json';
    const isSvg = file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml';
    const reader = new FileReader();
    reader.onloadend = () => {
      let result = reader.result as string;
      if (isSvg && typeof result === 'string' && result.startsWith('data:') && !result.startsWith('data:image/svg+xml')) {
        const commaIdx = result.indexOf(',');
        if (commaIdx !== -1) {
          result = `data:image/svg+xml;base64,${result.slice(commaIdx + 1)}`;
        }
      }
      setData((prev: any) => ({ ...prev, [field]: result }));
    };
    if (isJson) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextTouched = { org_name: true, address: true, support_number: true, email: true, website: true };
    setTouched(prev => ({ ...prev, ...nextTouched }));

    const hasIdentityErrors =
      !String(data.org_name || '').trim() ||
      !String(data.address || '').trim() ||
      (data.support_number && !/^\d{10}$/.test(String(data.support_number))) ||
      (data.email && !/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(String(data.email))) ||
      (data.website && !/^https?:\/\/.+\..+/.test(String(data.website)));

    if (hasIdentityErrors) {
      setActiveTab('identity');
      showAlert('Validation Error', 'Please fix the highlighted fields in Identity.', 'danger');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/org-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if ((await res.json()).status === 'success') {
        setSavedSnapshot(JSON.stringify(data));
        await refreshOrgSettings();
        showAlert('Saved', 'Organization settings updated.', 'success');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to save organization settings.', 'danger');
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

  let parsedKeys: any[] = [];
  try {
    const raw = JSON.parse(data.gemini_api_keys || '[]');
    if (Array.isArray(raw)) parsedKeys = raw;
  } catch (e) { }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      {/* Header + Sticky Save */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Organization Settings</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Manage organization details, branding, theme, and AI settings.</p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-700">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Unsaved changes
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-5 h-9 bg-primary text-white rounded-xl font-bold text-xs shadow-xs hover:brightness-110 transition-all active:scale-[0.98] flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? (
              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Minimal Tab Navigation */}
      <div className="inline-flex p-1 bg-white border border-slate-200/80 rounded-xl shadow-xs">
        {[
          { id: 'identity', label: 'Identity & Contact', icon: Building2 },
          { id: 'branding', label: 'Branding & Theme', icon: Icons.Palette },
          { id: 'developer', label: 'AI & Developer', icon: Sparkles }
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-1.5 px-3.5 h-8 rounded-lg text-xs font-bold transition-all",
                active ? "bg-primary text-white shadow-xs" : "text-slate-500 hover:text-slate-800"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: IDENTITY & CONTACT */}
      {activeTab === 'identity' && (
        <div className="space-y-5 max-w-3xl">
        <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-xs font-bold text-slate-900">Core Identity</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Public details shown across headers, invoices, and support channels.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600">
                Organization Name <span className="text-emergency">*</span>
              </label>
              <input
                type="text"
                value={data.org_name || ''}
                onBlur={() => setTouched(prev => ({ ...prev, org_name: true }))}
                onChange={e => setData({ ...data, org_name: e.target.value })}
                placeholder="e.g. Mo Daaktar Healthcare"
                className={cn(
                  "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                  getFieldError('org_name') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                )}
              />
              {getFieldError('org_name') && <p className="text-[11px] font-medium text-emergency">{getFieldError('org_name')}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-600">
                  Physical Address <span className="text-emergency">*</span>
                </label>
                <SmartAIAssistant
                  currentText={data.address || ''}
                  onApply={(text) => setData({ ...data, address: text })}
                  contextPrompt="Formalize this business address"
                />
              </div>
              <textarea
                rows={2}
                value={data.address || ''}
                onBlur={() => setTouched(prev => ({ ...prev, address: true }))}
                onChange={e => setData({ ...data, address: e.target.value })}
                placeholder="Street, City, State, Pincode"
                className={cn(
                  "w-full bg-slate-50 border rounded-xl p-3 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors resize-none",
                  getFieldError('address') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                )}
              />
              {getFieldError('address') && <p className="text-[11px] font-medium text-emergency">{getFieldError('address')}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600">Support Hotline</label>
              <div className="relative">
                <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-12">
                  <span className="text-xs font-bold text-slate-500">+91</span>
                </div>
                <input
                  type="tel"
                  value={data.support_number || ''}
                  maxLength={10}
                  onBlur={() => setTouched(prev => ({ ...prev, support_number: true }))}
                  onChange={e => setData({ ...data, support_number: e.target.value.replace(/\D/g, '').substring(0, 10) })}
                  placeholder="10-digit number"
                  className={cn(
                    "w-full h-10 bg-slate-50 border rounded-xl pl-14 pr-3 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                    getFieldError('support_number') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                  )}
                />
              </div>
              {getFieldError('support_number') && <p className="text-[11px] font-medium text-emergency">{getFieldError('support_number')}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600">Support Email</label>
              <input
                type="email"
                value={data.email || ''}
                onBlur={() => setTouched(prev => ({ ...prev, email: true }))}
                onChange={e => setData({ ...data, email: e.target.value })}
                placeholder="support@example.com"
                className={cn(
                  "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                  getFieldError('email') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                )}
              />
              {getFieldError('email') && <p className="text-[11px] font-medium text-emergency">{getFieldError('email')}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600">Website</label>
              <input
                type="url"
                value={data.website || ''}
                onBlur={() => setTouched(prev => ({ ...prev, website: true }))}
                onChange={e => setData({ ...data, website: e.target.value })}
                placeholder="https://modaaktar.com"
                className={cn(
                  "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                  getFieldError('website') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                )}
              />
              {getFieldError('website') && <p className="text-[11px] font-medium text-emergency">{getFieldError('website')}</p>}
            </div>
          </div>
        </section>

          {/* Developer Test Mode */}
          <section className={cn(
            "p-5 rounded-2xl border shadow-xs flex items-center justify-between gap-4 transition-colors",
            data.test_mode ? "bg-amber-50/70 border-amber-200" : "bg-white border-slate-200/70"
          )}>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900">Developer Test Mode</h3>
                {!!data.test_mode && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    OTP Bypass: 111111
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">Bypass real SMS OTP verification with static code <code className="font-mono font-bold text-slate-700">111111</code> for testing.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!data.test_mode}
              aria-label="Toggle developer test mode"
              onClick={() => setData({ ...data, test_mode: data.test_mode ? 0 : 1 })}
              className={cn(
                "w-11 h-6 rounded-full p-1 transition-all duration-200 shrink-0",
                data.test_mode ? "bg-amber-500" : "bg-slate-200"
              )}
            >
              <div className={cn(
                "w-4 h-4 bg-white rounded-full transition-all shadow-xs",
                data.test_mode ? "translate-x-5" : "translate-x-0"
              )} />
            </button>
          </section>
        </div>
      )}

      {/* TAB 2: BRANDING & THEME */}
      {activeTab === 'branding' && (
        <div className="space-y-5">
          {/* Brand Assets */}
          <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-slate-900">Brand Assets</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Upload logos and loading animations used across web and mobile.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {[
                { label: 'Admin Logo', field: 'admin_logo', size: '80 × 80 px (Sidebar 40 × 40)', hint: 'PNG / Animated SVG' },
                { label: 'Login Logo', field: 'login_logo', size: '240 × 96 px', hint: 'PNG / Animated SVG' },
                { label: 'Mobile Logo', field: 'mobile_logo', size: '80 × 80 px (Header 40 × 40)', hint: 'Square PNG / Animated SVG' },
                { label: 'Splash Asset', field: 'splash_asset', size: '320 × 320 px', hint: 'Image, Animated SVG, or Lottie' },
                { label: 'Pre-Loader', field: 'preloader_icon', size: '64 × 64 px', hint: 'Image, Animated SVG, or Lottie' }
              ].map((item) => {
                const actualDims = assetDimensions[item.field];
                return (
                <div key={item.field} className="p-3 border border-slate-200/70 rounded-xl bg-slate-50/50 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-slate-700 block truncate">{item.label}</span>
                      <span className="text-[10px] font-semibold text-primary/80 block mt-0.5">{item.size}</span>
                    </div>
                    {data[item.field] && (
                      <button
                        type="button"
                        onClick={() => {
                          setData((prev: any) => ({ ...prev, [item.field]: '' }));
                          setAssetDimensions(prev => ({ ...prev, [item.field]: null }));
                        }}
                        aria-label={`Remove ${item.label}`}
                        className="p-1 text-slate-400 hover:text-emergency rounded-md transition-colors shrink-0"
                        title="Remove asset"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="h-16 bg-white border border-slate-200 rounded-xl overflow-hidden flex items-center justify-center text-[10px] font-semibold text-slate-300 px-2 relative">
                    {data[item.field] ? (
                      (item.field === 'splash_asset' || item.field === 'preloader_icon') && String(data[item.field]).includes('{') ? (
                        <div className="flex flex-col items-center text-primary">
                          <FileText className="w-4 h-4" />
                          <span className="text-[9px] font-bold mt-0.5">Lottie JSON</span>
                        </div>
                      ) : (
                        <BrandAssetImage
                          src={data[item.field]}
                          alt={item.label}
                          className="max-h-12 max-w-full object-contain"
                          onLoadDimensions={(dims) => setAssetDimensions(prev => ({ ...prev, [item.field]: dims }))}
                        />
                      )
                    ) : (
                      <span>No asset</span>
                    )}
                    {data[item.field] && actualDims && (
                      <span className="absolute bottom-1 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-bold leading-none">
                        {actualDims.width} × {actualDims.height} px
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="w-full h-8 bg-white border border-slate-200 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 transition-colors">
                      <Upload className="w-3 h-3 text-slate-400" />
                      <span className="text-[11px] font-bold text-slate-600">{data[item.field] ? 'Replace' : 'Upload'}</span>
                      <input
                        type="file"
                        accept={item.field === 'splash_asset' || item.field === 'preloader_icon' ? "image/*,.svg,image/svg+xml,.json" : "image/*,.svg,image/svg+xml"}
                        className="hidden"
                        onChange={e => handleFileChange(e, item.field)}
                      />
                    </label>
                    <p className="text-[10px] text-slate-400 text-center">{item.hint}</p>
                  </div>
                </div>
                );
              })}
            </div>
          </section>

          {/* Theme Colors, Typography & Live Preview */}
          <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900">Theme Colors & Typography</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Customize semantic colors and font pairings applied across the interface.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setData((prev: any) => ({ ...prev, ...DEFAULT_THEME_COLORS }));
                  showAlert('Theme Reset', 'Default MoDaaktar theme restored. Click Save Settings to persist.', 'info');
                }}
                className="self-start sm:self-auto px-3 h-8 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Reset to Default Theme
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Brand Primary', field: 'brand_color' },
                    { label: 'Brand Accent', field: 'accent_color' },
                    { label: 'Success', field: 'success_color' },
                    { label: 'Emergency', field: 'error_color' },
                    { label: 'Warning', field: 'warning_color' },
                    { label: 'Info', field: 'info_color' },
                    { label: 'Heading Text', field: 'heading_text_color' },
                    { label: 'Body Text', field: 'body_text_color' }
                  ].map((color) => {
                    const resolvedColor = data[color.field] || (DEFAULT_THEME_COLORS as any)[color.field];
                    return (
                    <div key={color.field} className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-600 block">{color.label}</label>
                      <div className="flex items-center gap-2 bg-slate-50 px-2.5 h-10 rounded-xl border border-slate-200">
                        <input
                          type="color"
                          value={resolvedColor}
                          onChange={e => setData({ ...data, [color.field]: e.target.value })}
                          className="w-6 h-6 rounded-md cursor-pointer border-0 bg-transparent p-0 shrink-0"
                        />
                        <input
                          type="text"
                          value={resolvedColor}
                          onChange={e => setData({ ...data, [color.field]: e.target.value })}
                          className="w-full bg-transparent border-none text-[11px] font-mono font-bold text-slate-700 focus:outline-none p-0 uppercase"
                        />
                      </div>
                    </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600">Heading Font</label>
                    <select
                      value={data.heading_font || 'Ubuntu'}
                      onChange={e => setData({ ...data, heading_font: e.target.value })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                    >
                      {['Inter', 'Ubuntu', 'Roboto', 'Poppins', 'Montserrat', 'Playfair Display', 'Merriweather'].map(f => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600">Body Font</label>
                    <select
                      value={data.body_font || 'Inter'}
                      onChange={e => setData({ ...data, body_font: e.target.value })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                    >
                      {['Inter', 'Ubuntu', 'Roboto', 'Open Sans', 'Lato', 'Raleway'].map(f => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Compact Theme Live Preview */}
              <div className="lg:col-span-4 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-slate-400" />
                  Theme Preview
                </span>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                  <div>
                    <h4
                      className="text-sm font-bold leading-snug"
                      style={{ color: data.heading_text_color || '#0F172A', fontFamily: data.heading_font || 'Ubuntu' }}
                    >
                      {data.org_name || 'Mo Daaktar'}
                    </h4>
                    <p
                      className="text-[11px] mt-1 leading-relaxed"
                      style={{ color: data.body_text_color || '#475569', fontFamily: data.body_font || 'Inter' }}
                    >
                      Sample card showing your heading, body font, and semantic color tokens.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white" style={{ backgroundColor: data.brand_color || DEFAULT_THEME_COLORS.brand_color }}>
                      Primary
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-slate-900" style={{ backgroundColor: data.accent_color || DEFAULT_THEME_COLORS.accent_color }}>
                      Accent
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white" style={{ backgroundColor: data.success_color || DEFAULT_THEME_COLORS.success_color }}>
                      Success
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white" style={{ backgroundColor: data.error_color || DEFAULT_THEME_COLORS.error_color }}>
                      Alert
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: AI & DEVELOPER */}
      {activeTab === 'developer' && (
        <div className="space-y-5 max-w-3xl">
          {/* Smart AI Engine */}
          <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Smart AI Engine</h3>
                  <p className="text-[11px] text-slate-500">Enable AI writing assistants across forms and broadcast messages.</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={data.enable_smart_ai === 1}
                aria-label="Toggle Smart AI Engine"
                onClick={() => setData({ ...data, enable_smart_ai: data.enable_smart_ai ? 0 : 1 })}
                className={cn(
                  "w-11 h-6 rounded-full p-1 transition-all duration-200 shrink-0",
                  data.enable_smart_ai ? "bg-primary" : "bg-slate-200"
                )}
              >
                <div className={cn(
                  "w-4 h-4 bg-white rounded-full transition-all shadow-xs",
                  data.enable_smart_ai ? "translate-x-5" : "translate-x-0"
                )} />
              </button>
            </div>

            {data.enable_smart_ai === 1 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-600">Gemini API Keys ({parsedKeys.length})</label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...parsedKeys, { key: '', active: true, balance: 100 }];
                      setData({ ...data, gemini_api_keys: JSON.stringify(next) });
                    }}
                    className="h-8 px-3 rounded-lg bg-primary/10 text-primary text-[11px] font-bold flex items-center gap-1.5 hover:bg-primary/20 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Key
                  </button>
                </div>

                {removedKeyBackup && (
                  <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs">
                    <span>API key removed.</span>
                    <button
                      type="button"
                      onClick={() => {
                        const restored = [...parsedKeys];
                        restored.splice(removedKeyBackup.index, 0, removedKeyBackup.item);
                        setData({ ...data, gemini_api_keys: JSON.stringify(restored) });
                        setRemovedKeyBackup(null);
                      }}
                      className="font-bold text-accent hover:underline"
                    >
                      Undo
                    </button>
                  </div>
                )}

                <div className="space-y-2.5">
                  {parsedKeys.length === 0 ? (
                    <div className="p-5 border border-dashed border-slate-200 rounded-xl text-center">
                      <p className="text-xs font-medium text-slate-400">No API keys configured. Add a key to enable AI features.</p>
                    </div>
                  ) : (
                    parsedKeys.map((k, idx) => (
                      <div key={idx} className="flex flex-col sm:flex-row items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/70">
                        <div className="relative flex-1 w-full">
                          <input
                            type={revealedKeys[idx] ? 'text' : 'password'}
                            value={k.key}
                            onChange={(e) => {
                              const newKeys = [...parsedKeys];
                              newKeys[idx].key = e.target.value;
                              setData({ ...data, gemini_api_keys: JSON.stringify(newKeys) });
                            }}
                            placeholder="AIzaSy..."
                            className="w-full h-9 bg-white border border-slate-200 rounded-lg pl-3 pr-9 text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            aria-label={revealedKeys[idx] ? 'Hide key' : 'Show key'}
                            onClick={() => setRevealedKeys(prev => ({ ...prev, [idx]: !prev[idx] }))}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          >
                            {revealedKeys[idx] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 bg-white h-9 px-3 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600">
                          <span className="flex items-center gap-1.5">
                            <span className={cn("w-1.5 h-1.5 rounded-full", k.active ? "bg-success" : "bg-emergency")} />
                            {k.active ? 'Active' : 'Offline'}
                          </span>
                          <span className="text-slate-300">|</span>
                          <span>{k.balance}%</span>
                        </div>

                        <button
                          type="button"
                          aria-label="Remove API key"
                          onClick={() => {
                            const newKeys = [...parsedKeys];
                            const [removed] = newKeys.splice(idx, 1);
                            setData({ ...data, gemini_api_keys: JSON.stringify(newKeys) });
                            setRemovedKeyBackup({ index: idx, item: removed });
                          }}
                          className="w-9 h-9 flex items-center justify-center shrink-0 bg-white border border-slate-200 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </form>
  );
}

function SMTPSettingsManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [data, setData] = useState<any>({
    host: '', port: 587, username: '', password: '', encryption: 'TLS', from_name: '', from_email: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  useEffect(() => {
    fetch('/api/smtp-settings')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && json.data) setData(json.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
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
        showAlert('Success', 'SMTP settings saved.', 'success');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to save SMTP settings.', 'danger');
    }
    setSaving(false);
  };

  const handleTestConnection = async () => {
    if (!String(data.host || '').trim() || !data.port) {
      setTestResult({ ok: false, message: 'Enter SMTP Host and Port before testing.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/smtp-settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, testEmail })
      });
      const json = await res.json();
      if (json.status === 'success') {
        setTestResult({ ok: true, message: json.message || 'SMTP connection verified.' });
      } else {
        setTestResult({ ok: false, message: json.message || 'SMTP connection failed.' });
      }
    } catch (e) {
      console.error(e);
      setTestResult({ ok: false, message: 'Network error while testing SMTP connection.' });
    } finally {
      setTesting(false);
    }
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      <div>
        <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">SMTP Settings</h2>
        <p className="text-slate-500 text-xs font-medium mt-0.5">Configure outgoing email server and sender details.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-4 max-w-3xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500">SMTP Host</label>
            <input
              type="text" required value={data.host || ''}
              onChange={e => setData({ ...data, host: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 font-mono"
              placeholder="smtp.example.com"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500">SMTP Port</label>
            <input
              type="number" required value={data.port ?? ''}
              onChange={e => setData({ ...data, port: parseInt(e.target.value, 10) || 0 })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500">Username / Email</label>
            <input
              type="text" value={data.username || ''}
              onChange={e => setData({ ...data, username: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500">Password</label>
            <div className="relative">
              <input
                type="password" value={data.password || ''}
                onChange={e => setData({ ...data, password: e.target.value })}
                className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 pr-9 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500">Encryption</label>
            <select
              value={data.encryption || ''}
              onChange={e => setData({ ...data, encryption: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="none">None</option>
              <option value="SSL">SSL</option>
              <option value="TLS">TLS</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500">Sender Name</label>
            <input
              type="text" value={data.from_name || ''}
              onChange={e => setData({ ...data, from_name: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700"
            />
          </div>
          <div className="md:col-span-2 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500">Sender Email</label>
            <input
              type="email" value={data.from_email || ''}
              pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
              onChange={e => setData({ ...data, from_email: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700"
            />
          </div>
        </div>

        {/* Test Connection Strip */}
        <div className="p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="email"
                value={testEmail}
                onChange={e => setTestEmail(e.target.value)}
                placeholder="Optional: recipient email to send a test message"
                className="w-full h-9 bg-white border border-slate-200 rounded-lg pl-9 pr-3 text-xs font-medium text-slate-700 focus:outline-none focus:border-primary"
              />
            </div>
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="h-9 px-4 bg-white border border-primary/30 text-primary rounded-lg font-bold text-xs hover:bg-primary/5 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              {testing ? <RotateCcw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
          {testResult && (
            <div className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border",
              testResult.ok
                ? "bg-success/10 border-success/25 text-success"
                : "bg-emergency/10 border-emergency/25 text-emergency"
            )}>
              {testResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        <button
          type="submit" disabled={saving}
          className="px-6 h-10 bg-slate-900 text-white rounded-xl font-bold text-xs shadow-sm hover:bg-black transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Server className="w-3.5 h-3.5" />}
          {saving ? 'Saving...' : 'Save SMTP Settings'}
        </button>
      </form>
    </div>
  );
}

function EmailTemplatesManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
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
      const json = await res.json().catch(() => null);
      if (res.ok && json?.status === 'success') {
        setTemplates(prev => prev.map(t => t.id === editingTemplate.id ? editingTemplate : t));
        setEditingTemplate(null);
        showAlert('Success', 'Email template saved.', 'success');
      } else {
        showAlert('Error', json?.message || 'Failed to save the email template. Please try again.', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to save the email template. Please try again.', 'danger');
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      <div>
        <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Email Templates</h2>
        <p className="text-slate-500 text-xs font-medium mt-0.5">Customize automated emails sent to users and providers.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.map(template => (
          <div key={template.id} className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 group transition-all hover:shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Mail className="w-4 h-4 text-primary" />
                </div>
                <h3 className="text-sm font-black text-slate-900">{template.name}</h3>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">{template.description}</p>
            </div>
            <button
              type="button"
              onClick={() => setEditingTemplate({ ...template })}
              className="w-full h-9 bg-slate-50 border border-slate-200 text-slate-800 rounded-xl font-bold text-xs hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all flex items-center justify-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Template
            </button>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {editingTemplate && (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEditingTemplate(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <form onSubmit={handleSave} className="flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Edit Email Template</h3>
                    <p className="text-[11px] font-semibold text-slate-400">{editingTemplate.name}</p>
                  </div>
                  <button type="button" aria-label="Close modal" onClick={() => setEditingTemplate(null)} className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 transition-all flex items-center justify-center">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 p-6 overflow-y-auto custom-scrollbar space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500">Email Subject</label>
                    <input
                      type="text"
                      required
                      value={editingTemplate.subject || ''}
                      onChange={e => setEditingTemplate({ ...editingTemplate, subject: e.target.value })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-500">Email Body (HTML Supported)</label>
                      <span className="text-[10px] font-semibold text-primary">Tokens: {'{{name}}, {{date}}, {{time}}, {{otp}}'}</span>
                    </div>
                    <textarea
                      required value={editingTemplate.body}
                      onChange={e => setEditingTemplate({ ...editingTemplate, body: e.target.value })}
                      className="w-full h-56 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all resize-none"
                    />
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0 flex justify-end gap-2">
                  <button type="button" onClick={() => setEditingTemplate(null)} className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50">
                    Cancel
                  </button>
                  <button
                    type="submit" disabled={saving}
                    className="px-5 h-9 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-black transition-all flex items-center justify-center gap-2"
                  >
                    {saving ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Template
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
    fetch('/api/backups')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success') setBackups(json.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Backups & Restore</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Create database backups and restore saved snapshots.</p>
        </div>
        <button
          type="button"
          onClick={triggerBackup} disabled={processing}
          className="px-4 h-10 bg-primary text-white rounded-xl font-bold text-xs shadow-sm hover:brightness-110 transition-all flex items-center gap-2 disabled:opacity-50"
        >
          {processing ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <HardDrive className="w-3.5 h-3.5" />}
          Create Snapshot
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2.5 bg-slate-50/50">
          <History className="w-4 h-4 text-slate-400" />
          <h3 className="text-xs font-bold text-slate-700">Snapshot History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left border-b border-slate-100 bg-slate-50/50">
                <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Snapshot</th>
                <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Size</th>
                <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Created</th>
                <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-600">
              {backups.length > 0 ? backups.map((backup) => (
                <tr key={backup.id} className="hover:bg-slate-50/70 transition-all group">
                  <td className="px-5 py-3 font-mono text-primary">{backup.filename}</td>
                  <td className="px-4 py-3">{backup.size}</td>
                  <td className="px-4 py-3">{formatDate(backup.created_at)}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      {backup.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => restoreBackup(backup.id)}
                        disabled={processing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-black transition-all disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteBackup(backup.id)}
                        disabled={processing}
                        aria-label="Delete snapshot"
                        className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all disabled:opacity-30"
                        title="Delete Snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400 text-xs">
                    No snapshot records found.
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

function CaregiverManager({ showConfirm, showAlert, triggerEmail, onRefreshStats, onShowUndoToast }: {
  showConfirm: any,
  showAlert: any,
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>,
  onRefreshStats?: () => void,
  onShowUndoToast?: (message: string, undo: () => void) => void
}) {
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  // Per-caregiver analytics counts (impressions / views / booking & map clicks)
  const [metrics, setMetrics] = useState<Record<number, any>>({});

  const fetchMetrics = () => {
    fetch('/api/admin/caregiver-metrics')
      .then(r => r.json())
      .then(j => {
        if (j.status === 'success') {
          const map: Record<number, any> = {};
          (j.data || []).forEach((m: any) => { map[m.caregiver_id] = m; });
          setMetrics(map);
        }
      })
      .catch(() => { /* analytics chips are non-critical */ });
  };

  useEffect(() => { fetchMetrics(); }, []);

  const fetchCaregivers = async () => {
    setLoading(true);
    fetchMetrics();
    try {
      const res = await fetch(`/api/caregivers?trashed=${showTrash}&includeInactive=true`);
      if (res.status === 401) {
        handleAdminUnauthorized();
        return;
      }
      const data = await res.json();
      if (data.status === 'success') setCaregivers(data.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    setSelectedIds([]);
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

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleSelectAllCaregivers = (list: any[]) => {
    const visibleIds = list.map(c => c.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  };

  const handleBulkVerify = async (isVerified: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/caregivers/${id}/verify`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_verified: isVerified ? 1 : 0 })
          })
        )
      );
      if (failedCount > 0) {
        await fetchCaregivers();
        showAlert('Error', `${failedCount} of ${selectedIds.length} providers failed to update.`, 'danger');
        return;
      }
      setCaregivers(prev => prev.map(c => selectedIds.includes(c.id) ? { ...c, is_verified: isVerified ? 1 : 0 } : c));
      onRefreshStats?.();
      showAlert('Updated', `${selectedIds.length} providers ${isVerified ? 'verified' : 'unverified'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchCaregivers();
      showAlert('Error', 'Failed to update selected providers.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkActive = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/caregivers/${id}/active`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: isActive ? 1 : 0 })
          })
        )
      );
      if (failedCount > 0) {
        await fetchCaregivers();
        showAlert('Error', `${failedCount} of ${selectedIds.length} providers failed to update.`, 'danger');
        return;
      }
      setCaregivers(prev => prev.map(c => selectedIds.includes(c.id) ? { ...c, is_active: isActive ? 1 : 0 } : c));
      onRefreshStats?.();
      showAlert('Updated', `${selectedIds.length} providers ${isActive ? 'activated' : 'deactivated'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchCaregivers();
      showAlert('Error', 'Failed to update selected providers.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const count = selectedIds.length;
      const failedCount = await countFailedRequests(
        selectedIds.map(id => fetch(`/api/caregivers/${id}/restore`, { method: 'POST' }))
      );
      setSelectedIds([]);
      await fetchCaregivers();
      onRefreshStats?.();
      if (failedCount > 0) {
        showAlert('Error', `${failedCount} of ${count} providers failed to restore.`, 'danger');
      } else {
        showAlert('Restored', `${count} providers restored from trash.`, 'success');
      }
    } catch (e) {
      console.error(e);
      await fetchCaregivers();
      showAlert('Error', 'Failed to restore selected providers.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const targetIds = [...selectedIds];
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Delete Permanently?' : 'Move Selected to Trash?',
      isPermanent
        ? `Permanently delete ${targetIds.length} selected providers? This cannot be undone.`
        : `Move ${targetIds.length} selected providers to trash?`,
      async () => {
        setBulkBusy(true);
        try {
          const failedCount = await countFailedRequests(
            targetIds.map(id =>
              fetch(isPermanent ? `/api/caregivers/${id}/permanent` : `/api/caregivers/${id}`, { method: 'DELETE' })
            )
          );
          setSelectedIds([]);
          await fetchCaregivers();
          onRefreshStats?.();
          if (failedCount > 0) {
            showAlert('Error', `${failedCount} of ${targetIds.length} providers failed to delete.`, 'danger');
          } else if (isPermanent) {
            showAlert('Deleted', `${targetIds.length} providers permanently deleted.`, 'success');
          } else if (onShowUndoToast) {
            onShowUndoToast(`${targetIds.length} providers moved to trash.`, async () => {
              const failedRestores = await countFailedRequests(targetIds.map(id => fetch(`/api/caregivers/${id}/restore`, { method: 'POST' })));
              fetchCaregivers();
              onRefreshStats?.();
              if (failedRestores > 0) {
                showAlert('Error', `${failedRestores} of ${targetIds.length} providers failed to restore.`, 'danger');
              }
            });
          }
        } catch (e) {
          console.error(e);
          await fetchCaregivers();
          showAlert('Error', 'Failed to delete selected providers.', 'danger');
        } finally {
          setBulkBusy(false);
        }
      }
    );
  };

  const handleDelete = async (id: number) => {
    showConfirm(
      "Move Caregiver to Trash?",
      "This provider will be moved to trash and hidden from public listings. You can restore them later.",
      async () => {
        try {
          const response = await fetch(`/api/caregivers/${id}`, { method: 'DELETE' });
          const json = await response.json();
          if (json.status === 'success') {
            fetchCaregivers();
            onRefreshStats?.();
            if (onShowUndoToast) {
              onShowUndoToast('Caregiver moved to trash.', async () => {
                await fetch(`/api/caregivers/${id}/restore`, { method: 'POST' });
                fetchCaregivers();
                onRefreshStats?.();
              });
            } else {
              showAlert("Moved to Trash", "Caregiver moved to trash.", "success");
            }
          }
        } catch (e) {
          console.error(e);
          showAlert("Error", "Failed to move caregiver to trash.", "danger");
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
      "Delete Permanently?",
      "This will permanently delete this provider and all linked details. This cannot be undone.",
      async () => {
        try {
          const response = await fetch(`/api/caregivers/${id}/permanent`, { method: 'DELETE' });
          const json = await response.json();
          if (json.status === 'success') {
            showAlert("Deleted", "Provider permanently deleted.", "success");
            fetchCaregivers();
          }
        } catch (e) {
          console.error(e);
          showAlert("Error", "Failed to delete provider.", "danger");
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
    (c.mobile || '').includes(searchTerm) ||
    (c.type_name || '').toLowerCase().includes(searchTerm.toLowerCase())
  );
  const paginatedCaregivers = filteredCaregivers.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const handleExportCaregivers = () => {
    const rows = filteredCaregivers.map(c => ({
      'Name': c.display_name || '',
      'Type': c.type_name || '',
      'Mobile': c.mobile || '',
      'Email': c.email || '',
      'Status': c.is_active ? 'Active' : 'Inactive',
      'Verified': c.is_verified ? 'Verified' : 'Pending'
    }));
    if (rows.length === 0) {
      showAlert('Warning', 'Nothing to export.', 'info');
      return;
    }
    exportRowsToExcel('caregivers-export.xlsx', rows);
  };

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Caregivers</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Manage and verify healthcare providers and clinics.</p>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-1.5 px-4 h-9 bg-primary text-white rounded-xl font-bold text-xs shadow-xs hover:brightness-110 transition-all active:scale-95 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Caregiver
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-primary">
              {filteredCaregivers.length} {showTrash ? 'Archived' : 'Providers'}
            </span>
            <button
              type="button"
              onClick={() => { setShowTrash(!showTrash); setCurrentPage(1); }}
              className={cn(
                "h-8 px-3 rounded-lg flex items-center gap-1.5 transition-all font-bold text-[11px] border",
                showTrash
                  ? "bg-emergency/10 text-emergency border-emergency/20"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
              )}
            >
              {showTrash ? <UserCheck className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
              {showTrash ? 'View Active' : 'View Trash'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={showTrash ? "Search trash..." : "Search name, category, mobile..."}
                aria-label="Search caregivers"
                value={searchTerm}
                onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                className="bg-white border border-slate-200 rounded-full py-1.5 pl-9 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all w-full sm:w-60"
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => { setSearchTerm(''); setCurrentPage(1); }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleExportCaregivers}
              className="flex items-center gap-1.5 h-8 px-3 bg-white border border-slate-200 rounded-xl font-bold text-[11px] text-slate-600 hover:bg-slate-50 hover:text-primary transition-all"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <Tooltip content="Refresh providers">
              <button
                type="button"
                aria-label="Refresh caregivers"
                onClick={fetchCaregivers}
                className="p-2 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              </button>
            </Tooltip>
          </div>
        </div>

        {selectedIds.length > 1 && (
          <div className="px-5 py-2.5 border-b border-primary/15 bg-primary/5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
            <span className="text-xs font-bold text-primary">{selectedIds.length} providers selected</span>
            <div className="flex flex-wrap items-center gap-2">
              {showTrash ? (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkRestore}
                  className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Selected
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkVerify(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkVerify(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-amber-200 text-amber-700 text-[11px] font-bold hover:bg-amber-50 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    Unverify
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkActive(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-primary/30 text-primary text-[11px] font-bold hover:bg-primary/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkActive(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Power className="w-3.5 h-3.5" />
                    Deactivate
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkDelete}
                className="h-8 px-3 rounded-lg bg-emergency text-white text-[11px] font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {showTrash ? 'Delete Permanently' : 'Move to Trash'}
              </button>
              <Tooltip content="Clear selection">
                <button type="button" aria-label="Clear selection" onClick={() => setSelectedIds([])} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
          </div>
        )}

        {loading ? (
          <div className="p-5 space-y-2.5">
            {Array(5).fill(0).map((_, i) => (
              <div key={i} className="h-12 bg-slate-50 rounded-xl animate-pulse flex items-center px-4 gap-3">
                <div className="w-8 h-8 bg-slate-200 rounded-full" />
                <div className="flex-1 h-3 bg-slate-200 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : viewMode === 'cards' ? (
          <>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {paginatedCaregivers.map(caregiver => {
                const TypeIcon = (caregiver.type_icon && (Icons as any)[caregiver.type_icon])
                  ? (Icons as any)[caregiver.type_icon]
                  : UserCircle;
                const isSelected = selectedIds.includes(caregiver.id);
                return (
                  <div
                    key={caregiver.id}
                    className={cn(
                      "p-4 rounded-2xl border bg-white transition-all flex flex-col justify-between gap-3",
                      isSelected ? "border-primary bg-primary/[0.02] ring-1 ring-primary/20" : "border-slate-200/80 hover:border-primary/30 hover:shadow-sm"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Checkbox checked={isSelected} onChange={() => toggleSelect(caregiver.id)} aria-label={`Select ${caregiver.display_name || 'provider'}`} />
                        <div className="w-11 h-11 bg-slate-100 rounded-full flex items-center justify-center border border-slate-200/60 overflow-hidden shrink-0">
                          {caregiver.display_image ? (
                            <img src={caregiver.display_image} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <TypeIcon className="w-5 h-5 text-slate-400" strokeWidth={2} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-900 text-sm truncate">
                            {caregiver.type_name?.includes('Individual') && caregiver.salutation_name && <span className="text-primary text-xs mr-1">{caregiver.salutation_name}</span>}
                            {caregiver.display_name || 'Unnamed Provider'}
                          </h4>
                          <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
                            {caregiver.mobile ? (
                              <a
                                href={`tel:${caregiver.mobile}`}
                                className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 hover:text-primary transition-colors"
                              >
                                <Phone className="w-3 h-3 text-primary shrink-0" />
                                <span>{caregiver.mobile}</span>
                              </a>
                            ) : (
                              <span className="text-[11px] font-mono text-slate-400">—</span>
                            )}
                            {caregiver.whatsapp && (
                              <a
                                href={`https://wa.me/91${String(caregiver.whatsapp).replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-[11px] font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                <span>{caregiver.whatsapp}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0",
                        caregiver.is_verified ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700"
                      )}>
                        {caregiver.is_verified ? 'Verified' : 'Pending'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="neutral" className="h-6 font-bold text-[11px] px-2.5 rounded-lg bg-slate-100 text-slate-700 inline-flex items-center gap-1.5 w-max">
                        {caregiver.type_name?.includes('Diagnostic') ? <Microscope className="w-3 h-3" /> :
                          caregiver.type_name?.includes('Hospital') || caregiver.type_name?.includes('Clinic') ? <Hospital className="w-3 h-3" /> :
                            caregiver.type_name?.includes('Drug') || caregiver.type_name?.includes('Pharmacy') ? <Pill className="w-3 h-3" /> :
                              caregiver.type_name?.includes('Ambulance') ? <Truck className="w-3 h-3" /> :
                                caregiver.type_name?.includes('Mortuary') ? <Skull className="w-3 h-3" /> :
                                  <UserCircle className="w-3 h-3" />}
                        {caregiver.type_name}
                      </Badge>
                      {caregiver.last_seen && new Date(caregiver.last_seen).getTime() > Date.now() - 5 * 60000 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-success/10 rounded-md text-[10px] font-bold text-success">
                          <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                          Online
                        </span>
                      )}
                    </div>

                    {metrics[caregiver.id] && (
                      <div className="flex flex-wrap items-center gap-1.5" title="Analytics: impressions, page views, booking clicks, map clicks">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/5 text-primary text-[10px] font-bold">
                          <Icons.Eye className="w-3 h-3" /> {metrics[caregiver.id].impressions || 0}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/5 text-indigo-600 text-[10px] font-bold">
                          <Icons.FileText className="w-3 h-3" /> {metrics[caregiver.id].page_views || 0}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/5 text-blue-600 text-[10px] font-bold">
                          <Icons.CalendarPlus className="w-3 h-3" /> {metrics[caregiver.id].booking_clicks || 0}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-500/5 text-orange-600 text-[10px] font-bold">
                          <Icons.MapPin className="w-3 h-3" /> {metrics[caregiver.id].map_clicks || 0}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <VerifySwitch
                          checked={!!caregiver.is_verified}
                          onChange={() => toggleVerify(caregiver.id, caregiver.is_verified)}
                          label="Verify"
                          title={caregiver.is_verified ? "Revoke Verification" : "Approve Provider"}
                        />
                        <VerifySwitch
                          checked={!!caregiver.is_active}
                          onChange={() => toggleActiveCaregiver(caregiver.id, caregiver.is_active)}
                          label="Active"
                          color="primary"
                          title={caregiver.is_active ? "Set as Hidden" : "Set as Visible"}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        {showTrash ? (
                          <>
                            <button type="button" aria-label="Restore provider" onClick={() => handleRestore(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-success"><RotateCcw className="w-3.5 h-3.5" /></button>
                            <button type="button" aria-label="Permanently delete provider" onClick={() => handlePermanentDelete(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-emergency"><Trash2 className="w-3.5 h-3.5" /></button>
                          </>
                        ) : (
                          <>
                            <button type="button" aria-label="Edit provider" onClick={() => handleEdit(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-primary"><Pencil className="w-3.5 h-3.5" /></button>
                            <button type="button" aria-label="Delete provider" onClick={() => handleDelete(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-emergency"><Trash2 className="w-3.5 h-3.5" /></button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredCaregivers.length === 0 && (
                <div className="col-span-full py-12 text-center">
                  <p className="text-xs font-bold text-slate-500">No providers found</p>
                </div>
              )}
            </div>
            <Pagination currentPage={currentPage} totalItems={filteredCaregivers.length} onPageChange={setCurrentPage} />
          </>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50">
                    <th className="pl-5 pr-2 py-2.5 w-10">
                      <Checkbox
                        checked={paginatedCaregivers.length > 0 && paginatedCaregivers.every(c => selectedIds.includes(c.id))}
                        indeterminate={paginatedCaregivers.some(c => selectedIds.includes(c.id)) && !paginatedCaregivers.every(c => selectedIds.includes(c.id))}
                        onChange={() => toggleSelectAllCaregivers(paginatedCaregivers)}
                        aria-label="Select all providers on page"
                      />
                    </th>
                    <th className="px-3 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Provider</th>
                    <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Category</th>
                    <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCaregivers.map(caregiver => {
                    const TypeIcon = (caregiver.type_icon && (Icons as any)[caregiver.type_icon])
                      ? (Icons as any)[caregiver.type_icon]
                      : UserCircle;
                    const isSelected = selectedIds.includes(caregiver.id);

                    return (
                      <tr key={caregiver.id} className={cn("transition-colors group", isSelected ? "bg-primary/[0.03]" : "hover:bg-slate-50/70")}>
                        <td className="pl-5 pr-2 py-3">
                          <Checkbox checked={isSelected} onChange={() => toggleSelect(caregiver.id)} aria-label={`Select ${caregiver.display_name || 'provider'}`} />
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center text-primary font-bold border border-slate-200/50 overflow-hidden shrink-0">
                              {caregiver.display_image ? (
                                <img src={caregiver.display_image} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <TypeIcon className="w-5 h-5 text-slate-400" strokeWidth={2} />
                              )}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-bold text-slate-900 text-sm leading-tight truncate">
                                {caregiver.type_name?.includes('Individual') && caregiver.salutation_name && <span className="text-primary text-xs mr-1">{caregiver.salutation_name}</span>}
                                {caregiver.display_name || 'Unnamed Provider'}
                              </h4>
                              <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
                                {caregiver.mobile ? (
                                  <a
                                    href={`tel:${caregiver.mobile}`}
                                    className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 hover:text-primary transition-colors"
                                  >
                                    <Phone className="w-3 h-3 text-primary shrink-0" />
                                    <span>{caregiver.mobile}</span>
                                  </a>
                                ) : (
                                  <span className="text-[11px] font-mono text-slate-400">—</span>
                                )}
                                {caregiver.whatsapp && (
                                  <a
                                    href={`https://wa.me/91${String(caregiver.whatsapp).replace(/\D/g, '')}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-[11px] font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
                                  >
                                    <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                    <span>{caregiver.whatsapp}</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="neutral" className="h-6 font-bold text-[11px] px-2.5 rounded-lg bg-slate-100 text-slate-700 inline-flex items-center gap-1.5 w-max">
                              {caregiver.type_name?.includes('Diagnostic') ? <Microscope className="w-3 h-3" /> :
                                caregiver.type_name?.includes('Hospital') || caregiver.type_name?.includes('Clinic') ? <Hospital className="w-3 h-3" /> :
                                  caregiver.type_name?.includes('Drug') || caregiver.type_name?.includes('Pharmacy') ? <Pill className="w-3 h-3" /> :
                                    caregiver.type_name?.includes('Ambulance') ? <Truck className="w-3 h-3" /> :
                                      caregiver.type_name?.includes('Mortuary') ? <Skull className="w-3 h-3" /> :
                                        <UserCircle className="w-3 h-3" />}
                              {caregiver.type_name}
                            </Badge>
                            <span className={cn(
                              "text-[10px] font-bold px-2 py-0.5 rounded-md inline-flex items-center gap-1",
                              caregiver.is_verified
                                ? "bg-success/10 text-success"
                                : "bg-amber-500/10 text-amber-700"
                            )}>
                              {caregiver.is_verified ? <CheckCircle className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                              {caregiver.is_verified ? 'Verified' : 'Pending'}
                            </span>
                            {caregiver.last_seen && new Date(caregiver.last_seen).getTime() > Date.now() - 5 * 60000 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-success/10 rounded-md text-[10px] font-bold text-success">
                                <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                                Online
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <VerifySwitch
                              checked={!!caregiver.is_verified}
                              onChange={() => toggleVerify(caregiver.id, caregiver.is_verified)}
                              label="Verified"
                              title={caregiver.is_verified ? "Revoke Verification" : "Approve Provider"}
                            />
                            <VerifySwitch
                              checked={!!caregiver.is_active}
                              onChange={() => toggleActiveCaregiver(caregiver.id, caregiver.is_active)}
                              label="Active"
                              color="primary"
                              title={caregiver.is_active ? "Set as Hidden" : "Set as Visible"}
                            />
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {showTrash ? (
                              <>
                                <button
                                  type="button"
                                  aria-label="Restore provider"
                                  onClick={() => handleRestore(caregiver.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-success hover:border-success/30 transition-all"
                                  title="Restore Provider"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Permanently delete provider"
                                  onClick={() => handlePermanentDelete(caregiver.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-emergency hover:border-emergency/30 transition-all"
                                  title="Delete Permanently"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label="Edit provider"
                                  onClick={() => handleEdit(caregiver.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-primary hover:border-primary/30 transition-all"
                                  title="Edit Provider"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete provider"
                                  onClick={() => handleDelete(caregiver.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-emergency hover:border-emergency/30 transition-all"
                                  title="Delete Provider"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredCaregivers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center">
                        <p className="text-xs font-bold text-slate-500">No providers found</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {searchTerm ? `No results match "${searchTerm}".` : showTrash ? 'Trash bin is empty.' : 'Click "Add Caregiver" to register a provider.'}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={currentPage} totalItems={filteredCaregivers.length} onPageChange={setCurrentPage} />
          </>
        )}
      </div>
    </div>
  );
}

function NotificationManager({ showConfirm, showAlert, onShowUndoToast }: { showConfirm: any, showAlert: any, onShowUndoToast?: (message: string, undo: () => void) => void }) {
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
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [touched, setTouched] = useState<{ title?: boolean; message?: boolean }>({});
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const insertLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) return;
    const safeUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const ta = document.getElementById('broadcast-message') as HTMLTextAreaElement | null;
    const start = ta?.selectionStart ?? formData.message.length;
    const end = ta?.selectionEnd ?? formData.message.length;
    const selected = formData.message.substring(start, end);
    const replacement = `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${selected || 'Learn more'}</a>`;
    const newText = formData.message.substring(0, start) + replacement + formData.message.substring(end);
    setFormData(prev => ({ ...prev, message: newText }));
    setLinkUrl('');
    setShowLinkInput(false);
  };

  const fetchNotifications = async (trashedOverride?: boolean) => {
    const isTrashed = trashedOverride !== undefined ? trashedOverride : showTrash;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/notifications${isTrashed ? '?trashed=true' : ''}`);
      if (res.status === 401) {
        handleAdminUnauthorized();
        return;
      }
      const json = await res.json();
      if (json.status === 'success') setNotifications(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedIds([]);
    fetchNotifications(showTrash);
  }, [showTrash]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.message.trim()) {
      setTouched({ title: true, message: true });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const json = await res.json();
      if (json.status === 'success') {
        showAlert('Success', 'Broadcast sent.', 'success');
        setIsAdding(false);
        setFormData({ title: '', message: '', type: 'info', targetType: 'all', expiresAt: '' });
        setTouched({});
        setShowLinkInput(false);
        setLinkUrl('');
        fetchNotifications();
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to send broadcast.', 'danger');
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

  const restoreBroadcastIds = async (ids: number[]): Promise<number> => {
    try {
      const failedCount = await countFailedRequests(
        ids.map(id => fetch(`/api/admin/notifications/${id}/restore`, { method: 'POST' }))
      );
      setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
      await fetchNotifications();
      return failedCount;
    } catch (e) {
      console.error(e);
      await fetchNotifications();
      showAlert('Error', 'Failed to restore broadcast.', 'danger');
      return ids.length;
    }
  };

  const handleRestore = async (id: number) => {
    const failedCount = await restoreBroadcastIds([id]);
    if (failedCount > 0) {
      showAlert('Error', 'Failed to restore broadcast.', 'danger');
    } else {
      showAlert('Restored', 'Broadcast restored from trash.', 'success');
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const count = selectedIds.length;
      const failedCount = await restoreBroadcastIds(selectedIds);
      if (failedCount > 0) {
        showAlert('Error', `${failedCount} of ${count} broadcasts failed to restore.`, 'danger');
      } else {
        showAlert('Restored', `${count} broadcast${count > 1 ? 's' : ''} restored from trash.`, 'success');
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    const target = notifications.find(n => n.id === id);
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Delete Permanently' : 'Move to Trash',
      isPermanent
        ? 'Permanently delete this broadcast? This cannot be undone.'
        : 'Move this broadcast to trash? You can restore it anytime.',
      async () => {
        try {
          const res = await fetch(`/api/admin/notifications/${id}${isPermanent ? '?permanent=true' : ''}`, { method: 'DELETE' });
          const json = await res.json().catch(() => null);
          if (res.ok && json?.status === 'success') {
            setSelectedIds(prev => prev.filter(item => item !== id));
            await fetchNotifications();
            if (!isPermanent && target && onShowUndoToast) {
              onShowUndoToast(`"${target.title}" moved to trash.`, () => restoreBroadcastIds([id]));
            }
          } else {
            showAlert('Error', json?.message || 'Failed to delete broadcast.', 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Failed to delete broadcast.', 'danger');
        }
      }
    );
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredNotifications.length && filteredNotifications.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredNotifications.map(n => n.id));
    }
  };

  const handleExportNotifications = () => {
    const rows = filteredNotifications.map(n => ({
      'Title': n.title,
      'Type': n.type,
      'Target': n.target_type ?? n.targetType ?? '',
      'Status': n.is_active ? 'Active' : 'Inactive',
      'Expires At': n.expires_at ?? n.expiresAt ?? '',
      'Created At': n.created_at ?? ''
    }));
    if (rows.length === 0) {
      showAlert('Warning', 'Nothing to export.', 'info');
      return;
    }
    exportRowsToExcel('notifications-export.xlsx', rows);
  };

  const filteredNotifications = notifications.filter(n => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      (n.title || '').toLowerCase().includes(search) ||
      (n.message || '').toLowerCase().includes(search) ||
      (n.type || '').toLowerCase().includes(search)
    );
  });

  const handleBulkState = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/admin/notifications/${id}/toggle`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isActive })
          })
        )
      );
      if (failedCount > 0) {
        await fetchNotifications();
        showAlert('Error', `${failedCount} of ${selectedIds.length} broadcasts failed to update.`, 'danger');
        return;
      }
      setNotifications(prev => prev.map(n => selectedIds.includes(n.id) ? { ...n, is_active: isActive ? 1 : 0 } : n));
      showAlert('Updated', `${selectedIds.length} broadcast${selectedIds.length > 1 ? 's' : ''} ${isActive ? 'activated' : 'deactivated'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchNotifications();
      showAlert('Error', 'Failed to update selected broadcasts.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const targets = notifications.filter(n => selectedIds.includes(n.id));
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Delete Permanently' : 'Move Selected to Trash',
      isPermanent
        ? `Permanently delete ${targets.length} selected broadcast${targets.length > 1 ? 's' : ''}? This cannot be undone.`
        : `Move ${targets.length} selected broadcast${targets.length > 1 ? 's' : ''} to trash?`,
      async () => {
        setBulkBusy(true);
        try {
          const failedCount = await countFailedRequests(
            targets.map(t => fetch(`/api/admin/notifications/${t.id}${isPermanent ? '?permanent=true' : ''}`, { method: 'DELETE' }))
          );
          setSelectedIds([]);
          await fetchNotifications();
          if (failedCount > 0) {
            showAlert('Error', `${failedCount} of ${targets.length} broadcasts failed to delete.`, 'danger');
          } else if (!isPermanent && onShowUndoToast) {
            const targetIds = targets.map(t => t.id);
            onShowUndoToast(`${targets.length} broadcast${targets.length > 1 ? 's' : ''} moved to trash.`, () => restoreBroadcastIds(targetIds));
          }
        } catch (e) {
          console.error(e);
          await fetchNotifications();
          showAlert('Error', 'Failed to delete selected broadcasts.', 'danger');
        } finally {
          setBulkBusy(false);
        }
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Global Notifications</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Send and manage announcements and alerts for users.</p>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding(!isAdding)}
          className={cn(
            "flex items-center gap-1.5 px-4 h-9 rounded-xl font-bold text-xs shadow-xs transition-all active:scale-95 self-start sm:self-auto",
            isAdding ? "bg-white border border-slate-200 text-slate-600" : "bg-primary text-white"
          )}
        >
          {isAdding ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {isAdding ? 'Close' : 'New Broadcast'}
        </button>
      </div>

      {isAdding && (
        <form onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden animate-in zoom-in-95 duration-200">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Bell className="w-3.5 h-3.5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900">New Broadcast Message</h3>
                <p className="text-[11px] text-slate-500">Compose a notification and verify how users will see it.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsAdding(false);
                setTouched({});
                setShowLinkInput(false);
              }}
              aria-label="Close broadcast composer"
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Composer */}
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-600">
                    Title <span className="text-emergency">*</span>
                  </label>
                  <span className="text-[10px] text-slate-400">{formData.title.length}/80</span>
                </div>
                <input
                  type="text"
                  maxLength={80}
                  value={formData.title}
                  onBlur={() => setTouched(prev => ({ ...prev, title: true }))}
                  onChange={e => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Scheduled Maintenance Tonight"
                  className={cn(
                    "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                    touched.title && !formData.title.trim()
                      ? "border-emergency/60 focus:border-emergency"
                      : "border-slate-200 focus:border-primary"
                  )}
                />
                {touched.title && !formData.title.trim() && (
                  <p className="text-[11px] font-medium text-emergency">Title is required.</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-600">Notification Type</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'info', label: 'Info', icon: Info, active: 'bg-primary/10 border-primary/40 text-primary' },
                    { id: 'alert', label: 'Alert', icon: AlertTriangle, active: 'bg-emergency/10 border-emergency/40 text-emergency' },
                    { id: 'promotion', label: 'Promotion', icon: Zap, active: 'bg-amber-50 border-amber-300 text-amber-700' },
                    { id: 'system', label: 'System', icon: ShieldCheck, active: 'bg-slate-900 border-slate-900 text-white' }
                  ].map(item => {
                    const Icon = item.icon;
                    const isSelected = formData.type === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, type: item.id })}
                        className={cn(
                          "h-9 px-3 border rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1.5",
                          isSelected ? item.active : "bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700"
                        )}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-600">
                    Message <span className="text-emergency">*</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowLinkInput(prev => !prev)}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors",
                        showLinkInput ? "bg-primary/10 text-primary" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                      )}
                      title="Insert Hyperlink"
                    >
                      <Link2 className="w-3 h-3" />
                      Link
                    </button>
                    <SmartAIAssistant
                      currentText={formData.message}
                      onApply={(text) => setFormData({ ...formData, message: text })}
                      contextPrompt="Write a clear, concise push notification or broadcast message."
                    />
                  </div>
                </div>

                {showLinkInput && (
                  <div className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl animate-in fade-in duration-150">
                    <input
                      type="url"
                      value={linkUrl}
                      onChange={e => setLinkUrl(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          insertLink();
                        }
                      }}
                      placeholder="https://example.com"
                      className="flex-1 h-8 bg-white border border-slate-200 rounded-lg px-2.5 text-xs text-slate-700 focus:outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={insertLink}
                      className="h-8 px-3 bg-primary text-white rounded-lg text-[11px] font-bold hover:brightness-110"
                    >
                      Insert
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowLinkInput(false); setLinkUrl(''); }}
                      className="h-8 px-2 text-slate-400 hover:text-slate-600 text-[11px] font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <textarea
                  id="broadcast-message"
                  value={formData.message}
                  onBlur={() => setTouched(prev => ({ ...prev, message: true }))}
                  onChange={e => setFormData({ ...formData, message: e.target.value })}
                  rows={3}
                  placeholder="Write a concise update for your users..."
                  className={cn(
                    "w-full bg-slate-50 border rounded-xl p-3 text-xs font-medium text-slate-700 focus:outline-none focus:bg-white resize-none transition-colors",
                    touched.message && !formData.message.trim()
                      ? "border-emergency/60 focus:border-emergency"
                      : "border-slate-200 focus:border-primary"
                  )}
                />
                {touched.message && !formData.message.trim() && (
                  <p className="text-[11px] font-medium text-emergency">Message is required.</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-600">Audience</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'beneficiary', label: 'Beneficiaries' },
                      { id: 'caregiver', label: 'Caregivers' }
                    ].map(aud => (
                      <button
                        key={aud.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, targetType: aud.id })}
                        className={cn(
                          "h-10 border rounded-xl text-[11px] font-bold transition-all px-2 truncate",
                          formData.targetType === aud.id
                            ? "bg-primary/10 border-primary/40 text-primary"
                            : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"
                        )}
                      >
                        {aud.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-600">Expires At (Optional)</label>
                  <DateTimePicker
                    value={formData.expiresAt}
                    onChange={val => setFormData({ ...formData, expiresAt: val })}
                    placeholder="Select expiration"
                    aria-label="Broadcast expiration date and time"
                  />
                </div>
              </div>
            </div>

            {/* Right: Live Preview */}
            <div className="lg:col-span-5 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-slate-400" />
                  Live Preview
                </span>
                <span className="text-[10px] font-semibold text-slate-400">
                  {formData.targetType === 'all' ? 'All Users' : formData.targetType === 'beneficiary' ? 'Beneficiaries' : 'Caregivers'}
                </span>
              </div>

              <div className={cn(
                "p-4 rounded-xl border bg-white shadow-xs relative overflow-hidden transition-colors",
                formData.type === 'alert' ? "border-emergency/25" :
                  formData.type === 'promotion' ? "border-amber-200" :
                    formData.type === 'system' ? "border-slate-300" :
                      "border-primary/20"
              )}>
                <div className={cn(
                  "absolute top-0 left-0 w-1 h-full",
                  formData.type === 'alert' ? "bg-emergency" :
                    formData.type === 'promotion' ? "bg-amber-400" :
                      formData.type === 'system' ? "bg-slate-700" :
                        "bg-primary"
                )} />
                <div className="flex items-start gap-3 pl-1">
                  <div className={cn(
                    "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border",
                    formData.type === 'alert' ? "bg-emergency/10 border-emergency/20 text-emergency" :
                      formData.type === 'promotion' ? "bg-amber-50 border-amber-200 text-amber-600" :
                        formData.type === 'system' ? "bg-slate-100 border-slate-200 text-slate-700" :
                          "bg-primary/10 border-primary/20 text-primary"
                  )}>
                    {formData.type === 'alert' ? <AlertTriangle className="w-4 h-4" /> :
                      formData.type === 'promotion' ? <Zap className="w-4 h-4" /> :
                        formData.type === 'system' ? <ShieldCheck className="w-4 h-4" /> :
                          <Info className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-slate-900 text-xs truncate">
                        {formData.title.trim() || 'Broadcast Title'}
                      </h4>
                      <span className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-full capitalize shrink-0",
                        formData.type === 'alert' ? "bg-emergency/10 text-emergency" :
                          formData.type === 'promotion' ? "bg-amber-100 text-amber-700" :
                            formData.type === 'system' ? "bg-slate-100 text-slate-700" :
                              "bg-primary/10 text-primary"
                      )}>
                        {formData.type}
                      </span>
                    </div>
                    <div
                      className="text-[11px] font-medium text-slate-600 mt-1 leading-relaxed break-words [&_a]:text-primary [&_a]:underline hover:[&_a]:opacity-80"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(formData.message.trim() || 'Your broadcast message will appear here...') }}
                    />
                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-[10px] text-slate-400">
                      <span>Just now</span>
                      {formData.expiresAt && (
                        <span>Expires {new Date(formData.expiresAt).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/40 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsAdding(false);
                setTouched({});
                setShowLinkInput(false);
              }}
              className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 h-9 bg-primary text-white rounded-xl font-bold text-xs shadow-xs hover:brightness-110 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <RotateCcw className="w-3.5 h-3.5 animate-spin" /> : <Icons.Send className="w-3.5 h-3.5" />}
              {saving ? 'Sending...' : 'Send Broadcast'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/40">
          <div className="flex items-center gap-2">
            {showTrash ? <Trash2 className="w-4 h-4 text-emergency" /> : <History className="w-4 h-4 text-slate-400" />}
            <h3 className="text-xs font-bold text-slate-700">
              {showTrash ? 'Trash' : 'Broadcast History'} ({filteredNotifications.length})
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportNotifications}
              className="flex items-center gap-1.5 h-8 px-3 bg-white border border-slate-200 rounded-xl font-bold text-[11px] text-slate-600 hover:bg-slate-50 hover:text-primary transition-all"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={showTrash ? 'Search trash...' : 'Search broadcasts...'}
                aria-label="Search broadcasts"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="bg-white border border-slate-200 rounded-full py-1.5 pl-9 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all w-full sm:w-52"
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
            <button
              type="button"
              onClick={() => setShowTrash(!showTrash)}
              className={cn(
                "px-3 h-8 rounded-xl border text-[11px] font-bold transition-all flex items-center gap-1.5",
                showTrash ? "bg-emergency/10 border-emergency/25 text-emergency" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{showTrash ? 'View Active' : 'View Trash'}</span>
            </button>
            <Tooltip content="Refresh broadcasts">
              <button
                type="button"
                aria-label="Refresh notifications"
                onClick={() => fetchNotifications()}
                className="p-2 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              </button>
            </Tooltip>
          </div>
        </div>

        {selectedIds.length > 1 && (
          <div className="px-5 py-2.5 border-b border-primary/15 bg-primary/5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
            <span className="text-xs font-bold text-primary">
              {selectedIds.length} broadcasts selected
            </span>
            <div className="flex items-center gap-2">
              {showTrash ? (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkRestore}
                  className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Selected
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkState(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkState(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Power className="w-3.5 h-3.5" />
                    Deactivate
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkDelete}
                className="h-8 px-3 rounded-lg bg-emergency text-white text-[11px] font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {showTrash ? 'Delete Permanently' : 'Move to Trash'}
              </button>
              <Tooltip content="Clear selection">
                <button
                  type="button"
                  aria-label="Clear selection"
                  onClick={() => setSelectedIds([])}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
          </div>
        )}

        {viewMode === 'cards' ? (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredNotifications.length > 0 ? filteredNotifications.map((n) => {
              const isSelected = selectedIds.includes(n.id);
              return (
                <div
                  key={n.id}
                  className={cn(
                    "p-4 rounded-2xl border bg-white transition-all flex flex-col justify-between gap-3",
                    isSelected ? "border-primary bg-primary/[0.02] ring-1 ring-primary/20" : "border-slate-200/80 hover:border-primary/30"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox
                      checked={isSelected}
                      onChange={() => toggleSelect(n.id)}
                      aria-label={`Select ${n.title}`}
                      className="mt-1"
                    />
                    <div className={cn(
                      "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border",
                      n.type === 'alert' ? "bg-emergency/10 border-emergency/20 text-emergency" :
                        n.type === 'promotion' ? "bg-amber-100 border-amber-200 text-amber-600" :
                          "bg-primary/10 border-primary/20 text-primary"
                    )}>
                      {n.type === 'alert' ? <AlertTriangle className="w-4 h-4" /> : <Info className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-slate-900 text-xs truncate">{n.title}</h4>
                        <Badge variant="neutral" className="text-[10px] font-bold shrink-0">{n.target_type}</Badge>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                        {String(n.message || '').replace(/<[^>]*>/g, '')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                    <span className="text-[10px] text-slate-400 font-medium">Sent: {formatDate(n.created_at)}</span>
                    <div className="flex items-center gap-1.5">
                      {showTrash ? (
                        <>
                          <Tooltip content="Restore broadcast">
                            <button
                              type="button"
                              aria-label={`Restore ${n.title}`}
                              onClick={() => handleRestore(n.id)}
                              className="p-1.5 bg-slate-50 text-success rounded-lg hover:bg-success/10 transition-all"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                          <Tooltip content="Delete permanently">
                            <button
                              type="button"
                              aria-label={`Permanently delete ${n.title}`}
                              onClick={() => handleDelete(n.id)}
                              className="p-1.5 bg-slate-50 text-emergency rounded-lg hover:bg-emergency/10 transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        </>
                      ) : (
                        <>
                          <Tooltip content={n.is_active ? 'Active — click to deactivate' : 'Inactive — click to activate'}>
                            <VerifySwitch
                              checked={!!n.is_active}
                              onChange={() => toggleNotification(n.id, n.is_active)}
                              label={n.is_active ? 'Active' : 'Inactive'}
                              title={n.is_active ? 'Deactivate' : 'Activate'}
                              color="primary"
                            />
                          </Tooltip>
                          <Tooltip content="Move to trash">
                            <button
                              type="button"
                              aria-label={`Move ${n.title} to trash`}
                              onClick={() => handleDelete(n.id)}
                              className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            }) : (
              <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                {showTrash ? 'Trash is empty.' : 'No broadcasts sent yet.'}
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="text-left border-b border-slate-100 bg-slate-50/50">
                  <th className="pl-5 pr-2 py-2.5 w-10">
                    <Checkbox
                      checked={filteredNotifications.length > 0 && selectedIds.length === filteredNotifications.length}
                      indeterminate={selectedIds.length > 0 && selectedIds.length < filteredNotifications.length}
                      onChange={toggleSelectAll}
                      aria-label="Select all broadcasts"
                    />
                  </th>
                  <th className="px-3 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Message</th>
                  <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Target</th>
                  <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Dates</th>
                  <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredNotifications.length > 0 ? filteredNotifications.map((n) => {
                  const isSelected = selectedIds.includes(n.id);
                  return (
                    <tr key={n.id} className={cn("transition-colors group", isSelected ? "bg-primary/[0.03]" : "hover:bg-slate-50/70")}>
                      <td className="pl-5 pr-2 py-3">
                        <Checkbox
                          checked={isSelected}
                          onChange={() => toggleSelect(n.id)}
                          aria-label={`Select ${n.title}`}
                        />
                      </td>
                      <td className="px-3 py-3 max-w-sm">
                        <div className="flex gap-3">
                          <div className={cn(
                            "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border",
                            n.type === 'alert' ? "bg-emergency/10 border-emergency/20 text-emergency" :
                              n.type === 'promotion' ? "bg-amber-100 border-amber-200 text-amber-600" :
                                "bg-primary/10 border-primary/20 text-primary"
                          )}>
                            {n.type === 'alert' ? <AlertTriangle className="w-4 h-4" /> : <Info className="w-4 h-4" />}
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900 text-xs">{n.title}</h4>
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                              {String(n.message || '').replace(/<[^>]*>/g, '')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral" className="text-[10px] font-bold">{n.target_type}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[11px] text-slate-500 space-y-0.5">
                          <p>Sent: {formatDate(n.created_at)}</p>
                          {n.expires_at && <p className="text-emergency">Expires: {formatDate(n.expires_at)}</p>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {showTrash ? (
                          <Badge variant="emergency" className="text-[10px] font-bold">Trashed</Badge>
                        ) : (
                          <Tooltip content={n.is_active ? 'Active — click to deactivate' : 'Inactive — click to activate'}>
                            <VerifySwitch
                              checked={!!n.is_active}
                              onChange={() => toggleNotification(n.id, n.is_active)}
                              label={n.is_active ? 'Active' : 'Inactive'}
                              title={n.is_active ? 'Deactivate' : 'Activate'}
                              color="primary"
                            />
                          </Tooltip>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {showTrash ? (
                            <>
                              <Tooltip content="Restore broadcast" side="left">
                                <button
                                  type="button"
                                  aria-label={`Restore ${n.title}`}
                                  onClick={() => handleRestore(n.id)}
                                  className="p-1.5 bg-slate-50 text-success rounded-lg hover:bg-success/10 transition-all"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip content="Delete permanently" side="left">
                                <button
                                  type="button"
                                  aria-label={`Permanently delete ${n.title}`}
                                  onClick={() => handleDelete(n.id)}
                                  className="p-1.5 bg-slate-50 text-emergency rounded-lg hover:bg-emergency/10 transition-all"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                            </>
                          ) : (
                            <Tooltip content="Move to trash" side="left">
                              <button
                                type="button"
                                aria-label={`Move ${n.title} to trash`}
                                onClick={() => handleDelete(n.id)}
                                className="p-1.5 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </Tooltip>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400 text-xs">
                      {showTrash ? 'Trash is empty.' : 'No broadcasts sent yet.'}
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

function BeneficiaryManager({ showConfirm, showAlert, triggerEmail, onRefreshStats, onShowUndoToast }: {
  showConfirm: any,
  showAlert: any,
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>,
  onRefreshStats?: () => void,
  onShowUndoToast?: (message: string, undo: () => void) => void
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
    whatsapp: '',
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
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validateField = (field: string, value: any) => {
    const val = String(value ?? '').trim();
    let error = '';
    if (field === 'salutation_id' && !val) error = 'Salutation is required';
    else if (field === 'first_name' && !val) error = 'First name is required';
    else if (field === 'last_name' && !val) error = 'Last name is required';
    else if (field === 'gender' && !val) error = 'Gender is required';
    else if (field === 'mobile') {
      if (!val) error = 'Mobile number is required';
      else if (!/^\d{10}$/.test(val)) error = 'Enter a valid 10-digit mobile number';
    } else if (field === 'whatsapp' && val && !/^\d{10}$/.test(val)) {
      error = 'Enter a valid 10-digit WhatsApp number';
    } else if (field === 'email' && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      error = 'Enter a valid email address';
    } else if (field === 'dob' && !val) error = 'Date of birth is required';
    else if (field === 'blood_group_id' && !val) error = 'Blood group is required';
    else if (field === 'pincode') {
      if (!val) error = 'PIN code is required';
      else if (!/^\d{6}$/.test(val)) error = 'Enter a valid 6-digit PIN code';
    } else if (field === 'address' && !val) error = 'Residential address is required';

    setFieldErrors(prev => {
      if (!error) {
        const { [field]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [field]: error };
    });
    return !error;
  };

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors(prev => {
        const { [field]: _, ...rest } = prev;
        return rest;
      });
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [beneficiariesRes, salutationsRes, bloodGroupsRes] = await Promise.all([
        fetch(`/api/beneficiaries${showTrash ? '?trashed=true' : ''}`),
        fetch('/api/salutations'),
        fetch('/api/blood-groups')
      ]);
      if (beneficiariesRes.status === 401 || salutationsRes.status === 401 || bloodGroupsRes.status === 401) {
        handleAdminUnauthorized();
        return;
      }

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
    setSelectedIds([]);
    fetchData();
  }, [showTrash]);

  // Live-preview sidebar: total bookings for the beneficiary being edited
  const [previewBookings, setPreviewBookings] = useState<number | null>(null);
  useEffect(() => {
    if (!editingId) { setPreviewBookings(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/bookings?beneficiary_id=${editingId}`);
        const json = await res.json();
        if (!cancelled && json.status === 'success' && Array.isArray(json.data)) setPreviewBookings(json.data.length);
      } catch { /* preview stat is non-critical */ }
    })();
    return () => { cancelled = true; };
  }, [editingId]);

  // Preview modal: total bookings for the beneficiary being previewed
  const [previewItemBookings, setPreviewItemBookings] = useState<number | null>(null);
  useEffect(() => {
    if (!previewItem) { setPreviewItemBookings(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/bookings?beneficiary_id=${previewItem.id}`);
        const json = await res.json();
        if (!cancelled && json.status === 'success' && Array.isArray(json.data)) setPreviewItemBookings(json.data.length);
      } catch { /* preview stat is non-critical */ }
    })();
    return () => { cancelled = true; };
  }, [previewItem]);

  const salutationName = salutations.find(s => String(s.id) === String(formData.salutation_id))?.name || '';
  const previewName = [salutationName, formData.first_name, formData.last_name].filter(Boolean).join(' ');
  const bloodGroupName = bloodGroups.find(bg => String(bg.id) === String(formData.blood_group_id))?.name || '';
  const previewAge = (() => {
    if (!formData.dob) return null;
    const d = new Date(formData.dob);
    if (isNaN(d.getTime())) return null;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / 31557600000));
  })();

  const handlePincodeChange = async (pincode: string) => {
    const cleanPin = pincode.replace(/\D/g, '').substring(0, 6);
    setFormData(prev => ({ ...prev, pincode: cleanPin }));
    if (cleanPin.length === 6) {
      try {
        const res = await fetch(`/api/pincodes/${cleanPin}`);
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
      whatsapp: '',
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

  const handleExportBeneficiaries = () => {
    const rows = filteredItems.map(b => ({
      'Name': [b.salutation_name, b.first_name, b.last_name].filter(Boolean).join(' '),
      'Mobile': b.mobile || '',
      'Email': b.email || '',
      'Beneficiary ID': b.id ? `B-${String(b.id).padStart(4, '0')}` : '',
      'Status': b.is_active ? 'Active' : 'Archived',
      'Verified': b.is_verified ? 'Verified' : 'Pending'
    }));
    if (rows.length === 0) {
      showAlert('Warning', 'Nothing to export.', 'info');
      return;
    }
    exportRowsToExcel('beneficiaries-export.xlsx', rows);
  };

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
        showAlert('Updated', `Beneficiary ${currentStatus ? 'unverified' : 'verified'}.`, 'success');
      } else {
        setItems(prev => prev.map(item => item.id === id ? { ...item, is_verified: currentStatus } : item));
      }
    } catch (e) {
      console.error(e);
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_verified: currentStatus } : item));
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleSelectAllBeneficiaries = (list: any[]) => {
    const visibleIds = list.map(b => b.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  };

  const handleBulkVerify = async (isVerified: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/beneficiaries/${id}/verify`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_verified: isVerified ? 1 : 0 })
          })
        )
      );
      if (failedCount > 0) {
        await fetchData();
        showAlert('Error', `${failedCount} of ${selectedIds.length} beneficiaries failed to update.`, 'danger');
        return;
      }
      setItems(prev => prev.map(b => selectedIds.includes(b.id) ? { ...b, is_verified: isVerified ? 1 : 0 } : b));
      onRefreshStats?.();
      showAlert('Updated', `${selectedIds.length} beneficiaries ${isVerified ? 'verified' : 'unverified'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchData();
      showAlert('Error', 'Failed to update selected beneficiaries.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkStatus = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/beneficiaries/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: isActive ? 1 : 0 })
          })
        )
      );
      if (failedCount > 0) {
        await fetchData();
        showAlert('Error', `${failedCount} of ${selectedIds.length} beneficiaries failed to update.`, 'danger');
        return;
      }
      setItems(prev => prev.map(b => selectedIds.includes(b.id) ? { ...b, is_active: isActive ? 1 : 0 } : b));
      onRefreshStats?.();
      showAlert('Updated', `${selectedIds.length} beneficiaries ${isActive ? 'activated' : 'deactivated'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchData();
      showAlert('Error', 'Failed to update selected beneficiaries.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const count = selectedIds.length;
      const failedCount = await countFailedRequests(
        selectedIds.map(id => fetch(`/api/beneficiaries/${id}/restore`, { method: 'POST' }))
      );
      setSelectedIds([]);
      await fetchData();
      onRefreshStats?.();
      if (failedCount > 0) {
        showAlert('Error', `${failedCount} of ${count} beneficiaries failed to restore.`, 'danger');
      } else {
        showAlert('Restored', `${count} beneficiaries restored from trash.`, 'success');
      }
    } catch (e) {
      console.error(e);
      await fetchData();
      showAlert('Error', 'Failed to restore selected beneficiaries.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const targetIds = [...selectedIds];
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Delete Permanently?' : 'Move Selected to Trash?',
      isPermanent
        ? `Permanently delete ${targetIds.length} selected beneficiaries? This cannot be undone.`
        : `Move ${targetIds.length} selected beneficiaries to trash?`,
      async () => {
        setBulkBusy(true);
        try {
          const failedCount = await countFailedRequests(
            targetIds.map(id =>
              fetch(isPermanent ? `/api/beneficiaries/${id}/permanent` : `/api/beneficiaries/${id}`, { method: 'DELETE' })
            )
          );
          setSelectedIds([]);
          await fetchData();
          onRefreshStats?.();
          if (failedCount > 0) {
            showAlert('Error', `${failedCount} of ${targetIds.length} beneficiaries failed to delete.`, 'danger');
          } else if (isPermanent) {
            showAlert('Deleted', `${targetIds.length} beneficiaries permanently deleted.`, 'success');
          } else if (onShowUndoToast) {
            onShowUndoToast(`${targetIds.length} beneficiaries moved to trash.`, async () => {
              const failedRestores = await countFailedRequests(targetIds.map(id => fetch(`/api/beneficiaries/${id}/restore`, { method: 'POST' })));
              fetchData();
              onRefreshStats?.();
              if (failedRestores > 0) {
                showAlert('Error', `${failedRestores} of ${targetIds.length} beneficiaries failed to restore.`, 'danger');
              }
            });
          }
        } catch (e) {
          console.error(e);
          await fetchData();
          showAlert('Error', 'Failed to delete selected beneficiaries.', 'danger');
        } finally {
          setBulkBusy(false);
        }
      }
    );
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
            if (onShowUndoToast) {
              onShowUndoToast('Beneficiary moved to trash.', async () => {
                await fetch(`/api/beneficiaries/${id}/restore`, { method: 'POST' });
                fetchData();
                onRefreshStats?.();
              });
            } else {
              showAlert('Success', 'Beneficiary moved to trash.', 'success');
            }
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
      'Delete Permanently?',
      'This will permanently delete this beneficiary. This cannot be undone.',
      async () => {
        try {
          const response = await fetch(`/api/beneficiaries/${id}/permanent`, { method: 'DELETE' });
          const result = await response.json();
          if (result.status === 'success') {
            fetchData();
            showAlert('Deleted', 'Beneficiary permanently deleted.', 'success');
          } else {
            showAlert('Error', 'Delete failed: ' + (result.message || 'Access denied'), 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Network error.', 'danger');
        }
      }
    );
  };

  const startEdit = (item: any) => {
    setFieldErrors({});
    setEditingId(item.id);
    let dobValue = '';
    if (item.dob) {
      const parsedDob = new Date(item.dob);
      if (!isNaN(parsedDob.getTime())) {
        dobValue = parsedDob.toISOString().split('T')[0];
      }
    }
    setFormData({
      salutation_id: item.salutation_id || '',
      first_name: item.first_name || '',
      last_name: item.last_name || '',
      gender: item.gender || '',
      mobile: item.mobile || '',
      whatsapp: item.whatsapp || '',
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      {previewItem && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setPreviewItem(null)} />
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="h-2 bg-primary" />
            <div className="max-h-[calc(90vh-0.5rem)] overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black uppercase tracking-widest text-primary">Live Preview</p>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => setPreviewItem(null)}
                  className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-col items-center">
                <div className="w-28 h-28 rounded-3xl bg-slate-50 border border-slate-200 shadow-md overflow-hidden flex items-center justify-center">
                  {previewItem.profile_photo ? (
                    <img src={previewItem.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <UserCircle className="w-12 h-12 text-slate-300" />
                  )}
                </div>
              </div>

              <div className="text-center">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {[previewItem.salutation_name, previewItem.first_name, previewItem.last_name].filter(Boolean).join(' ')}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Beneficiary · ID #B-{String(previewItem.id).padStart(4, '0')}</p>
              </div>

              <div className="flex flex-wrap justify-center gap-1.5">
                <span className={cn('px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide', previewItem.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-500')}>
                  {previewItem.is_active ? 'Active' : 'Archived'}
                </span>
                {previewItem.blood_group_name && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-slate-100 text-slate-800">
                    <Droplets className="w-3 h-3 text-emergency" /> {previewItem.blood_group_name}
                  </span>
                )}
                {(() => {
                  const d = previewItem.dob ? new Date(previewItem.dob) : null;
                  if (!d || isNaN(d.getTime())) return null;
                  const age = Math.max(0, Math.floor((Date.now() - d.getTime()) / 31557600000));
                  return <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-700">{age} years</span>;
                })()}
              </div>

              <div className="border-t border-slate-100" />

              <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                <PvTile icon={<Smartphone className="w-3.5 h-3.5" />} label="Mobile">
                  {previewItem.mobile ? `+91 ${previewItem.mobile}` : <span className="text-slate-400 font-normal">Not set</span>}
                </PvTile>
                <PvTile icon={<WhatsAppIcon className="w-3.5 h-3.5 text-success" />} label="WhatsApp">
                  {previewItem.whatsapp ? (
                    <span className="text-success">+91 {previewItem.whatsapp}</span>
                  ) : (
                    <span className="text-slate-400 font-normal">Not set</span>
                  )}
                </PvTile>
                <PvTile className="col-span-2" icon={<Mail className="w-3.5 h-3.5" />} label="Email">
                  {previewItem.email || <span className="text-slate-400 font-normal">Not set</span>}
                </PvTile>
                <PvTile icon={<Calendar className="w-3.5 h-3.5" />} label="Birth Date">
                  {previewItem.dob ? formatDate(previewItem.dob) : <span className="text-slate-400 font-normal">Not set</span>}
                </PvTile>
                {previewItem.blood_group_name && (
                  <PvTile icon={<Droplets className="w-3.5 h-3.5 text-emergency" />} label="Blood Group">
                    {previewItem.blood_group_name}
                  </PvTile>
                )}
                <PvTile className="col-span-2" icon={<MapPin className="w-3.5 h-3.5" />} label="Address">
                  {previewItem.address || <span className="text-slate-400 font-normal">Not set</span>}
                  {(previewItem.city || previewItem.district || previewItem.pincode) && (
                    <p className="text-[10px] font-normal text-slate-400">
                      {[previewItem.city, previewItem.district, previewItem.pincode].filter(Boolean).join(', ')}
                    </p>
                  )}
                </PvTile>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="flex items-start gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0">
                    <CalendarCheck className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Total Bookings</p>
                    <p className="text-base font-black text-slate-900 leading-tight">{previewItemBookings ?? '—'}</p>
                  </div>
                </div>
                <div className="flex items-end gap-1 pb-0.5">
                  <span className="w-1.5 h-3 rounded-sm bg-blue-200" />
                  <span className="w-1.5 h-4 rounded-sm bg-blue-300" />
                  <span className="w-1.5 h-5 rounded-sm bg-primary" />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="w-full h-10 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-slate-800 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Beneficiaries</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Manage registered beneficiaries and their health profiles.</p>
        </div>
        <button
          type="button"
          onClick={() => { if (isAdding) resetForm(); setFieldErrors({}); setIsAdding(!isAdding); setEditingId(null); }}
          className={cn(
            "flex items-center gap-1.5 px-4 h-9 rounded-xl font-bold text-xs shadow-xs transition-all active:scale-95 self-start sm:self-auto",
            isAdding ? "bg-white border border-slate-200 text-slate-600" : "bg-primary text-white"
          )}
        >
          {isAdding ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {isAdding ? 'Close Form' : 'Add Beneficiary'}
        </button>
      </div>

      {isAdding && (
        <div ref={formRef} className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs">
          {cropperConfig.show && cropperConfig.image && (
            <ImageCropperModal
              image={cropperConfig.image}
              onCropComplete={handleCropComplete}
              onCancel={() => setCropperConfig({ show: false, image: null })}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 border-b border-slate-100 pb-3.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <span className="w-2 h-2 bg-primary rounded-full" />
              {editingId ? 'Edit Beneficiary' : 'New Beneficiary'}
            </h3>
            <div className="flex items-center gap-3">
              <VerifySwitch
                checked={!!formData.is_active}
                onChange={() => setFormData({ ...formData, is_active: formData.is_active ? 0 : 1 })}
                label={formData.is_active ? 'Active' : 'Archived'}
                color="primary"
              />
              <Tooltip content="Close form">
                <button
                  type="button"
                  aria-label="Close beneficiary form"
                  onClick={() => { setIsAdding(false); setEditingId(null); resetForm(); setFieldErrors({}); }}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row items-start gap-6">
            {/* Live Preview Sidebar (Idea B) */}
            <aside className="w-full lg:w-[264px] shrink-0 rounded-2xl border border-blue-100 bg-gradient-to-b from-sky-50 to-blue-50/50 p-4 space-y-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary">Live Preview</p>

              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  <div className="w-24 h-24 rounded-3xl bg-white border border-blue-100 shadow-sm overflow-hidden flex items-center justify-center">
                    {formData.profile_photo ? (
                      <img src={formData.profile_photo} alt="Profile preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <UserCircle className="w-10 h-10 text-slate-300" />
                    )}
                  </div>
                  <Tooltip content={formData.profile_photo ? 'Change photo' : 'Upload photo'}>
                    <label className="absolute -bottom-1 -right-1 w-7 h-7 bg-primary text-white rounded-xl flex items-center justify-center shadow-sm cursor-pointer hover:scale-105 transition-transform">
                      <Pencil className="w-3 h-3" />
                      <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                    </label>
                  </Tooltip>
                </div>
                {formData.profile_photo ? (
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, profile_photo: '' })}
                    className="mt-2 text-[10px] font-semibold text-emergency hover:underline"
                  >
                    Remove photo
                  </button>
                ) : (
                  <p className="mt-2 text-[10px] text-slate-400">Photo is optional</p>
                )}
              </div>

              <div className="text-center">
                <p className="text-sm font-bold text-slate-900 truncate">{previewName || 'New Beneficiary'}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {editingId ? `Beneficiary · ID #B-${String(editingId).padStart(4, '0')}` : 'New record — not saved yet'}
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-1.5">
                <span className={cn('px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide', formData.is_active ? 'bg-success/15 text-success' : 'bg-slate-200 text-slate-500')}>
                  {formData.is_active ? 'Active' : 'Archived'}
                </span>
                {bloodGroupName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-slate-100 text-slate-800">
                    <Droplets className="w-3 h-3 text-emergency" /> {bloodGroupName}
                  </span>
                )}
                {previewAge !== null && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-warning/15 text-warning">{previewAge} years</span>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Mobile</p>
                  <p className={cn('text-[11px] font-semibold truncate', formData.mobile ? 'text-slate-700' : 'text-slate-400 font-normal')}>
                    {formData.mobile ? `+91 ${formData.mobile}` : 'Mobile not set'}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">WhatsApp</p>
                  <p className={cn('text-[11px] font-semibold truncate', formData.whatsapp ? 'text-success' : 'text-slate-400 font-normal')}>
                    {formData.whatsapp ? `+91 ${formData.whatsapp}` : 'WhatsApp not set'}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Email</p>
                  <p className={cn('text-[11px] font-semibold truncate', formData.email ? 'text-slate-700' : 'text-slate-400 font-normal')}>
                    {formData.email || 'Email not set'}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-blue-100 px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Address</p>
                  <p className={cn('text-[11px] font-semibold truncate', formData.address ? 'text-slate-700' : 'text-slate-400 font-normal')}>
                    {formData.address || 'Address not set'}
                  </p>
                  {(formData.city || formData.district || formData.pincode) && (
                    <p className="text-[10px] text-slate-400 truncate">
                      {[formData.city, formData.district, formData.pincode].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>
              </div>

              {editingId !== null && (
                <div className="rounded-xl bg-white border border-blue-100 px-3 py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Total Bookings</p>
                    <p className="text-lg font-black text-slate-900 leading-tight">{previewBookings ?? '—'}</p>
                  </div>
                  <CalendarCheck className="w-5 h-5 text-primary/40" />
                </div>
              )}
            </aside>

            <form onSubmit={handleSubmit} className="flex-1 min-w-0 w-full space-y-5">
              {/* Section 1: Personal Details */}
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-primary text-white text-[11px] font-black flex items-center justify-center shrink-0">1</span>
                <h4 className="text-[13px] font-bold text-slate-900">Personal Details</h4>
                <span className="flex-1 h-px bg-slate-100" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Title <span className="text-emergency">*</span></label>
                  <select
                    required
                    value={formData.salutation_id || ''}
                    onChange={e => { setFormData({ ...formData, salutation_id: e.target.value }); clearFieldError('salutation_id'); }}
                    onBlur={e => validateField('salutation_id', e.target.value)}
                    aria-invalid={!!fieldErrors.salutation_id}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl px-2.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.salutation_id ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  >
                    <option value="">Select</option>
                    {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  {fieldErrors.salutation_id && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.salutation_id}</p>}
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">First Name <span className="text-emergency">*</span></label>
                  <input
                    type="text" required value={formData.first_name || ''}
                    onChange={e => { setFormData({ ...formData, first_name: e.target.value }); clearFieldError('first_name'); }}
                    onBlur={e => validateField('first_name', e.target.value)}
                    aria-invalid={!!fieldErrors.first_name}
                    placeholder="First name"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.first_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.first_name && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.first_name}</p>}
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Last Name <span className="text-emergency">*</span></label>
                  <input
                    type="text" required value={formData.last_name || ''}
                    onChange={e => { setFormData({ ...formData, last_name: e.target.value }); clearFieldError('last_name'); }}
                    onBlur={e => validateField('last_name', e.target.value)}
                    aria-invalid={!!fieldErrors.last_name}
                    placeholder="Last name"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.last_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.last_name && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.last_name}</p>}
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Gender <span className="text-emergency">*</span></label>
                  <select
                    required
                    value={formData.gender || ''}
                    onChange={e => { setFormData({ ...formData, gender: e.target.value }); clearFieldError('gender'); }}
                    onBlur={e => validateField('gender', e.target.value)}
                    aria-invalid={!!fieldErrors.gender}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.gender ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  >
                    <option value="">Select Gender...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                  {fieldErrors.gender && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.gender}</p>}
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Date of Birth <span className="text-emergency">*</span></label>
                  <DatePicker
                    value={formData.dob || ''}
                    onChange={val => { setFormData({ ...formData, dob: val }); clearFieldError('dob'); validateField('dob', val); }}
                    onBlur={() => validateField('dob', formData.dob)}
                    error={!!fieldErrors.dob}
                    aria-invalid={!!fieldErrors.dob}
                    placeholder="Select birth date"
                  />
                  {fieldErrors.dob && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.dob}</p>}
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Blood Group <span className="text-emergency">*</span></label>
                  <div className="relative">
                    <Droplets className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-primary/60" />
                    <select
                      required
                      value={formData.blood_group_id || ''}
                      onChange={e => { setFormData({ ...formData, blood_group_id: e.target.value }); clearFieldError('blood_group_id'); }}
                      onBlur={e => validateField('blood_group_id', e.target.value)}
                      aria-invalid={!!fieldErrors.blood_group_id}
                      className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.blood_group_id ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                    >
                      <option value="">Select...</option>
                      {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                    </select>
                  </div>
                  {fieldErrors.blood_group_id && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.blood_group_id}</p>}
                </div>
              </div>

              {/* Section 2: Contact Details */}
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-primary text-white text-[11px] font-black flex items-center justify-center shrink-0">2</span>
                <h4 className="text-[13px] font-bold text-slate-900">Contact Details</h4>
                <span className="flex-1 h-px bg-slate-100" />
              </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Contact Mobile <span className="text-emergency">*</span></label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                    <span className="text-xs font-bold text-slate-500">+91</span>
                  </div>
                  <input
                    type="tel" required
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.mobile || ''}
                    onChange={e => { const v = e.target.value.replace(/\D/g, '').substring(0, 10); setFormData({ ...formData, mobile: v }); clearFieldError('mobile'); }}
                    onBlur={e => validateField('mobile', e.target.value)}
                    aria-invalid={!!fieldErrors.mobile}
                    placeholder="10 digit mobile"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-13 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.mobile ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.mobile && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.mobile}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">WhatsApp No</label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                    <span className="text-xs font-bold text-success">+91</span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10}
                    value={formData.whatsapp || ''}
                    onChange={e => { const v = e.target.value.replace(/\D/g, '').substring(0, 10); setFormData({ ...formData, whatsapp: v }); clearFieldError('whatsapp'); }}
                    onBlur={e => validateField('whatsapp', e.target.value)}
                    aria-invalid={!!fieldErrors.whatsapp}
                    placeholder="10 digit WhatsApp"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-13 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.whatsapp ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.whatsapp && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.whatsapp}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="email" value={formData.email || ''}
                    pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                    onChange={e => { setFormData({ ...formData, email: e.target.value }); clearFieldError('email'); }}
                    onBlur={e => validateField('email', e.target.value)}
                    aria-invalid={!!fieldErrors.email}
                    placeholder="Email address"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.email ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.email && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.email}</p>}
              </div>
            </div>

            {/* Section 3: Address */}
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-lg bg-primary text-white text-[11px] font-black flex items-center justify-center shrink-0">3</span>
              <h4 className="text-[13px] font-bold text-slate-900">Address</h4>
              <span className="flex-1 h-px bg-slate-100" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Area Pincode <span className="text-emergency">*</span></label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text" required maxLength={6} minLength={6} pattern="\d{6}" value={formData.pincode || ''}
                    onChange={e => { handlePincodeChange(e.target.value); clearFieldError('pincode'); }}
                    onBlur={e => validateField('pincode', e.target.value)}
                    aria-invalid={!!fieldErrors.pincode}
                    placeholder="6-digit PIN"
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 tracking-wider", fieldErrors.pincode ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.pincode && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.pincode}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">City</label>
                <input
                  type="text" value={formData.city || ''}
                  readOnly
                  onChange={e => setFormData({ ...formData, city: e.target.value })}
                  placeholder="Autofilled"
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">District</label>
                <input
                  type="text" value={formData.district || ''}
                  readOnly
                  onChange={e => setFormData({ ...formData, district: e.target.value })}
                  placeholder="Autofilled"
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">State / Province</label>
                <input
                  type="text" value={formData.state || ''}
                  readOnly
                  onChange={e => setFormData({ ...formData, state: e.target.value })}
                  placeholder="Autofilled"
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="col-span-2 sm:col-span-4 space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Residential Address <span className="text-emergency">*</span></label>
                <textarea
                  required value={formData.address || ''}
                  onChange={e => { setFormData({ ...formData, address: e.target.value }); clearFieldError('address'); }}
                  onBlur={e => validateField('address', e.target.value)}
                  aria-invalid={!!fieldErrors.address}
                  placeholder="Flat No, Building Name, Landmark, Street"
                  rows={2}
                  className={cn("w-full bg-slate-50 border rounded-xl p-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 resize-none", fieldErrors.address ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                />
                {fieldErrors.address && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.address}</p>}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            {(() => {
              const unmet: string[] = [];
              if (!String(formData.salutation_id ?? '').trim()) unmet.push('title');
              if (!String(formData.first_name ?? '').trim()) unmet.push('first name');
              if (!String(formData.last_name ?? '').trim()) unmet.push('last name');
              if (!String(formData.gender ?? '').trim()) unmet.push('gender');
              if (!String(formData.dob ?? '').trim()) unmet.push('date of birth');
              if (!String(formData.blood_group_id ?? '').trim()) unmet.push('blood group');
              if (String(formData.mobile ?? '').length !== 10) unmet.push('mobile');
              if (String(formData.pincode ?? '').length !== 6) unmet.push('pincode');
              if (!String(formData.address ?? '').trim()) unmet.push('address');
              const ready = unmet.length === 0;
              return (
                <div className={cn('flex items-center gap-2.5 rounded-xl px-3 py-2 border', ready ? 'bg-success/5 border-success/20' : 'bg-slate-50 border-slate-200')}>
                  {ready ? (
                    <>
                      <span className="w-7 h-7 rounded-full bg-success flex items-center justify-center shrink-0">
                        <CheckCircle className="w-4 h-4 text-white" />
                      </span>
                      <div>
                        <p className="text-[11px] font-bold text-slate-800">All required fields complete</p>
                        <p className="text-[10px] text-slate-500">Ready to save changes</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="w-7 h-7 rounded-full bg-slate-200 text-slate-600 text-[11px] font-black flex items-center justify-center shrink-0">{unmet.length}</span>
                      <div>
                        <p className="text-[11px] font-bold text-slate-800">{unmet.length} required field{unmet.length > 1 ? 's' : ''} remaining</p>
                        <p className="text-[10px] text-slate-500">Missing: {unmet.join(', ')}</p>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => { setIsAdding(false); setEditingId(null); resetForm(); setFieldErrors({}); }}
                className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 h-9 bg-primary text-white rounded-xl font-bold text-xs shadow-xs hover:brightness-110 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
              >
                {editingId ? <Pencil className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                {editingId ? 'Update Beneficiary' : 'Save Beneficiary'}
              </button>
            </div>
            </div>
          </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50/40 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-primary">
              {filteredItems.length} {showTrash ? 'Archived' : 'Beneficiaries'}
            </span>
            <button
              type="button"
              onClick={() => { setShowTrash(!showTrash); setCurrentPage(1); }}
              className={cn(
                "h-8 px-3 rounded-lg flex items-center gap-1.5 transition-all font-bold text-[11px] border",
                showTrash
                  ? "bg-emergency/10 text-emergency border-emergency/20"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
              )}
            >
              {showTrash ? <UserCheck className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
              {showTrash ? 'View Active' : 'View Trash'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
            <div className="relative flex-1 sm:flex-initial">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                placeholder={showTrash ? "Search trash..." : "Search name/mobile..."}
                aria-label="Search beneficiaries"
                value={searchTerm}
                onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                className="bg-white border border-slate-200 rounded-full py-1.5 pl-9 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all w-full sm:w-56"
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => { setSearchTerm(''); setCurrentPage(1); }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleExportBeneficiaries}
              className="flex items-center gap-1.5 h-8 px-3 bg-white border border-slate-200 rounded-xl font-bold text-[11px] text-slate-600 hover:bg-slate-50 hover:text-primary transition-all"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <Tooltip content="Refresh beneficiaries">
              <button
                type="button"
                aria-label="Refresh beneficiaries"
                onClick={fetchData}
                className="p-2 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              </button>
            </Tooltip>
          </div>
        </div>

        {selectedIds.length > 1 && (
          <div className="px-5 py-2.5 border-b border-primary/15 bg-primary/5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
            <span className="text-xs font-bold text-primary">{selectedIds.length} beneficiaries selected</span>
            <div className="flex flex-wrap items-center gap-2">
              {showTrash ? (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkRestore}
                  className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Selected
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkVerify(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-[11px] font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkVerify(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-amber-200 text-amber-700 text-[11px] font-bold hover:bg-amber-50 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    Unverify
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkStatus(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-primary/30 text-primary text-[11px] font-bold hover:bg-primary/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkStatus(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Power className="w-3.5 h-3.5" />
                    Deactivate
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkDelete}
                className="h-8 px-3 rounded-lg bg-emergency text-white text-[11px] font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {showTrash ? 'Delete Permanently' : 'Move to Trash'}
              </button>
              <Tooltip content="Clear selection">
                <button type="button" aria-label="Clear selection" onClick={() => setSelectedIds([])} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
          </div>
        )}

        {loading ? (
          <div className="p-5 space-y-2.5">
            {Array(5).fill(0).map((_, i) => (
              <div key={i} className="h-12 bg-slate-50 rounded-xl animate-pulse flex items-center px-4 gap-3">
                <div className="w-8 h-8 bg-slate-200 rounded-full" />
                <div className="flex-1 h-3 bg-slate-200 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : viewMode === 'cards' ? (
          <>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).map((item) => {
                const isSelected = selectedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "p-4 rounded-2xl border bg-white transition-all flex flex-col justify-between gap-3.5",
                      isSelected ? "border-primary bg-primary/[0.02] ring-1 ring-primary/20" : "border-slate-200/80 hover:border-primary/30 hover:shadow-sm"
                    )}
                  >
                    {/* Header: Checkbox + Avatar + Name/Contact + Status */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.first_name} ${item.last_name}`} />
                        <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-400 overflow-hidden shrink-0">
                          {item.profile_photo ? (
                            <img src={item.profile_photo} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <UserCircle className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-900 text-sm truncate">
                            {item.salutation_name && <span className="text-primary text-xs mr-1">{item.salutation_name}</span>}
                            {item.first_name} {item.last_name}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                            <a
                              href={`tel:${item.mobile}`}
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 hover:text-primary transition-colors"
                            >
                              <Phone className="w-3 h-3 text-primary shrink-0" />
                              <span>{item.mobile}</span>
                            </a>
                            {item.whatsapp && (
                              <a
                                href={`https://wa.me/91${String(item.whatsapp).replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-[11px] font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                <span>{item.whatsapp}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className={cn(
                        "text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0",
                        item.is_verified ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700"
                      )}>
                        {item.is_verified ? 'Verified' : 'Pending'}
                      </span>
                    </div>

                    {/* Metadata Chips */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="h-6 inline-flex items-center gap-1 font-bold text-[11px] text-slate-700 bg-slate-100 px-2.5 rounded-lg">
                        <Droplets className="w-3 h-3 text-emergency shrink-0" />
                        <span>{item.blood_group_name || 'N/A'}</span>
                      </span>
                      <span className="h-6 inline-flex items-center gap-1 font-semibold text-[11px] text-slate-600 bg-slate-100/80 px-2.5 rounded-lg">
                        <Calendar className="w-3 h-3 text-primary shrink-0" />
                        <span>{item.dob ? formatDate(item.dob) : 'Unset'}</span>
                      </span>
                      {item.city && (
                        <span className="h-6 inline-flex items-center gap-1 font-semibold text-[11px] text-slate-600 bg-slate-100/80 px-2.5 rounded-lg max-w-[140px]">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate capitalize">{item.city.toLowerCase()}</span>
                        </span>
                      )}
                      {item.last_seen && new Date(item.last_seen).getTime() > Date.now() - 5 * 60000 && (
                        <span className="h-6 inline-flex items-center gap-1 px-2 bg-success/10 rounded-lg text-[10px] font-bold text-success">
                          <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                          Online
                        </span>
                      )}
                    </div>

                    {/* Footer: Switches + Icon Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <VerifySwitch
                          checked={!!item.is_verified}
                          onChange={() => handleToggleVerified(item.id, item.is_verified)}
                          label="Verify"
                          title={item.is_verified ? "Revoke Verification" : "Verify Identity"}
                        />
                        <VerifySwitch
                          checked={!!item.is_active}
                          onChange={() => handleToggleStatus(item.id, item.is_active)}
                          label="Active"
                          color="primary"
                          title={item.is_active ? "Set as Hidden" : "Set as Visible"}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        {showTrash ? (
                          <>
                            <Tooltip content="Restore beneficiary">
                              <button type="button" aria-label="Restore beneficiary" onClick={() => handleBeneficiaryRestore(item.id)} className="w-8 h-8 flex items-center justify-center border border-slate-200 rounded-xl text-success hover:bg-success/5 transition-colors"><RotateCcw className="w-3.5 h-3.5" /></button>
                            </Tooltip>
                            <Tooltip content="Delete permanently">
                              <button type="button" aria-label="Permanently delete beneficiary" onClick={() => handlePermanentDelete(item.id)} className="w-8 h-8 flex items-center justify-center border border-slate-200 rounded-xl text-slate-500 hover:text-emergency hover:bg-emergency/5 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                            </Tooltip>
                          </>
                        ) : (
                          <>
                            <Tooltip content="Preview details">
                              <button type="button" aria-label="Preview beneficiary" onClick={() => setPreviewItem(item)} className="w-8 h-8 flex items-center justify-center border border-slate-200 rounded-xl text-slate-500 hover:text-primary hover:bg-primary/5 transition-colors"><Eye className="w-3.5 h-3.5" /></button>
                            </Tooltip>
                            <Tooltip content="Edit beneficiary">
                              <button type="button" aria-label="Edit beneficiary" onClick={() => startEdit(item)} className="w-8 h-8 flex items-center justify-center border border-slate-200 rounded-xl text-slate-500 hover:text-primary hover:bg-primary/5 transition-colors"><Pencil className="w-3.5 h-3.5" /></button>
                            </Tooltip>
                            <Tooltip content="Move to trash">
                              <button type="button" aria-label="Delete beneficiary" onClick={() => handleBeneficiaryDelete(item.id)} className="w-8 h-8 flex items-center justify-center border border-slate-200 rounded-xl text-slate-500 hover:text-emergency hover:bg-emergency/5 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                            </Tooltip>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredItems.length === 0 && (
                <div className="col-span-full py-12 text-center text-xs font-bold text-slate-500">
                  {searchTerm ? 'No matching beneficiaries' : 'No beneficiaries found'}
                </div>
              )}
            </div>
            <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
          </>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-left border-b border-slate-100 bg-slate-50/50">
                    <th className="pl-5 pr-2 py-2.5 w-10">
                      <Checkbox
                        checked={filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).length > 0 && filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).every(b => selectedIds.includes(b.id))}
                        indeterminate={filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).some(b => selectedIds.includes(b.id)) && !filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).every(b => selectedIds.includes(b.id))}
                        onChange={() => toggleSelectAllBeneficiaries(filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE))}
                        aria-label="Select all beneficiaries on page"
                      />
                    </th>
                    <th className="px-3 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Beneficiary</th>
                    <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Contact</th>
                    <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Vitals</th>
                    <th className="px-4 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-5 py-2.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE).map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <tr key={item.id} className={cn("group transition-colors", isSelected ? "bg-primary/[0.03]" : "hover:bg-slate-50/70")}>
                        <td className="pl-5 pr-2 py-3">
                          <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.first_name} ${item.last_name}`} />
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 overflow-hidden shrink-0">
                              {item.profile_photo ? (
                                <img src={item.profile_photo} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <UserCircle className="w-5 h-5" />
                              )}
                            </div>
                            <div>
                              <h4 className="font-bold text-slate-900 text-sm leading-tight">
                                {item.salutation_name && <span className="text-primary text-xs mr-1">{item.salutation_name}</span>}
                                {item.first_name} {item.last_name}
                              </h4>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[10px] font-semibold text-slate-400">#{item.id.toString().padStart(6, '0')}</span>
                                {showTrash && item.deleted_at && (
                                  <span className="text-[10px] font-bold text-emergency bg-emergency/10 px-1.5 py-0.5 rounded">
                                    Deleted: {formatDate(item.deleted_at)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1 text-left">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <a href={`tel:${item.mobile}`} className="text-xs font-bold text-slate-800 hover:text-primary inline-flex items-center gap-1.5">
                                <Phone className="w-3 h-3 text-primary shrink-0" />
                                {item.mobile}
                              </a>
                              {item.whatsapp && (
                                <a
                                  href={`https://wa.me/91${String(item.whatsapp).replace(/\D/g, '')}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-[11px] font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                  {item.whatsapp}
                                </a>
                              )}
                            </div>
                            {item.email && (
                              <a href={`mailto:${item.email}`} className="text-[11px] text-slate-500 hover:text-slate-800 truncate max-w-[180px] inline-flex items-center gap-1.5">
                                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                {item.email}
                              </a>
                            )}
                            {(item.city || item.address) && (
                              <a
                                href={`https://maps.google.com/?q=${encodeURIComponent([item.address, item.city, item.district, item.state, item.pincode].filter(Boolean).join(', '))}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] text-slate-400 hover:text-slate-700 truncate max-w-[200px] inline-flex items-center gap-1"
                              >
                                <MapPin className="w-3 h-3 shrink-0" />
                                {[item.city, item.pincode].filter(Boolean).join(' - ') || item.address}
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5">
                              <Droplets className="w-3.5 h-3.5 text-emergency" />
                              <span className="text-xs font-bold text-slate-800">{item.blood_group_name || 'N/A'}</span>
                            </div>
                            <span className="text-[11px] text-slate-500">DOB: {item.dob ? formatDate(item.dob) : 'Unset'}</span>
                            {item.last_seen && new Date(item.last_seen).getTime() > Date.now() - 5 * 60000 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-success">
                                <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                                Online
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-left">
                          <div className="flex flex-col gap-1.5 items-start">
                            <VerifySwitch
                              checked={!!item.is_verified}
                              onChange={() => handleToggleVerified(item.id, item.is_verified)}
                              label="Verified"
                              title={item.is_verified ? "Revoke Verification" : "Verify Identity"}
                            />
                            <VerifySwitch
                              checked={!!item.is_active}
                              onChange={() => handleToggleStatus(item.id, item.is_active)}
                              label="Active"
                              color="primary"
                              title={item.is_active ? "Set as Hidden" : "Set as Visible"}
                            />
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {showTrash ? (
                              <>
                                <button
                                  type="button"
                                  aria-label="Restore beneficiary"
                                  onClick={() => handleBeneficiaryRestore(item.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-success hover:border-success/30 transition-all"
                                  title="Restore Beneficiary"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Permanently delete beneficiary"
                                  onClick={() => handlePermanentDelete(item.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-emergency hover:border-emergency/30 transition-all"
                                  title="Delete Permanently"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label="Preview beneficiary"
                                  onClick={() => setPreviewItem(item)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-primary hover:border-primary/30 transition-all"
                                  title="Preview"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Edit beneficiary"
                                  onClick={() => startEdit(item)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-primary hover:border-primary/30 transition-all"
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete beneficiary"
                                  onClick={() => handleBeneficiaryDelete(item.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-emergency hover:border-emergency/30 transition-all"
                                  title="Move to Trash"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <p className="text-xs font-bold text-slate-500">{searchTerm ? 'No matching beneficiaries' : 'No beneficiaries found'}</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
          </>
        )}
      </div>
    </div>
  );
}

const AVAIL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const AVAIL_DAY_NAMES: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const AVAIL_PRESETS: { label: string; days: string[] }[] = [
  { label: 'Mon-Fri', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
  { label: 'Mon-Sat', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
  { label: 'Every Day', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
];

const availTimeToMinutes = (t?: string): number | null => {
  if (!t) return null;
  const parts = String(t).split(':').map(Number);
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  return parts[0] * 60 + parts[1];
};

// Returns indices of slots that are zero-length, duplicate, or overlap another slot on the same day
const findSlotConflicts = (slots: any[]): Set<number> => {
  const bad = new Set<number>();
  const list = slots || [];
  for (let i = 0; i < list.length; i++) {
    const s1 = availTimeToMinutes(list[i]?.start);
    const e1 = availTimeToMinutes(list[i]?.end);
    if (s1 === null || e1 === null || s1 >= e1) { bad.add(i); continue; }
    for (let j = i + 1; j < list.length; j++) {
      const s2 = availTimeToMinutes(list[j]?.start);
      const e2 = availTimeToMinutes(list[j]?.end);
      if (s2 === null || e2 === null || s2 >= e2) { bad.add(j); continue; }
      if (s1 < e2 && s2 < e1) { bad.add(i); bad.add(j); }
    }
  }
  return bad;
};

const weeklyHasConflict = (weekly: any): boolean => {
  if (!weekly) return false;
  return Object.values(weekly).some((w: any) => Number(w?.is247) !== 1 && findSlotConflicts(w?.slots).size > 0);
};

const availabilityHasConflict = (list: any[]): boolean =>
  (list || []).some(a => weeklyHasConflict(a?.weekly));

// Default for "Add Time Slot": starts right after the latest existing end so it never conflicts
const nextFreeSlot = (slots: any[]): { start: string; end: string } => {
  const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  if (!slots || slots.length === 0) return { start: '09:00', end: '17:00' };
  const maxEnd = slots.reduce((acc: number, s: any) => Math.max(acc, availTimeToMinutes(s?.end) ?? 0), 0);
  if (maxEnd <= 0 || maxEnd >= 22 * 60) {
    // Day is full late — try the gap before the earliest slot instead
    const minStart = slots.reduce((acc: number, s: any) => Math.min(acc, availTimeToMinutes(s?.start) ?? 24 * 60), 24 * 60);
    if (minStart >= 120) return { start: '00:00', end: fmt(minStart) };
    return { start: '09:00', end: '17:00' };
  }
  return { start: fmt(maxEnd), end: fmt(Math.min(maxEnd + 120, 23 * 60)) };
};

function parseAvailWeekdays(raw: any): string[] {
  let days: any = raw;
  if (typeof days === 'string') {
    try {
      const parsed = JSON.parse(days);
      days = Array.isArray(parsed) ? parsed : days.split(',');
    } catch {
      days = days.split(',');
    }
  }
  if (!Array.isArray(days)) return [];
  return days
    .map((d: any) => {
      const key = String(d).trim().slice(0, 3).toLowerCase();
      return AVAIL_DAYS.find(x => x.toLowerCase() === key) || '';
    })
    .filter(Boolean);
}

function parseAvailSlots(raw: any): { start: string; end: string }[] {
  let arr: any = raw;
  if (typeof arr === 'string') {
    try {
      arr = JSON.parse(arr);
    } catch {
      arr = arr.split(',');
    }
  }
  if (!Array.isArray(arr)) return [];
  const to24 = (h: string, mm: string, ap?: string) => {
    let n = parseInt(h, 10) % 24;
    if (ap) {
      const upper = ap.toUpperCase();
      if (upper === 'PM' && n !== 12) n += 12;
      if (upper === 'AM' && n === 12) n = 0;
    }
    return `${String(n).padStart(2, '0')}:${mm}`;
  };
  const fromRange = (s: any): { start: string; end: string } | null => {
    if (s && typeof s === 'object' && s.start && s.end) return { start: String(s.start), end: String(s.end) };
    const m = String(s || '').match(/(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\s*[-–]\s*(\d{1,2}):(\d{2})\s*([AaPp][Mm])?/);
    if (!m) return null;
    return { start: to24(m[1], m[2], m[3]), end: to24(m[4], m[5], m[6]) };
  };
  const out: { start: string; end: string }[] = [];
  for (const ts of arr) {
    // Legacy grouped shape: { day: 'Monday', slots: ['09:00-13:00', ...] }
    if (ts && typeof ts === 'object' && ts.day && Array.isArray(ts.slots)) {
      for (const s of ts.slots) {
        const parsed = fromRange(s);
        if (parsed) out.push(parsed);
      }
      continue;
    }
    const parsed = fromRange(ts);
    if (parsed) out.push(parsed);
  }
  return out;
}

// Groups saved availability rows (legacy shared-days rows or one-row-per-day
// records) into one card per service location with a per-day weekly schedule.
function groupAvailabilityForEdit(rows: any[]): any[] {
  const groups: any[] = [];
  const byKey: Record<string, any> = {};
  for (const avail of rows || []) {
    const key = JSON.stringify([avail.pincode || '', avail.address || '', avail.city || '', avail.district || '', avail.state || '', avail.latitude ?? '', avail.longitude ?? '']);
    let g = byKey[key];
    if (!g) {
      g = { ...avail, weekly: {} };
      byKey[key] = g;
      groups.push(g);
    }
    for (const f of ['booking_phone', 'booking_whatsapp', 'booking_form_url', 'special_attraction', 'booking_condition']) {
      if (!g[f] && avail[f]) g[f] = avail[f];
    }
    const days = parseAvailWeekdays(avail.weekdays);
    const slots = parseAvailSlots(avail.time_slots);
    const is247 = Number(avail.is_24_7) === 1;
    for (const day of days) {
      g.weekly[day] = { is247, slots };
    }
  }
  return groups;
}

// Expands per-location weekly schedules into the canonical one-row-per-day
// availability shape. Rows without a weekly map pass through untouched.
function flattenAvailabilityForSave(rows: any[]): any[] {
  const out: any[] = [];
  for (const row of rows || []) {
    if (!row.weekly || Object.keys(row.weekly).length === 0) {
      out.push(row);
      continue;
    }
    const loc = { ...row };
    delete loc.weekly;
    delete loc.id;
    delete loc.location_id;
    delete loc.weekdays;
    delete loc.time_slots;
    delete loc.is_24_7;
    for (const day of AVAIL_DAYS) {
      const w = row.weekly[day];
      if (!w) continue;
      out.push({ ...loc, weekdays: [day], time_slots: w.is247 ? [] : (w.slots || []), is_24_7: w.is247 ? 1 : 0 });
    }
  }
  return out;
}

// Admin-only analytics: WhatsApp booking sends, WhatsApp chat opens and phone
// call dials recorded from public caregiver profiles.
function ContactAnalyticsManager() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Tabs: Recent Events first, Per Caregiver second
  const [activeTab, setActiveTab] = useState<'recent' | 'caregivers'>('recent');
  // 50 records per page: server-side for recent events, client-side for per-caregiver
  const RECENT_PAGE_SIZE = 50;
  const CG_PAGE_SIZE = 50;
  const [recentPage, setRecentPage] = useState(1);
  const [cgPage, setCgPage] = useState(1);
  // Recent Events filters (server-side, on demand)
  const [fEvent, setFEvent] = useState('');
  const [fCaregiverId, setFCaregiverId] = useState('');
  const [fFrom, setFFrom] = useState('');
  const [fTo, setFTo] = useState('');
  // Per Caregiver filters (client-side)
  const [cgSearch, setCgSearch] = useState('');
  const [cgType, setCgType] = useState('');

  useEffect(() => { load(); }, []);

  const summary = data?.summary || {};
  const totals: any[] = data?.totals || [];
  const recent: any[] = data?.recent || [];
  const recentTotal: number = data?.recent_total ?? recent.length;

  // Per Caregiver tab: client-side narrowing
  const cgTypeOptions = [...new Set(totals.map((t: any) => t.caregiver_type).filter(Boolean))];
  const filteredTotals = totals.filter((t: any) => {
    if (cgType && t.caregiver_type !== cgType) return false;
    if (cgSearch) {
      const q = cgSearch.toLowerCase();
      const name = String(t.caregiver_name || '').toLowerCase();
      if (!name.includes(q) && !String(t.caregiver_id).includes(cgSearch)) return false;
    }
    return true;
  });

  // Recent Events tab: on-demand server filters. Overrides let change handlers
  // fetch with the new value immediately, before React state settles.
  const loadRecent = (page: number, o?: { event?: string; caregiver?: string; from?: string; to?: string }) => {
    const ev = o?.event ?? fEvent;
    const cg = o?.caregiver ?? fCaregiverId;
    const fr = o?.from ?? fFrom;
    const to = o?.to ?? fTo;
    const p = new URLSearchParams();
    p.set('recent_page', String(page));
    p.set('recent_limit', String(RECENT_PAGE_SIZE));
    if (ev) p.set('event_type', ev);
    if (cg) p.set('filter_caregiver_id', cg);
    if (fr) p.set('from', fr);
    if (to) p.set('to', to);
    setLoading(true);
    setError('');
    fetch(`/api/admin/contact-analytics?${p.toString()}`)
      .then(r => r.json())
      .then(j => {
        if (j.status === 'success') setData(j.data);
        else setError(j.message || 'Failed to load contact analytics.');
      })
      .catch(() => setError('Failed to reach server API.'))
      .finally(() => setLoading(false));
  };

  const load = (page = 1) => loadRecent(page);

  const clearRecentFilters = () => {
    setFEvent('');
    setFCaregiverId('');
    setFFrom('');
    setFTo('');
    setRecentPage(1);
    loadRecent(1, { event: '', caregiver: '', from: '', to: '' });
  };

  const eventMeta: Record<string, { label: string; cls: string }> = {
    whatsapp_booking: { label: 'WhatsApp Booking', cls: 'bg-[#25D366]/10 text-[#128C7E]' },
    whatsapp_chat: { label: 'WhatsApp Chat', cls: 'bg-[#25D366]/10 text-[#128C7E]' },
    phone_call: { label: 'Phone Call', cls: 'bg-success/10 text-success' },
    impression: { label: 'Impression', cls: 'bg-primary/10 text-primary' },
    page_view: { label: 'Page View', cls: 'bg-indigo-500/10 text-indigo-600' },
    map_click: { label: 'Map Click', cls: 'bg-orange-500/10 text-orange-600' },
    booking_click: { label: 'Booking Click', cls: 'bg-blue-500/10 text-blue-600' },
  };

  // Short human-readable device label from the raw user-agent string
  const deviceLabel = (ua?: string | null) => {
    if (!ua) return '—';
    const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : null;
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iOS/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : null;
    return [browser, os].filter(Boolean).join(' · ') || ua.slice(0, 24);
  };

  // --- Column sorting ---
  const [cgSort, setCgSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'total_events', dir: 'desc' });
  const [evSort, setEvSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'created_at', dir: 'desc' });

  // Back to page 1 whenever the per-caregiver sort column changes
  useEffect(() => { setCgPage(1); }, [cgSort]);

  const toggleSort = (
    setter: (updater: { key: string; dir: 'asc' | 'desc' }) => void,
    current: { key: string; dir: 'asc' | 'desc' },
    key: string
  ) => {
    setter(current.key === key && current.dir === 'desc' ? { key, dir: 'asc' } : { key, dir: 'desc' });
  };

  const sortRows = (rows: any[], key: string, dir: 'asc' | 'desc') => {
    const mul = dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const rawA = a[key], rawB = b[key];
      const na = rawA === null || rawA === undefined || rawA === '' ? NaN : Number(rawA);
      const nb = rawB === null || rawB === undefined || rawB === '' ? NaN : Number(rawB);
      if (!isNaN(na) && !isNaN(nb)) return (na - nb) * mul;
      const sa = String(rawA ?? '').toLowerCase();
      const sb = String(rawB ?? '').toLowerCase();
      return sa.localeCompare(sb) * mul;
    });
  };

  const SortableTh = ({ label, sortKey, sort, onSort, right }: { label: string; sortKey: string; sort: { key: string; dir: 'asc' | 'desc' }; onSort: (k: string) => void; right?: boolean }) => (
    <th className={cn('px-4 py-2.5 font-bold', right && 'text-right')}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 hover:text-slate-800 transition-colors',
          sort.key === sortKey && 'text-primary'
        )}
      >
        {label}
        {sort.key === sortKey
          ? (sort.dir === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)
          : <Icons.ChevronsUpDown className="w-3 h-3 opacity-40" />}
      </button>
    </th>
  );

  const StatCard = ({ label, value, accent }: { label: string; value: any; accent: string }) => (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">{label}</p>
      <p className={cn('text-2xl font-black mt-1', accent)}>{value ?? 0}</p>
    </div>
  );

  // --- Analytics data cleaning ---
  const [showClean, setShowClean] = useState(false);
  const [cleanScope, setCleanScope] = useState<'all' | 'caregiver'>('all');
  const [cleanCaregiverId, setCleanCaregiverId] = useState('');
  const [cleanFrom, setCleanFrom] = useState('');
  const [cleanTo, setCleanTo] = useState('');
  const [cleanPreview, setCleanPreview] = useState<number | null>(null);
  const [cleanBusy, setCleanBusy] = useState(false);
  const [confirmClean, setConfirmClean] = useState(false);

  const cleanParams = () => {
    const p = new URLSearchParams();
    if (cleanScope === 'caregiver' && cleanCaregiverId) p.set('caregiver_id', cleanCaregiverId);
    if (cleanFrom) p.set('from', cleanFrom);
    if (cleanTo) p.set('to', cleanTo);
    return p.toString();
  };

  const previewClean = () => {
    setCleanBusy(true);
    fetch(`/api/admin/analytics?preview=1&${cleanParams()}`)
      .then(r => r.json())
      .then(j => setCleanPreview(j.status === 'success' ? j.matched : null))
      .catch(() => setCleanPreview(null))
      .finally(() => setCleanBusy(false));
  };

  const runClean = () => {
    setCleanBusy(true);
    fetch(`/api/admin/analytics?${cleanParams()}`, { method: 'DELETE' })
      .then(r => r.json())
      .then(j => {
        if (j.status === 'success') {
          setConfirmClean(false);
          setShowClean(false);
          setCleanPreview(null);
          load();
        }
      })
      .catch(() => { })
      .finally(() => setCleanBusy(false));
  };

  const resetClean = () => {
    setShowClean(false);
    setCleanScope('all');
    setCleanCaregiverId('');
    setCleanFrom('');
    setCleanTo('');
    setCleanPreview(null);
  };

  const scopeLabel = cleanScope === 'caregiver' && cleanCaregiverId
    ? (totals.find((t: any) => String(t.caregiver_id) === cleanCaregiverId)?.caregiver_name || `Caregiver #${cleanCaregiverId}`)
    : 'All caregivers';
  const rangeLabel = [cleanFrom, cleanTo].filter(Boolean).length
    ? `${cleanFrom || 'beginning'} → ${cleanTo || 'today'}`
    : 'all time';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-black text-slate-900">Contact Analytics</h2>
          <p className="text-xs text-slate-500 font-medium">
            Impressions, page views, booking/map clicks, WhatsApp sends and phone-call dials recorded from the public site.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => (showClean ? resetClean() : setShowClean(true))}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border',
              showClean ? 'bg-emergency text-white border-emergency' : 'bg-white text-emergency border-emergency/30 hover:bg-emergency/5'
            )}
          >
            <Trash2 className="w-3.5 h-3.5" /> {showClean ? 'Cancel Clean' : 'Clean Data'}
          </button>
          <button
            onClick={() => load(recentPage)}
            className="px-3.5 py-2 bg-primary/10 text-primary rounded-xl text-xs font-bold hover:bg-primary hover:text-white transition-all flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>
      {showClean && (
        <div className="bg-emergency/[0.03] border border-emergency/20 rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Clean Analytics Data</h3>
            <p className="text-[11px] text-slate-500 font-medium">Permanently deletes recorded events (impressions, views, clicks, WhatsApp/call logs). Bookings and ratings are not touched.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Scope</label>
              <select
                value={cleanScope}
                onChange={e => { setCleanScope(e.target.value as 'all' | 'caregiver'); setCleanPreview(null); }}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              >
                <option value="all">All caregivers (global)</option>
                <option value="caregiver">Specific caregiver</option>
              </select>
            </div>
            {cleanScope === 'caregiver' && (
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Caregiver</label>
                <select
                  value={cleanCaregiverId}
                  onChange={e => { setCleanCaregiverId(e.target.value); setCleanPreview(null); }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                >
                  <option value="">Select caregiver…</option>
                  {totals.map((t: any) => (
                    <option key={t.caregiver_id} value={t.caregiver_id}>{t.caregiver_name || `Caregiver #${t.caregiver_id}`}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">From (optional)</label>
              <input
                type="date"
                value={cleanFrom}
                max={cleanTo || undefined}
                onChange={e => { setCleanFrom(e.target.value); setCleanPreview(null); }}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">To (optional)</label>
              <input
                type="date"
                value={cleanTo}
                min={cleanFrom || undefined}
                onChange={e => { setCleanTo(e.target.value); setCleanPreview(null); }}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[11px] font-semibold text-slate-600">
              Target: <span className="font-bold text-slate-900">{scopeLabel}</span> · <span className="text-slate-500">{rangeLabel}</span>
              {cleanPreview !== null && <> · <span className="font-bold text-emergency">{cleanPreview.toLocaleString('en-IN')} event(s) will be deleted</span></>}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cleanBusy || (cleanScope === 'caregiver' && !cleanCaregiverId)}
                onClick={previewClean}
                className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                {cleanBusy && cleanPreview !== null ? 'Checking…' : 'Preview count'}
              </button>
              <button
                type="button"
                disabled={cleanBusy || (cleanScope === 'caregiver' && !cleanCaregiverId) || cleanPreview === null || cleanPreview === 0}
                onClick={() => setConfirmClean(true)}
                className="h-8 px-4 rounded-lg bg-emergency text-white text-[11px] font-bold hover:brightness-110 transition-all disabled:opacity-50"
              >
                Delete Events
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[...Array(5)].map((_, i) => <div key={i} className="h-24 bg-slate-100 rounded-2xl animate-pulse" />)}
        </div>
      ) : error ? (
        <div className="bg-emergency/5 border border-emergency/20 rounded-2xl p-6 text-xs font-semibold text-emergency">{error}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <StatCard label="Impressions" value={summary.impressions} accent="text-primary" />
            <StatCard label="Page Views" value={summary.page_views} accent="text-indigo-600" />
            <StatCard label="Booking Clicks" value={summary.booking_clicks} accent="text-blue-600" />
            <StatCard label="Map Clicks" value={summary.map_clicks} accent="text-orange-600" />
            <StatCard label="WhatsApp Bookings" value={summary.whatsapp_bookings} accent="text-[#128C7E]" />
            <StatCard label="WhatsApp Chats" value={summary.whatsapp_chats} accent="text-[#128C7E]" />
            <StatCard label="Phone Calls" value={summary.phone_calls} accent="text-success" />
            <StatCard label="Total Events" value={summary.total_events} accent="text-slate-900" />
            <StatCard label="Last 7 Days" value={summary.last_7_days} accent="text-slate-900" />
          </div>

          {/* Tabs: Recent Events first, Per Caregiver second */}
          <div className="flex items-center gap-1 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('recent')}
              className={cn(
                'px-4 py-2.5 text-xs font-bold transition-all border-b-2 -mb-px',
                activeTab === 'recent' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-800'
              )}
            >
              Recent Events
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('caregivers')}
              className={cn(
                'px-4 py-2.5 text-xs font-bold transition-all border-b-2 -mb-px',
                activeTab === 'caregivers' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-800'
              )}
            >
              Per Caregiver
            </button>
          </div>

          {activeTab === 'caregivers' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800">Per Caregiver</h3>
              <span className="text-[10px] font-semibold text-slate-400">{filteredTotals.length} of {totals.length} · Click a column to sort</span>
            </div>
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-slate-50/40">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search caregiver…"
                  value={cgSearch}
                  onChange={e => { setCgSearch(e.target.value); setCgPage(1); }}
                  className="bg-white border border-slate-200 rounded-lg py-1.5 pl-9 pr-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 w-52"
                />
              </div>
              <select
                value={cgType}
                onChange={e => { setCgType(e.target.value); setCgPage(1); }}
                className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              >
                <option value="">All types</option>
                {cgTypeOptions.map(tp => <option key={tp} value={tp}>{tp}</option>)}
              </select>
              {(cgSearch || cgType) && (
                <button
                  type="button"
                  onClick={() => { setCgSearch(''); setCgType(''); setCgPage(1); }}
                  className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-50 transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-left">
                    <SortableTh label="Caregiver" sortKey="caregiver_name" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} />
                    <SortableTh label="Type" sortKey="caregiver_type" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} />
                    <SortableTh label="Impr." sortKey="impressions" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="Views" sortKey="page_views" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="Booking Clicks" sortKey="booking_clicks" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="Booking Reqs" sortKey="booking_requests" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="Users Booked" sortKey="users_booked" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="Users Viewed" sortKey="users_viewed" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="Map Clicks" sortKey="map_clicks" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="WA Bookings" sortKey="whatsapp_bookings" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="WA Chats" sortKey="whatsapp_chats" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="Calls" sortKey="phone_calls" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} right />
                    <SortableTh label="First Event" sortKey="first_event_at" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} />
                    <SortableTh label="Last Event" sortKey="last_event_at" sort={cgSort} onSort={(k) => toggleSort(setCgSort, cgSort, k)} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTotals.length === 0 && (
                    <tr><td colSpan={14} className="px-4 py-6 text-center text-slate-400 font-semibold">{totals.length === 0 ? 'No analytics events recorded yet.' : 'No caregivers match the filters.'}</td></tr>
                  )}
                  {sortRows(filteredTotals, cgSort.key, cgSort.dir)
                    .slice((cgPage - 1) * CG_PAGE_SIZE, cgPage * CG_PAGE_SIZE)
                    .map((row: any) => (
                    <tr key={row.caregiver_id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-slate-800">
                        {row.caregiver_name || `Caregiver #${row.caregiver_id}`}
                        {row.is_active === 0 && <span className="ml-1.5 text-[10px] font-bold text-amber-600">(inactive)</span>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 font-semibold">{row.caregiver_type || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-primary">{row.impressions}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-indigo-600">{row.page_views}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-600">{row.booking_clicks}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-blue-600">{row.booking_requests}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-800">{row.users_booked}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-800">{row.users_viewed}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-orange-600">{row.map_clicks}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#128C7E]">{row.whatsapp_bookings}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#128C7E]">{row.whatsapp_chats}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-success">{row.phone_calls}</td>
                      <td className="px-4 py-2.5 text-slate-500 font-semibold whitespace-nowrap">
                        {row.first_event_at ? new Date(row.first_event_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 font-semibold whitespace-nowrap">
                        {row.last_event_at ? new Date(row.last_event_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={cgPage} totalItems={filteredTotals.length} onPageChange={setCgPage} pageSize={CG_PAGE_SIZE} />
          </div>
          )}

          {activeTab === 'recent' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800">Recent Events</h3>
              <span className="text-[10px] font-semibold text-slate-400">{recentTotal.toLocaleString('en-IN')} total · Click a column to sort</span>
            </div>
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-slate-50/40">
              <select
                value={fCaregiverId}
                onChange={e => { setFCaregiverId(e.target.value); setRecentPage(1); loadRecent(1, { caregiver: e.target.value }); }}
                className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              >
                <option value="">All caregivers</option>
                {totals.map((t: any) => (
                  <option key={t.caregiver_id} value={t.caregiver_id}>{t.caregiver_name || `Caregiver #${t.caregiver_id}`}</option>
                ))}
              </select>
              <select
                value={fEvent}
                onChange={e => { setFEvent(e.target.value); setRecentPage(1); loadRecent(1, { event: e.target.value }); }}
                className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              >
                <option value="">All event types</option>
                {Object.entries(eventMeta).map(([key, meta]: [string, any]) => (
                  <option key={key} value={key}>{meta.label}</option>
                ))}
              </select>
              <input
                type="date"
                value={fFrom}
                max={fTo || undefined}
                onChange={e => { setFFrom(e.target.value); setRecentPage(1); loadRecent(1, { from: e.target.value }); }}
                className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
              <span className="text-[10px] font-bold text-slate-400">to</span>
              <input
                type="date"
                value={fTo}
                min={fFrom || undefined}
                onChange={e => { setFTo(e.target.value); setRecentPage(1); loadRecent(1, { to: e.target.value }); }}
                className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
              {(fEvent || fCaregiverId || fFrom || fTo) && (
                <button
                  type="button"
                  onClick={clearRecentFilters}
                  className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-50 transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-left">
                    <SortableTh label="When" sortKey="created_at" sort={evSort} onSort={(k) => toggleSort(setEvSort, evSort, k)} />
                    <SortableTh label="Caregiver" sortKey="caregiver_name" sort={evSort} onSort={(k) => toggleSort(setEvSort, evSort, k)} />
                    <SortableTh label="Event" sortKey="event_type" sort={evSort} onSort={(k) => toggleSort(setEvSort, evSort, k)} />
                    <SortableTh label="Dialed / Target No." sortKey="phone_number" sort={evSort} onSort={(k) => toggleSort(setEvSort, evSort, k)} />
                    <SortableTh label="User" sortKey="beneficiary_name" sort={evSort} onSort={(k) => toggleSort(setEvSort, evSort, k)} />
                    <SortableTh label="IP Address" sortKey="ip_address" sort={evSort} onSort={(k) => toggleSort(setEvSort, evSort, k)} />
                    <SortableTh label="Device" sortKey="device_info" sort={evSort} onSort={(k) => toggleSort(setEvSort, evSort, k)} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.length === 0 && (
                    <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-400 font-semibold">Nothing recorded yet.</td></tr>
                  )}
                  {sortRows(recent, evSort.key, evSort.dir).map((ev: any) => {
                    const meta = eventMeta[ev.event_type] || { label: ev.event_type, cls: 'bg-slate-100 text-slate-600' };
                    return (
                      <tr key={ev.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-500 font-semibold whitespace-nowrap">
                          {new Date(ev.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-800">
                          {ev.caregiver_name || `Caregiver #${ev.caregiver_id}`}
                          <span className="ml-1.5 text-[10px] font-semibold text-slate-400">{ev.caregiver_type}</span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px]', meta.cls)}>
                            {ev.event_type === 'phone_call' ? <Phone className="w-3 h-3" /> : <WhatsAppIcon className="w-3 h-3" />}
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-600">{ev.phone_number || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-500 font-semibold">
                          {ev.beneficiary_name ? `${ev.beneficiary_name} · ${ev.beneficiary_mobile || ''}` : 'Guest'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">{ev.ip_address || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-500 font-semibold whitespace-nowrap" title={ev.device_info || ''}>{deviceLabel(ev.device_info)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={recentPage}
              totalItems={recentTotal}
              onPageChange={(p) => { setRecentPage(p); load(p); }}
              pageSize={RECENT_PAGE_SIZE}
            />
          </div>
          )}
        </>
      )}

      {/* Confirm analytics cleanup */}
      {confirmClean && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setConfirmClean(false)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-black text-slate-900">Delete Analytics Events?</h3>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed">
              This will permanently delete <span className="font-black text-emergency">{(cleanPreview ?? 0).toLocaleString('en-IN')}</span> analytics event(s) for{' '}
              <span className="font-bold text-slate-900">{scopeLabel}</span> ({rangeLabel}).
              This cannot be undone. Bookings and ratings are not affected.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmClean(false)}
                className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cleanBusy}
                onClick={runClean}
                className="h-8 px-4 rounded-lg bg-emergency text-white text-[11px] font-bold hover:brightness-110 transition-all disabled:opacity-50"
              >
                {cleanBusy ? 'Deleting…' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// Admin rating moderation: edit, approve/unapprove and remove caregiver ratings.
// Public rating averages only count approved rows.
function RatingModerationManager({ showConfirm, showAlert }: { showConfirm: any; showAlert: any }) {
  const [rows, setRows] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [caregiverFilter, setCaregiverFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<any>(null); // rating row being edited
  const [editRating, setEditRating] = useState(0);
  const [editReview, setEditReview] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (caregiverFilter) params.set('caregiver_id', caregiverFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    fetch(`/api/admin/ratings?${params.toString()}`)
      .then(r => r.json())
      .then(j => {
        if (j.status === 'success') setRows(j.data || []);
        else setError(j.message || 'Failed to load ratings.');
      })
      .catch(() => setError('Failed to reach server API.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [caregiverFilter, statusFilter]);

  useEffect(() => {
    fetch('/api/caregivers?includeInactive=true')
      .then(r => r.json())
      .then(j => {
        const list = (j.data || j || []) as any[];
        setCaregivers(Array.isArray(list) ? list : []);
      })
      .catch(() => { });
  }, []);

  const toggleApproval = (row: any) => {
    fetch(`/api/admin/ratings/${row.id}/approval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_approved: !row.is_approved }),
    })
      .then(r => r.json())
      .then(j => {
        if (j.status === 'success') {
          setRows(prev => prev.map(x => (x.id === row.id ? { ...x, is_approved: j.data.is_approved, approved_at: j.data.approved_at } : x)));
        } else showAlert?.('Update Failed', j.message || 'Could not update approval.', 'danger');
      })
      .catch(() => showAlert?.('Network Error', 'Could not reach the server.', 'danger'));
  };

  const openEdit = (row: any) => {
    setEditing(row);
    setEditRating(row.rating);
    setEditReview(row.review || '');
  };

  const saveEdit = () => {
    if (!editing) return;
    setSaving(true);
    fetch(`/api/admin/ratings/${editing.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: editRating, review: editReview }),
    })
      .then(r => r.json())
      .then(j => {
        if (j.status === 'success') {
          setRows(prev => prev.map(x => (x.id === editing.id ? { ...x, rating: j.data.rating, review: j.data.review } : x)));
          setEditing(null);
        } else showAlert?.('Update Failed', j.message || 'Could not save the rating.', 'danger');
      })
      .catch(() => showAlert?.('Network Error', 'Could not reach the server.', 'danger'))
      .finally(() => setSaving(false));
  };

  const removeRating = (row: any) => {
    showConfirm?.(
      'Delete Rating',
      `Delete this ${row.rating}-star rating from ${row.beneficiary_name || 'this user'}? This cannot be undone.`,
      {
        type: 'danger',
        confirmLabel: 'Delete',
        onConfirm: () => {
          fetch(`/api/admin/ratings/${row.id}`, { method: 'DELETE' })
            .then(r => r.json())
            .then(j => {
              if (j.status === 'success') setRows(prev => prev.filter(x => x.id !== row.id));
              else showAlert?.('Delete Failed', j.message || 'Could not delete the rating.', 'danger');
            })
            .catch(() => showAlert?.('Network Error', 'Could not reach the server.', 'danger'));
        },
      }
    );
  };

  const pendingCount = rows.filter(r => !r.is_approved).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-black text-slate-900">Ratings Moderation</h2>
          <p className="text-xs text-slate-500 font-medium">
            Only users who called or booked can rate. Approved ratings appear publicly; edit, approve or remove any rating.
          </p>
        </div>
        <button
          onClick={load}
          className="px-3.5 py-2 bg-primary/10 text-primary rounded-xl text-xs font-bold hover:bg-primary hover:text-white transition-all flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          value={caregiverFilter}
          onChange={e => setCaregiverFilter(e.target.value)}
          className="h-9 bg-white border border-slate-200 rounded-xl px-3 text-xs font-semibold text-slate-700"
        >
          <option value="">All Caregivers</option>
          {caregivers.map((c: any) => (
            <option key={c.id} value={c.id}>{c.name || `Caregiver #${c.id}`}</option>
          ))}
        </select>
        <div className="flex bg-white border border-slate-200 rounded-xl overflow-hidden">
          {(['all', 'pending', 'approved'] as const).map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                'px-3 h-9 text-[11px] font-bold capitalize transition-colors',
                statusFilter === s ? 'bg-primary text-white' : 'text-slate-500 hover:bg-slate-50'
              )}
            >
              {s}
              {s === 'pending' && pendingCount > 0 && ` (${pendingCount})`}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">{[...Array(4)].map((_, i) => <div key={i} className="h-16 bg-slate-100 rounded-2xl animate-pulse" />)}</div>
      ) : error ? (
        <div className="bg-emergency/5 border border-emergency/20 rounded-2xl p-6 text-xs font-semibold text-emergency">{error}</div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-left">
                  <th className="px-4 py-2.5 font-bold">Caregiver</th>
                  <th className="px-4 py-2.5 font-bold">User</th>
                  <th className="px-4 py-2.5 font-bold">Rating</th>
                  <th className="px-4 py-2.5 font-bold">Review</th>
                  <th className="px-4 py-2.5 font-bold">Eligibility</th>
                  <th className="px-4 py-2.5 font-bold">Status</th>
                  <th className="px-4 py-2.5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400 font-semibold">No ratings found for this filter.</td></tr>
                )}
                {rows.map((row: any) => {
                  const eligible = Number(row.booking_count) > 0 || Number(row.contact_count) > 0;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-slate-800">{row.caregiver_name || `Caregiver #${row.caregiver_id}`}</p>
                        <p className="text-[10px] font-semibold text-slate-400">{row.caregiver_type}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-700">{row.beneficiary_name?.trim() || `Beneficiary #${row.beneficiary_id}`}</p>
                        <p className="text-[10px] font-semibold text-slate-400">{row.beneficiary_mobile || ''}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                          <Icons.Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {row.rating}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 font-medium max-w-[220px]">
                        <span className="line-clamp-2">{row.review || '—'}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={cn(
                          'inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold',
                          eligible ? 'bg-success/10 text-success' : 'bg-amber-50 text-amber-700'
                        )}>
                          {eligible ? 'Called / Booked' : 'No contact'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={cn(
                          'inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold',
                          row.is_approved ? 'bg-success/10 text-success' : 'bg-slate-100 text-slate-500'
                        )}>
                          {row.is_approved ? 'Approved' : 'Pending'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => toggleApproval(row)}
                            className={cn(
                              'px-2.5 h-7 rounded-lg text-[10px] font-bold transition-colors',
                              row.is_approved
                                ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                : 'bg-success text-white hover:brightness-105'
                            )}
                          >
                            {row.is_approved ? 'Unapprove' : 'Approve'}
                          </button>
                          <button
                            onClick={() => openEdit(row)}
                            className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-colors"
                            title="Edit rating"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => removeRating(row)}
                            className="w-7 h-7 rounded-lg bg-emergency/10 text-emergency flex items-center justify-center hover:bg-emergency hover:text-white transition-colors"
                            title="Delete rating"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit modal */}
      {editing && (
        <div className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">Edit Rating</h3>
              <button onClick={() => setEditing(null)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] font-semibold text-slate-500">
              {editing.caregiver_name} · {editing.beneficiary_name?.trim() || `Beneficiary #${editing.beneficiary_id}`}
            </p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setEditRating(star)}
                  className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-50 active:scale-90 transition-all"
                >
                  <Icons.Star className={cn('w-6 h-6', star <= editRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={editReview}
              onChange={e => setEditReview(e.target.value)}
              placeholder="Review text"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-medium text-slate-800 resize-none"
            />
            <div className="flex gap-2">
              <button
                onClick={saveEdit}
                disabled={saving || editRating < 1}
                className="flex-1 h-10 bg-primary text-white rounded-xl text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Changes'}
              </button>
              <button onClick={() => setEditing(null)} className="px-4 h-10 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PvTile({ icon, label, children, className }: { icon: any; label: string; children: any; className?: string }) {  return (
    <div className={className}>
      <div className="flex items-start gap-2.5">
        <span className="w-7 h-7 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0">{icon}</span>
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
          <div className="text-[13px] font-semibold text-slate-900 break-words">{children}</div>
        </div>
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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [linkModal, setLinkModal] = useState<{
    idx: number;
    start: number;
    end: number;
    label: string;
    url: string;
    error?: string;
  } | null>(null);

  const validateCaregiverField = (field: string, value: any) => {
    const val = String(value ?? '').trim();
    let error = '';
    if (field === 'first_name' && !val) error = 'First name is required';
    else if (field === 'mobile') {
      if (!val) error = 'Mobile number is required';
      else if (!/^\d{10}$/.test(val)) error = 'Enter a valid 10-digit mobile number';
    } else if (field === 'whatsapp' && val && !/^\d{10}$/.test(val)) {
      error = 'Enter a valid 10-digit WhatsApp number';
    } else if (field === 'email' && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      error = 'Enter a valid email address';
    } else if (field === 'pincode' && val && !/^\d{6}$/.test(val)) {
      error = 'Enter a valid 6-digit pincode';
    } else if (field === 'business_name' && !val) {
      error = 'Business name is required';
    } else if (field === 'gst_number' && val && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(val)) {
      error = 'Enter a valid 15-character GSTIN';
    }

    setFieldErrors(prev => {
      if (!error) {
        const { [field]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [field]: error };
    });
    return !error;
  };

  // Fields that get an AJAX (server-side) re-validation on blur:
  // server checks type, required-ness (per caregiver type) and DB uniqueness.
  const CAREGIVER_AJAX_FIELDS = new Set(['first_name', 'mobile', 'whatsapp', 'email', 'pincode', 'business_name', 'gst_number', 'registration_number']);
  const caregiverAjaxSeqRef = useRef<Record<string, number>>({});

  const blurValidateCaregiverField = (field: string, value: any) => {
    const localOk = validateCaregiverField(field, value);
    if (!localOk || !CAREGIVER_AJAX_FIELDS.has(field)) return;

    const seq = (caregiverAjaxSeqRef.current[field] || 0) + 1;
    caregiverAjaxSeqRef.current[field] = seq;

    fetch('/api/caregivers/validate-field', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        field,
        value,
        excludeId: localId ?? editingId ?? null,
        caregiverTypeId: formData.caregiver_type_id ?? null
      })
    })
      .then(r => r.json())
      .then(res => {
        if (caregiverAjaxSeqRef.current[field] !== seq) return; // stale response
        setFieldErrors(prev => {
          if (res?.valid) {
            const { [field]: _, ...rest } = prev;
            return rest;
          }
          return { ...prev, [field]: res?.error || 'Invalid value' };
        });
      })
      .catch(() => { /* server unreachable — keep client-side result */ });
  };

  const clearCaregiverFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors(prev => {
        const { [field]: _, ...rest } = prev;
        return rest;
      });
    }
  };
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
  const [doctorSearch, setDoctorSearch] = useState('');

  const doctorDisplayName = (doc: any) =>
    [doc?.salutation_name || 'Dr.', doc?.first_name, doc?.last_name].filter(Boolean).join(' ').trim();

  // Secondary title line: specialization, falling back to profession
  const doctorSubtitle = (doc: any) =>
    doc?.specializations || doc?.profession || 'Doctor';

  // Doctors already associated to this hospital (only these are listed as cards)
  const associatedDoctorsList = ((formData.associated_doctors || []) as number[])
    .map((id: number) => doctorsMetadata.find((d: any) => d.id === id))
    .filter(Boolean);

  // Search results exclude doctors already associated
  const searchResultsDoctors = (() => {
    const q = doctorSearch.trim().toLowerCase();
    if (!q) return [];
    return doctorsMetadata.filter((doc: any) => {
      if ((formData.associated_doctors || []).includes(doc.id)) return false;
      const name = `${doc.first_name || ''} ${doc.last_name || ''}`.toLowerCase();
      const specs = (doc.specializations || '').toLowerCase();
      const profession = (doc.profession || '').toLowerCase();
      return name.includes(q) || specs.includes(q) || profession.includes(q);
    });
  })();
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
              availability: groupAvailabilityForEdit(d.availability || []).map((avail: any) => ({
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
            setFormData((prev: any) => {
              const newAvail = [...(prev.availability || [])];
              if (newAvail[index]) {
                newAvail[index] = {
                  ...newAvail[index],
                  pincode,
                  city,
                  district,
                  state
                };
              }
              return { ...prev, availability: newAvail };
            });
          } else {
            setFormData((prev: any) => ({
              ...prev,
              profile: {
                ...prev.profile,
                pincode,
                city,
                district,
                state
              }
            }));
          }
        }
      } catch (e) { console.error(e); }
    }
  };

  const handleSubmit = async () => {
    if (availabilityHasConflict(formData.availability)) {
      showAlert('Time Conflict', 'Some days have overlapping or duplicate time ranges. Please fix them in the Availability step before saving.', 'danger');
      return;
    }
    setLoading(true);
    try {
      const targetId = localId || editingId;
      const url = targetId ? `/api/caregivers/${targetId}` : '/api/caregivers';
      const method = targetId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, availability: flattenAvailabilityForSave(formData.availability) })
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
        weekly: {},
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

  const saveProgress = async (nextStep?: number, stayOnPage = false) => {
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
        body: JSON.stringify({ ...formData, availability: flattenAvailabilityForSave(formData.availability) })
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
        } else if (stayOnPage) {
          showAlert('Saved', 'Caregiver details saved successfully.', 'success');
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
    const okName = validateCaregiverField('first_name', formData.profile.first_name);
    const okMobile = validateCaregiverField('mobile', formData.mobile);
    if (!okName || !okMobile) {
      showAlert('Required', 'Mobile and First Name are required.', 'danger');
      return;
    }
    saveProgress(2);
  };

  const handleBusinessProfileSave = () => {
    if (!validateCaregiverField('business_name', formData.profile.business_name)) {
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
    <div className="bg-white border border-slate-200/70 rounded-2xl shadow-xs animate-in fade-in duration-300 overflow-hidden">
      <div className="sticky top-0 z-40 bg-white border-b border-slate-100">
        <div className="px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight italic">
                {editingId
                  ? (formData.caregiver_type_name ? `Edit ${formData.caregiver_type_name}` : 'Edit Provider')
                  : (formData.caregiver_type_name ? `Onboarding ${formData.caregiver_type_name}` : 'Onboard Caregiver')
                }
              </h3>
              <p className="text-[11px] font-semibold text-slate-400">Provider registry onboarding</p>
            </div>
          </div>
          <button type="button" aria-label="Close onboarding" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl transition-all">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        {activeStep > 0 && (
          <div className="px-5 py-3 flex items-center gap-2.5 overflow-x-auto whitespace-nowrap scrollbar-hide border-t border-slate-100 bg-slate-50/50">
            {steps.slice(1).map((label, idx) => {
              const actualIdx = idx + 1;
              return (
                <div key={idx} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all",
                      activeStep === actualIdx
                        ? "bg-primary text-white shadow-xs"
                        : completedSteps[actualIdx]
                          ? "bg-success/10 text-success border border-success/20"
                          : editingId
                            ? "bg-white text-slate-600 border border-slate-200"
                            : "bg-white text-slate-500 border border-slate-200"
                    )}
                    onClick={() => (editingId || completedSteps[actualIdx] || actualIdx < activeStep) && saveProgress(actualIdx)}
                  >
                    <span className={cn(
                      "w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold leading-none",
                      activeStep === actualIdx ? "bg-white/20 text-white" : completedSteps[actualIdx] ? "bg-success text-white" : "bg-slate-200 text-slate-500"
                    )}>
                      {completedSteps[actualIdx] && activeStep !== actualIdx ? <ShieldCheck className="w-3 h-3" /> : idx + 1}
                    </span>
                    {label && <span className="text-[11px] font-bold">{label}</span>}
                  </button>
                  {idx < steps.length - 2 && <ChevronRight className="w-3.5 h-3.5 text-slate-300" />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-5 md:p-6">
        {currentStepLabel === 'Select Type' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-in fade-in duration-300">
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
                    setActiveStep(1);
                  }}
                  className={cn(
                    "group p-4 bg-white border rounded-2xl text-left transition-all",
                    formData.caregiver_type_id === type.id
                      ? "border-primary bg-primary/5 text-primary shadow-sm"
                      : "border-slate-200 text-slate-700 hover:border-primary/40 hover:shadow-sm"
                  )}
                >
                  <IconComp className={cn(
                    "w-6 h-6 mb-2.5 transition-all",
                    formData.caregiver_type_id === type.id ? "text-primary" : "text-slate-400 group-hover:text-primary"
                  )} />
                  <div className="text-sm font-black tracking-tight mb-1">{type.name}</div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {description}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {(currentStepLabel === 'POC Profile' || currentStepLabel === 'Basic Profile') && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            {/* Section Header + Borderless Account Visibility Switch */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <span className="w-2 h-2 bg-primary rounded-full" />
                {isDiagCenter ? 'Point of Contact (POC) Profile' : 'Basic Profile'}
              </h3>
              <VerifySwitch
                checked={formData.is_active === 1 || formData.is_active === true}
                onChange={() => setFormData({ ...formData, is_active: (formData.is_active === 1 || formData.is_active === true) ? 0 : 1 })}
                label={(formData.is_active === 1 || formData.is_active === true) ? 'Active' : 'On-Hold'}
                color="primary"
              />
            </div>

            {/* Band 1: Photo + Core Identity */}
            <div className="flex flex-col md:flex-row items-start gap-5">
              <div className="flex items-center gap-3.5 md:flex-col md:items-center md:w-28 shrink-0">
                <div className="relative">
                  <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                    {formData.profile.profile_photo ? (
                      <img src={formData.profile.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle className="w-8 h-8 text-slate-300" />
                    )}
                  </div>
                  <Tooltip content={formData.profile.profile_photo ? 'Change photo' : 'Upload photo'}>
                    <label className="absolute -bottom-1.5 -right-1.5 w-6 h-6 bg-primary text-white rounded-lg flex items-center justify-center shadow-sm cursor-pointer hover:scale-105 transition-transform">
                      <Pencil className="w-3 h-3" />
                      <input
                        type="file"
                        ref={fileInputRef}
                        className="hidden"
                        accept="image/*"
                        onChange={handleImageSelect}
                      />
                    </label>
                  </Tooltip>
                </div>
                <div className="md:text-center">
                  <p className="text-[11px] font-bold text-slate-700">{isDiagCenter ? 'POC Photo' : 'Photo'}</p>
                  {formData.profile.profile_photo ? (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, profile: { ...formData.profile, profile_photo: '' } })}
                      className="text-[10px] font-semibold text-emergency hover:underline"
                    >
                      Remove
                    </button>
                  ) : (
                    <p className="text-[10px] text-slate-400">Optional</p>
                  )}
                </div>
              </div>

              <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Salutation</label>
                  <select
                    value={formData.profile.salutation_id || ''}
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, salutation_id: e.target.value } })}
                    className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-2.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                  >
                    <option value="">Select</option>
                    {salutations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">First Name <span className="text-emergency">*</span></label>
                  <input
                    type="text"
                    value={formData.profile.first_name || ''}
                    placeholder="Legal first name"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, first_name: e.target.value } }); clearCaregiverFieldError('first_name'); }}
                    onBlur={e => blurValidateCaregiverField('first_name', e.target.value)}
                    aria-invalid={!!fieldErrors.first_name}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.first_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.first_name && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.first_name}</p>}
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Last Name</label>
                  <input
                    type="text"
                    value={formData.profile.last_name || ''}
                    placeholder="Legal surname"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, last_name: e.target.value } })}
                    className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Gender</label>
                  <select
                    value={formData.profile.gender || ''}
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, gender: e.target.value } })}
                    className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                  >
                    <option value="">Select Gender...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Date of Birth</label>
                  <DatePicker
                    value={formData.profile.date_of_birth || ''}
                    onChange={val => setFormData({ ...formData, profile: { ...formData.profile, date_of_birth: val } })}
                    placeholder="Select birth date"
                    clearable
                  />
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">Blood Group</label>
                  <div className="relative">
                    <Droplets className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-primary/60" />
                    <select
                      value={formData.profile.blood_group_id || ''}
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, blood_group_id: e.target.value } })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                    >
                      <option value="">Select...</option>
                      {bloodGroups.map(bg => <option key={bg.id} value={bg.id}>{bg.name}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Band 2: Contact Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-3 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Contact Mobile <span className="text-emergency">*</span></label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                    <span className="text-xs font-bold text-slate-500">+91</span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.mobile || ''}
                    placeholder="10 digit mobile"
                    onChange={e => { const v = e.target.value.replace(/\D/g, '').substring(0, 10); setFormData({ ...formData, mobile: v }); clearCaregiverFieldError('mobile'); }}
                    onBlur={e => blurValidateCaregiverField('mobile', e.target.value)}
                    aria-invalid={!!fieldErrors.mobile}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-13 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.mobile ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.mobile && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.mobile}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">WhatsApp No</label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
                    <span className="text-xs font-bold text-success">+91</span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10} minLength={10} pattern="\d{10}"
                    value={formData.profile.whatsapp || ''}
                    placeholder="WhatsApp for business"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, whatsapp: e.target.value.replace(/\D/g, '').substring(0, 10) } })}
                    onBlur={e => blurValidateCaregiverField('whatsapp', e.target.value)}
                    aria-invalid={!!fieldErrors.whatsapp}
                    className={cn("w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-13 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.whatsapp ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.whatsapp && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.whatsapp}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="email"
                    pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
                    value={formData.profile.email || ''}
                    placeholder="Caregiver identity"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, email: e.target.value } }); clearCaregiverFieldError('email'); }}
                    onBlur={e => blurValidateCaregiverField('email', e.target.value)}
                    aria-invalid={!!fieldErrors.email}
                    className={cn("w-full h-10 bg-slate-50 border rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.email ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.email && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.email}</p>}
              </div>
            </div>

            {/* Band 3: Location */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-3 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Area Pincode</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    maxLength={6} minLength={6} pattern="\d{6}"
                    value={formData.profile.pincode || ''}
                    placeholder="6-digit PIN"
                    onChange={e => {
                      const val = e.target.value.replace(/\D/g, '').substring(0, 6);
                      setFormData((prev: any) => ({ ...prev, profile: { ...prev.profile, pincode: val } }));
                      if (val.length === 6) handlePincodeLookup(val);
                    }}
                    onBlur={e => blurValidateCaregiverField('pincode', e.target.value)}
                    aria-invalid={!!fieldErrors.pincode}
                    className={cn("w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 tracking-wider", fieldErrors.pincode ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                </div>
                {fieldErrors.pincode && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.pincode}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">City</label>
                <input
                  type="text"
                  value={formData.profile.city || ''}
                  readOnly
                  placeholder="Autofilled"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, city: e.target.value } })}
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">District</label>
                <input
                  type="text"
                  value={formData.profile.district || ''}
                  readOnly
                  placeholder="Autofilled"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, district: e.target.value } })}
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">State / Province</label>
                <input
                  type="text"
                  value={formData.profile.state || ''}
                  readOnly
                  placeholder="Autofilled"
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, state: e.target.value } })}
                  className="w-full h-10 bg-slate-100/70 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-500 cursor-not-allowed uppercase"
                />
              </div>

              <div className="col-span-2 sm:col-span-4 space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Residential House/Street Address</label>
                <textarea
                  value={formData.profile.address || ''}
                  onChange={e => setFormData({ ...formData, profile: { ...formData.profile, address: e.target.value } })}
                  placeholder="Flat No, Wing, Building Name, Landmark, Street"
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 resize-none"
                />
              </div>
            </div>

            {/* Band 4: Professional Details & Documents (Individual only) */}
            {isIndividual && (
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">Profession</label>
                    <input
                      type="text"
                      value={formData.profile.profession || ''}
                      placeholder="e.g. Doctor, Pharmacist, Nurse"
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, profession: e.target.value } })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">Registration Number</label>
                    <input
                      type="text"
                      value={formData.profile.registration_number || ''}
                      placeholder="Medical Registration No"
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registration_number: e.target.value } })}
                      onBlur={e => blurValidateCaregiverField('registration_number', e.target.value)}
                      aria-invalid={!!fieldErrors.registration_number}
                      className={cn("w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.registration_number ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                    />
                    {fieldErrors.registration_number && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.registration_number}</p>}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">Professional Experience</label>
                    <div className="relative">
                      <Activity className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      <select
                        value={formData.profile.experience_years || ''}
                        onChange={e => setFormData({ ...formData, profile: { ...formData.profile, experience_years: e.target.value } })}
                        className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
                      >
                        <option value="">Select Level...</option>
                        {EXPERIENCE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">Medical License</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 truncate">
                          {formData.profile.document_medical_license ? 'License attached' : 'No document attached'}
                        </span>
                        {formData.profile.document_medical_license && (
                          <Tooltip content="View document">
                            <button
                              type="button"
                              aria-label="View medical license"
                              onClick={() => openDocumentUrl(formData.profile.document_medical_license)}
                              className="text-primary hover:text-primary/70 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                      <Tooltip content="Upload medical license">
                        <label className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-500 hover:text-primary hover:border-primary/30 cursor-pointer transition-all shrink-0">
                          <Upload className="w-4 h-4" />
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
                      </Tooltip>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">Identity Evidence</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 truncate">
                          {formData.profile.document_identity_evidence ? 'Identity attached' : 'No document attached'}
                        </span>
                        {formData.profile.document_identity_evidence && (
                          <Tooltip content="View document">
                            <button
                              type="button"
                              aria-label="View identity evidence"
                              onClick={() => openDocumentUrl(formData.profile.document_identity_evidence)}
                              className="text-primary hover:text-primary/70 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                      <Tooltip content="Upload identity evidence">
                        <label className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-500 hover:text-primary hover:border-primary/30 cursor-pointer transition-all shrink-0">
                          <Upload className="w-4 h-4" />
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
                      </Tooltip>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        {currentStepLabel === 'Business Profile' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-100 space-y-4">
              <div className="flex items-center gap-4">
                <div className="relative group">
                  <div className="w-44 h-24 rounded-xl bg-white border-2 border-dashed border-slate-200 overflow-hidden flex items-center justify-center shadow-inner group-hover:border-primary/30 transition-all">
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
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 italic">Business Showcase Banner</h4>
                  <p className="text-[10px] text-slate-400 font-bold leading-relaxed max-w-md">This banner will be the primary visual identity for your business on mobile devices. Upload a high-quality landscape image for optimal presentation.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-6 border-t border-slate-100">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500">Business Name <span className="text-emergency">*</span></label>
                  <input
                    type="text"
                    value={formData.profile.business_name || ''}
                    placeholder="Enter legal business name"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, business_name: e.target.value } }); clearCaregiverFieldError('business_name'); }}
                    onBlur={e => blurValidateCaregiverField('business_name', e.target.value)}
                    aria-invalid={!!fieldErrors.business_name}
                    className={cn("w-full h-10 bg-white border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2", fieldErrors.business_name ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.business_name && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.business_name}</p>}
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500">GST Number</label>
                  <input
                    type="text"
                    maxLength={15}
                    pattern="^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$"
                    value={formData.profile.gst_number || ''}
                    placeholder="Enter 15-digit GSTIN"
                    title="Please enter a valid 15-digit GSTIN"
                    onChange={e => { setFormData({ ...formData, profile: { ...formData.profile, gst_number: e.target.value.toUpperCase() } }); clearCaregiverFieldError('gst_number'); }}
                    onBlur={e => blurValidateCaregiverField('gst_number', e.target.value)}
                    aria-invalid={!!fieldErrors.gst_number}
                    className={cn("w-full h-10 bg-white border rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 uppercase placeholder:normal-case", fieldErrors.gst_number ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.gst_number && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.gst_number}</p>}
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-500">Registration Number</label>
                  <input
                    type="text"
                    value={formData.profile.registration_number || ''}
                    placeholder="Govt. registration ID"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registration_number: e.target.value } })}
                    onBlur={e => blurValidateCaregiverField('registration_number', e.target.value)}
                    aria-invalid={!!fieldErrors.registration_number}
                    className={cn("w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 shadow-sm", fieldErrors.registration_number ? "border-emergency focus:ring-emergency/20" : "border-slate-200 focus:ring-primary/15")}
                  />
                  {fieldErrors.registration_number && <p className="text-[11px] font-semibold text-emergency">{fieldErrors.registration_number}</p>}
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-500">Registering Authority</label>
                  <input
                    type="text"
                    value={formData.profile.registering_authority || ''}
                    placeholder="Issuing authority name"
                    onChange={e => setFormData({ ...formData, profile: { ...formData.profile, registering_authority: e.target.value } })}
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none shadow-sm"
                  />
                </div>
              </div>

              <div className="pt-10 border-t border-slate-100">
                <h5 className="text-[10px] font-black uppercase tracking-[0.5em] text-slate-400 mb-8 italic">Accreditation & Certifications</h5>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-500">National Accreditation</label>
                    <textarea
                      value={formData.profile.national_accreditation || ''}
                      placeholder="NABL, NABH etc."
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, national_accreditation: e.target.value } })}
                      rows={3}
                      className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-500">Global Accreditation</label>
                    <textarea
                      value={formData.profile.global_accreditation || ''}
                      placeholder="CAP, JCI etc."
                      onChange={e => setFormData({ ...formData, profile: { ...formData.profile, global_accreditation: e.target.value } })}
                      rows={3}
                      className="w-full bg-white border border-slate-200 rounded-2xl py-4 px-5 text-sm font-bold text-slate-700 focus:outline-none shadow-sm resize-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-500">ISO Standards</label>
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
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <Stethoscope className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Clinical Specialisations</h4>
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
            <div className="space-y-4">
              {activeTypeIds.length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
                  <Activity className="w-12 h-12" />
                  <p className="text-[9px] font-black uppercase tracking-[0.3em]">Select a speciality group above to begin</p>
                </div>
              )}
              {activeTypeIds.map(typeId => {
                const type = specialityTypes.find(t => t.id === typeId);
                const specs = allSpecialities.filter(s => s.speciality_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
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
                                ? "bg-primary text-white shadow-xl translate-y-[-2px]"
                                : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {spec.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-white" />}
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
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <Activity className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Diagnostic Specialisations</h4>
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

            <div className="space-y-4">
              {activeDiagnosticTypeIds.length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
                  <Database className="w-12 h-12" />
                  <p className="text-[9px] font-black uppercase tracking-[0.3em]">Select a speciality group above to begin</p>
                </div>
              )}
              {activeDiagnosticTypeIds.map(typeId => {
                const type = diagnosticTypes.find(t => t.id === typeId);
                const services = allDiagnosticServices.filter(s => s.diagnostic_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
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
                                ? "bg-primary text-white shadow-xl translate-y-[-2px]"
                                : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {service.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-white" />}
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
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-6 mb-4">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <GraduationCap className="w-8 h-8" />
              </div>
              <div className="flex-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Academic Records</h4>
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
            <button onClick={addQualification} className="w-full h-10 border-2 border-dashed border-slate-200 rounded-2xl flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-primary transition-all">
              <UserPlus className="w-4 h-4" />
              Add Professional Certification
            </button>
          </div>
        )}

        {currentStepLabel === 'Facilities' && (
          <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <LayoutGrid className="w-8 h-8" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Hospital Facilities</h4>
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

            <div className="space-y-4">
              {activeFacilityTypeIds.length === 0 && (
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
                  <Building2 className="w-12 h-12" />
                  <p className="text-[9px] font-black uppercase tracking-[0.3em]">Select a facility group above to begin</p>
                </div>
              )}
              {activeFacilityTypeIds.map(typeId => {
                const type = facilityTypes.find(t => t.id === typeId);
                const facilities = facilitiesMetadata.filter(f => f.facility_type_id === typeId);
                return (
                  <div key={typeId} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-6 animate-in slide-in-from-right-4">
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
                                ? "bg-primary text-white shadow-xl translate-y-[-2px]"
                                : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            )}
                          >
                            {facility.name}
                            {isSelected && <ShieldCheck className="w-3.5 h-3.5 ml-2 inline-block text-white" />}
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
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                <UserCheck className="w-8 h-8" />
              </div>
              <div className="flex-1">
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Associated Doctors</h4>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Search a doctor by name or specialization to associate. Remove a doctor to de-associate.</p>
              </div>
            </div>

            {/* Search to associate */}
            <div>
              <label className="block text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Search doctors to associate</label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  placeholder="Search by doctor name or specialization..."
                  value={doctorSearch}
                  onChange={e => setDoctorSearch(e.target.value)}
                  className="w-full bg-white border border-slate-200 focus:outline-primary/50 shadow-sm rounded-xl pl-11 pr-4 py-3.5 text-xs font-bold"
                />
              </div>
              {doctorSearch.trim() !== '' && (
                <div className="mt-3 space-y-2 max-h-[260px] overflow-y-auto pr-1 custom-scrollbar">
                  {searchResultsDoctors.length === 0 && (
                    <div className="p-6 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">No doctors match your search</p>
                    </div>
                  )}
                  {searchResultsDoctors.map(doc => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        const current = formData.associated_doctors || [];
                        if (!current.includes(doc.id)) {
                          setFormData({ ...formData, associated_doctors: [...current, doc.id] });
                        }
                        setDoctorSearch('');
                      }}
                      className="w-full p-4 rounded-2xl border-2 border-slate-100 bg-white hover:border-primary/40 transition-all flex items-center gap-4 text-left group"
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-slate-100 flex-shrink-0">
                        {doc.profile_photo ? (
                          <img src={doc.profile_photo} alt={doctorDisplayName(doc)} className="w-full h-full object-cover" />
                        ) : (
                          <UserCircle className="w-full h-full p-2 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black uppercase tracking-widest truncate text-slate-800">{doctorDisplayName(doc)}</p>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 truncate">
                          {doctorSubtitle(doc)}
                        </p>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white flex items-center justify-center flex-shrink-0 transition-all">
                        <Plus className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Associated doctors list */}
            <div>
              <label className="block text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">
                Associated Doctors {associatedDoctorsList.length > 0 && `(${associatedDoctorsList.length})`}
              </label>
              {associatedDoctorsList.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">No doctors associated yet. Search above to associate a doctor.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {associatedDoctorsList.map(doc => (
                    <div
                      key={doc.id}
                      className="p-5 rounded-3xl border-2 border-primary bg-primary text-white shadow-xl transition-all flex items-center gap-4"
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-white/20 flex-shrink-0">
                        {doc.profile_photo ? (
                          <img src={doc.profile_photo} alt={doctorDisplayName(doc)} className="w-full h-full object-cover" />
                        ) : (
                          <UserCircle className="w-full h-full p-2 text-white/70" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black uppercase tracking-widest truncate">{doctorDisplayName(doc)}</p>
                        <p className="text-[10px] font-bold text-white/70 uppercase tracking-widest mt-0.5 truncate">
                          {doctorSubtitle(doc)}
                        </p>
                      </div>
                      <button
                        type="button"
                        title="De-associate doctor"
                        onClick={() => {
                          const current = formData.associated_doctors || [];
                          setFormData({ ...formData, associated_doctors: current.filter((id: number) => id !== doc.id) });
                        }}
                        className="w-8 h-8 rounded-full bg-white/15 hover:bg-red-500 text-white flex items-center justify-center flex-shrink-0 transition-all"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {currentStepLabel === 'Vehicles' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Fleet Management</h4>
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
                <div key={vIdx} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative group">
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
                      <label className="text-[11px] font-bold text-slate-500">Contact <span className="text-emergency">*</span></label>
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
                <div className="py-20 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center gap-4 opacity-30">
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
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm relative group">
                <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold tracking-tight text-slate-800 italic">Service Location {idx + 1}</h4>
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

                <div className="p-4 space-y-4">
                  {/* Location Info */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-500">Pincode</label>
                      <input
                        type="text"
                        maxLength={6} minLength={6} pattern="\d{6}"
                        placeholder="6 Digit PIN"
                        value={a.pincode || ''}
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '').substring(0, 6);
                          setFormData((prev: any) => {
                            const newAvail = [...(prev.availability || [])];
                            if (newAvail[idx]) {
                              newAvail[idx] = { ...newAvail[idx], pincode: val };
                            }
                            return { ...prev, availability: newAvail };
                          });
                          if (val.length === 6) handlePincodeLookup(val, idx);
                        }}
                        className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 tracking-widest text-left focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-2">
                      <label className="text-[11px] font-bold text-slate-500">Serviceable Address / Landmarks</label>
                      <input
                        type="text"
                        placeholder="Specific street, region or hub name"
                        value={a.address || ''}
                        onChange={e => {
                          const newAvail = [...formData.availability];
                          newAvail[idx].address = e.target.value;
                          setFormData({ ...formData, availability: newAvail });
                        }}
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Regional Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest block">City</span>
                      <p className="text-sm font-bold text-slate-600">{a.city || '---'}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest block">District</span>
                      <p className="text-sm font-bold text-slate-600">{a.district || '---'}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest block">State</span>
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
                              showAlert?.('Location Unavailable', 'Unable to retrieve your location. Please check browser permissions.', 'danger');
                            },
                            { timeout: 10000, enableHighAccuracy: true }
                          );
                        } else {
                          showAlert?.('Location Unsupported', 'Geolocation is not supported by your browser.', 'danger');
                        }
                      }}
                      className="flex items-center gap-2 bg-primary/10 text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors cursor-pointer"
                    >
                      <MapPin className="w-4 h-4" /> Capture Current Location
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-500 flex items-center gap-2">Latitude <MapPin className="w-3 h-3 text-primary" /></label>
                      <input
                        type="number" step="any"
                        placeholder="e.g. 28.6139"
                        value={a.latitude || ''}
                        onChange={e => {
                          const newAvail = [...formData.availability];
                          newAvail[idx].latitude = e.target.value;
                          setFormData({ ...formData, availability: newAvail });
                        }}
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-500 flex items-center gap-2">Longitude <MapPin className="w-3 h-3 text-primary" /></label>
                      <input
                        type="number" step="any"
                        placeholder="e.g. 77.2090"
                        value={a.longitude || ''}
                        onChange={e => {
                          const newAvail = [...formData.availability];
                          newAvail[idx].longitude = e.target.value;
                          setFormData({ ...formData, availability: newAvail });
                        }}
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Booking Contact Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-500">Booking Phone No</label>
                      <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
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
                          className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-14 pr-3 text-xs font-semibold text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-500">Booking WhatsApp No</label>
                      <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-11">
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
                          className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-14 pr-3 text-xs font-semibold text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-500">Booking Form URL</label>
                    <input
                      type="url"
                      placeholder="https://example.com/booking-form"
                      value={a.booking_form_url || ''}
                      onChange={e => {
                        const newAvail = [...formData.availability];
                        newAvail[idx].booking_form_url = e.target.value;
                        setFormData({ ...formData, availability: newAvail });
                      }}
                      className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-500">Booking Condition (Optional)</label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Advance payment required. Walk-in tokens from 8 AM."
                      value={a.booking_condition || ''}
                      onChange={e => {
                        const newAvail = [...formData.availability];
                        newAvail[idx].booking_condition = e.target.value;
                        setFormData({ ...formData, availability: newAvail });
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs font-semibold text-slate-700 focus:outline-none resize-none"
                    />
                  </div>

                  {/* Weekly Schedule */}
                  <div className="space-y-3 pt-2">
                    <div>
                      <h5 className="text-sm font-bold text-slate-800">Weekly Schedule</h5>
                      <p className="text-[11px] text-slate-400 font-medium">Tap days you are available, then pick start &amp; end times</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {AVAIL_PRESETS.map(preset => {
                        const presetActive = preset.days.every(d => !!(a.weekly && a.weekly[d]));
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            aria-pressed={presetActive}
                            title={presetActive ? `Remove ${preset.label} days` : `Add ${preset.label} days`}
                            onClick={() => {
                              const newAvail = [...formData.availability];
                              const weekly: any = { ...(newAvail[idx].weekly || {}) };
                              if (presetActive) {
                                preset.days.forEach(day => { delete weekly[day]; });
                              } else {
                                preset.days.forEach(day => {
                                  if (!weekly[day]) weekly[day] = { is247: 0, slots: [{ start: '09:00', end: '17:00' }] };
                                });
                              }
                              newAvail[idx] = { ...newAvail[idx], weekly };
                              setFormData({ ...formData, availability: newAvail });
                            }}
                            className={cn(
                              "px-4 py-2 rounded-full text-[11px] font-bold transition-colors",
                              presetActive
                                ? "bg-primary text-white shadow-xs"
                                : "bg-white border border-slate-200 text-slate-500 hover:border-primary/40 hover:text-primary"
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {AVAIL_DAYS.map(day => {
                        const active = !!(a.weekly && a.weekly[day]);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              const newAvail = [...formData.availability];
                              const weekly: any = { ...(newAvail[idx].weekly || {}) };
                              if (active) {
                                delete weekly[day];
                              } else {
                                weekly[day] = { is247: 0, slots: [{ start: '09:00', end: '17:00' }] };
                              }
                              newAvail[idx] = { ...newAvail[idx], weekly };
                              setFormData({ ...formData, availability: newAvail });
                            }}
                            className={cn(
                              "px-4 py-2.5 rounded-full text-[11px] font-black uppercase tracking-widest transition-all",
                              active ? "bg-slate-900 text-white shadow-lg" : "bg-white text-slate-400 border border-slate-200 hover:bg-slate-50"
                            )}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>

                    {AVAIL_DAYS.filter(day => a.weekly && a.weekly[day]).map(day => {
                      const w = a.weekly[day];
                      const updateDay = (patch: any) => {
                        const newAvail = [...formData.availability];
                        const weekly: any = { ...(newAvail[idx].weekly || {}) };
                        weekly[day] = { ...weekly[day], ...patch };
                        newAvail[idx] = { ...newAvail[idx], weekly };
                        setFormData({ ...formData, availability: newAvail });
                      };
                      const removeDay = () => {
                        const newAvail = [...formData.availability];
                        const weekly: any = { ...(newAvail[idx].weekly || {}) };
                        delete weekly[day];
                        newAvail[idx] = { ...newAvail[idx], weekly };
                        setFormData({ ...formData, availability: newAvail });
                      };
                      return (
                        <div key={day} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <h6 className="text-sm font-bold text-slate-800">{AVAIL_DAY_NAMES[day]}</h6>
                            <div className="flex items-center gap-3">
                              <span className="text-[11px] font-bold text-slate-400">24/7</span>
                              <button
                                type="button"
                                onClick={() => updateDay({ is247: w.is247 ? 0 : 1 })}
                                className={cn("w-10 h-6 rounded-full relative transition-colors", w.is247 ? "bg-primary" : "bg-slate-200")}
                                aria-label={`Toggle 24/7 for ${AVAIL_DAY_NAMES[day]}`}
                              >
                                <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all", w.is247 ? "left-[18px]" : "left-0.5")} />
                              </button>
                              <button
                                type="button"
                                onClick={removeDay}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-emergency hover:bg-emergency/5 transition-colors"
                                aria-label={`Remove ${AVAIL_DAY_NAMES[day]}`}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {w.is247 ? (
                            <p className="text-[11px] font-semibold text-slate-400 bg-slate-50 rounded-xl px-3 py-2">Open around the clock</p>
                          ) : (
                            (() => {
                              const badSlots = findSlotConflicts(w.slots);
                              return (w.slots || []).map((ts: any, tsIdx: number) => (
                                <div key={tsIdx} className="space-y-1">
                                  <div className="flex items-center gap-3">
                                    <div className="flex-1 grid grid-cols-2 gap-3">
                                      <div className="space-y-1">
                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">From</span>
                                        <TimePicker
                                          value={ts.start || '09:00'}
                                          onChange={val => {
                                            const slots = [...(w.slots || [])];
                                            slots[tsIdx] = { ...slots[tsIdx], start: val };
                                            updateDay({ slots });
                                          }}
                                          aria-label={`${AVAIL_DAY_NAMES[day]} start time`}
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">To</span>
                                        <TimePicker
                                          value={ts.end || '17:00'}
                                          onChange={val => {
                                            const slots = [...(w.slots || [])];
                                            slots[tsIdx] = { ...slots[tsIdx], end: val };
                                            updateDay({ slots });
                                          }}
                                          aria-label={`${AVAIL_DAY_NAMES[day]} end time`}
                                        />
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => updateDay({ slots: (w.slots || []).filter((_: any, i: number) => i !== tsIdx) })}
                                      className="w-9 h-9 rounded-xl border border-slate-100 flex items-center justify-center text-slate-300 hover:text-emergency hover:border-emergency/20 transition-colors"
                                      aria-label="Remove time slot"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                  {badSlots.has(tsIdx) && (
                                    <p className="text-[11px] font-semibold text-emergency pl-1">
                                      {(availTimeToMinutes(ts.start) ?? 0) >= (availTimeToMinutes(ts.end) ?? 0)
                                        ? 'End time must be after start time.'
                                        : 'Overlaps or duplicates another time range on this day.'}
                                    </p>
                                  )}
                                </div>
                              ));
                            })()
                          )}

                          {!w.is247 && (
                            <button
                              type="button"
                              onClick={() => updateDay({ slots: [...(w.slots || []), nextFreeSlot(w.slots)] })}
                              className="text-[11px] font-bold text-primary flex items-center gap-1.5 hover:brightness-90"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Time Slot
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Highlighted Special Attraction */}
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <label className="text-[11px] font-bold text-slate-500 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        Regional USP / Highlight
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const textarea = document.getElementById(`special-attr-${idx}`) as HTMLTextAreaElement | null;
                          const start = textarea?.selectionStart ?? (a.special_attraction || '').length;
                          const end = textarea?.selectionEnd ?? (a.special_attraction || '').length;
                          const selected = textarea ? textarea.value.substring(start, end) : '';
                          setLinkModal({ idx, start, end, label: selected, url: '' });
                        }}
                        className="flex items-center gap-1 text-[11px] font-bold text-primary hover:underline transition-colors"
                      >
                        <Link2 className="w-3 h-3" /> Add Link
                      </button>
                    </label>
                    <div className="relative group/attr">
                      <div className="absolute inset-0 bg-amber-500/5 rounded-2xl blur-xl opacity-0 group-hover/attr:opacity-100 transition-opacity" />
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
                        className="w-full bg-white border-2 border-amber-100 rounded-2xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-400 relative transition-all placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <button
              onClick={addAvailability}
              className="w-full h-16 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-2 text-slate-400 hover:border-primary hover:text-primary transition-all group bg-slate-50/20"
            >
              <div className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm">
                <Plus className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold tracking-tight">Deploy New Service Location</span>
            </button>
          </div>
        )}
      </div>

      <div className="p-5 border-t border-slate-100 bg-white sticky bottom-0 flex items-center justify-between shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.05)]">
        <button
          onClick={() => activeStep > 0 && setActiveStep(prev => prev - 1)}
          disabled={activeStep === 0}
          className="px-8 h-9 border border-slate-200 rounded-xl font-bold text-xs  flex items-center gap-2 hover:bg-white disabled:opacity-30 transition-all"
        >
          Back
        </button>
        <div className="flex items-center gap-4">
          {editingId && (
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                if (currentStepLabel === 'Availability' && availabilityHasConflict(formData.availability)) {
                  showAlert('Time Conflict', 'Some days have overlapping or duplicate time ranges. Please fix them before saving.', 'danger');
                  return;
                }
                saveProgress(undefined, true);
              }}
              className="h-9 px-4 bg-white border border-slate-200 rounded-xl text-xs font-bold hover:border-primary hover:text-primary transition-all shadow-sm disabled:opacity-50"
            >
              Save
            </button>
          )}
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
                  if (label === 'Availability' && availabilityHasConflict(formData.availability)) {
                    showAlert('Time Conflict', 'Some days have overlapping or duplicate time ranges. Please fix them before continuing.', 'danger');
                    return;
                  }
                  saveProgress(activeStep + 1);
                }
              }
            }}
            disabled={loading}
            className="px-8 px-5 h-9 bg-slate-900 text-white rounded-xl font-bold text-xs shadow-lg hover:brightness-110 transition-all disabled:opacity-50"
          >
            {loading ? <RotateCcw className="w-5 h-5 animate-spin mx-auto" /> : (
              activeStep === steps.length - 1 ? 'Save & Finish' : 'Save and Continue'
            )}
          </button>
        </div>
      </div>

      {cropperOpen && selectedImage && (
        <ImageCropperModal
          image={selectedImage}
          aspectRatio={cropTarget === 'banner' ? 1200 / 500 : 1}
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

      {linkModal && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setLinkModal(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Link2 className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Insert Hyperlink</h4>
                  <p className="text-[11px] text-slate-500">Add a clickable link to Regional USP / Highlight.</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close link dialog"
                onClick={() => setLinkModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Link Text</label>
                <input
                  type="text"
                  value={linkModal.label}
                  onChange={e => setLinkModal(prev => prev ? { ...prev, label: e.target.value } : null)}
                  placeholder="e.g. View accreditation"
                  className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">
                  Destination URL <span className="text-emergency">*</span>
                </label>
                <input
                  type="url"
                  autoFocus
                  value={linkModal.url}
                  onChange={e => setLinkModal(prev => prev ? { ...prev, url: e.target.value, error: undefined } : null)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') setLinkModal(null);
                  }}
                  placeholder="https://example.com"
                  className={cn(
                    "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                    linkModal.error ? "border-emergency focus:border-emergency" : "border-slate-200 focus:border-primary"
                  )}
                />
                {linkModal.error && <p className="text-[11px] font-medium text-emergency">{linkModal.error}</p>}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/40 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkModal(null)}
                className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const rawUrl = linkModal.url.trim();
                  if (!rawUrl) {
                    setLinkModal(prev => prev ? { ...prev, error: 'Destination URL is required.' } : null);
                    return;
                  }
                  const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
                  const newAvail = [...formData.availability];
                  const text = newAvail[linkModal.idx]?.special_attraction || '';
                  const before = text.substring(0, linkModal.start);
                  const after = text.substring(linkModal.end);
                  const label = linkModal.label.trim() || 'link text';
                  newAvail[linkModal.idx].special_attraction = `${before}[${label}](${safeUrl})${after}`;
                  setFormData({ ...formData, availability: newAvail });
                  setLinkModal(null);
                }}
                className="px-5 h-9 bg-primary text-twhite rounded-xl font-bold text-xs shadow-xs hover:brightness-110 transition-all"
              >
                Insert Link
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}