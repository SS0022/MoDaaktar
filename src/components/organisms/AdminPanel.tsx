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
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState, SectionErrorBoundary } from '@/src/components/atoms/Components';
import PreloaderScreen from '@/src/components/atoms/Preloader';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { useState, useEffect, useMemo, FormEvent, FC, ChangeEvent, useRef, Fragment, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { cn, formatDate, formatDateTime, percent, mapCaregiverData, DEFAULT_ADMIN_EMAIL } from '@/src/lib/utils';
import { useNavigate } from 'react-router-dom';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { motion, AnimatePresence } from 'motion/react';
import { ImageCropperModal } from '@/src/components/molecules/ImageCropperModal';
import { SmartAIAssistant } from '@/src/components/molecules/SmartAIAssistant';
import { useOrg } from '@/src/contexts/OrgContext';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard, PvTile, DbStatusBadge } from './admin/shared';
import { AdminHeader } from './admin/AdminHeader';
import { AdminDashboard } from './admin/AdminDashboard';
import { AdminDialog } from './admin/AdminDialog';
import { AdminToast } from './admin/AdminToast';
import { MenuItem, SidebarMenuItem, findMenuPath } from './admin/AdminSidebar';
import { ServiceEntityManager } from './admin/ServiceEntityManager';
import { EntityManager } from './admin/EntityManager';
import { CaregiverManager } from './admin/CaregiverManager';
import { CaregiverForm } from './admin/CaregiverForm';
import { OrgSettingsManager } from './admin/OrgSettingsManager';
import { SMTPSettingsManager } from './admin/SMTPSettingsManager';
import { EmailTemplatesManager } from './admin/EmailTemplatesManager';
import { BackupRestoreManager } from './admin/BackupRestoreManager';
import { NotificationManager } from './admin/NotificationManager';
import { BeneficiaryManager } from './admin/BeneficiaryManager';
import { ContactAnalyticsManager } from './admin/ContactAnalyticsManager';
import { RatingModerationManager } from './admin/RatingModerationManager';
import StaffManager from './admin/StaffManager';
import RolesManager from './admin/RolesManager';
import MyProfile from './admin/MyProfile';
import { hasPermission } from './admin/permissions';


export default function AdminPanel() {
  const { settings } = useOrg();
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'error' | 'not_configured'>('checking');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  // Effective permissions from /api/admin/me. null = not loaded yet (UI fails
  // open; the server enforces the real permissions).
  const [myPermissions, setMyPermissions] = useState<string[] | '*' | null>(null);
  const can = useCallback((perm: string) => hasPermission(myPermissions, perm), [myPermissions]);
  const [authReady, setAuthReady] = useState(false);
  const sidebarStorageKey = `admin_sidebar_open_${(localStorage.getItem('admin_email') || DEFAULT_ADMIN_EMAIL).toLowerCase()}`;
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

  const adminEmail = localStorage.getItem('admin_email') || DEFAULT_ADMIN_EMAIL;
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
      id: 'staff_group',
      label: 'Staff',
      icon: Users,
      subItems: [
        { id: 'staff', label: 'Staff Management', icon: UserPlus },
        { id: 'roles', label: 'Role & Permission', icon: Lock },
      ]
    },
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

  // Breadcrumb trail for the currently active menu section. 'my_profile' is
  // opened from the sidebar footer chip, not the menu, so give it a static crumb.
  const activePath = useMemo(() => {
    const found = findMenuPath(menuStructure, activeMenu);
    if (found) return found;
    if (activeMenu === 'my_profile') return [{ id: 'my_profile', label: 'My Profile' } as MenuItem];
    return [];
  }, [activeMenu]);

  // Permission required per menu section; group headers show when any child is visible.
  const MENU_PERMISSIONS: Record<string, string> = {
    verification: 'dashboard.view',
    beneficiaries: 'beneficiaries.view',
    caregivers: 'caregivers.view',
    notifications: 'notifications.view',
    contact_analytics: 'contact_analytics.view',
    ratings: 'ratings.moderate',
    app_config: 'app_config.manage',
    settings: 'settings.manage',
    staff: 'staff.view',
    roles: 'roles.manage',
  };

  const filterMenuByPermissions = (items: MenuItem[]): MenuItem[] =>
    items
      .map((item) => {
        if (item.subItems) {
          const subs = filterMenuByPermissions(item.subItems);
          return subs.length > 0 ? { ...item, subItems: subs } : null;
        }
        const perm = MENU_PERMISSIONS[item.id];
        return !perm || can(perm) ? item : null;
      })
      .filter(Boolean) as MenuItem[];

  const visibleMenuStructure = useMemo(() => {
    if (myPermissions === null || myPermissions === '*') return menuStructure;
    return filterMenuByPermissions(menuStructure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myPermissions, menuStructure]);

  useEffect(() => {
    const email = localStorage.getItem('admin_email');

    if (email) {
      // Permissions come from the server via the httpOnly session cookie —
      // never trust a client-stored token for super-admin status.
      fetch('/api/admin/me')
        .then((r) => r.json())
        .then((j) => {
          if (j?.status === 'success' && j.data?.permissions) {
            setMyPermissions(j.data.permissions);
            if (j.data.permissions === '*' || (Array.isArray(j.data.permissions) && j.data.permissions.includes('*'))) {
              setIsSuperAdmin(true);
            } else {
              setIsSuperAdmin(false);
            }
          } else {
            setIsSuperAdmin(false);
          }
        })
        .catch(() => { setIsSuperAdmin(false); });
    } else {
      setIsSuperAdmin(false);
      navigate('/admin');
    }
    setAuthReady(true);
  }, [navigate]);

  /**
   * Feedback rules (applied consistently across the admin panel):
   * - Destructive/unrecoverable actions (permanent deletes) → confirm dialog first, then toast.
   * - Reversible actions (move to trash, verify/unverify, activate/hide) → confirm dialog for deletes,
   *   then an undo toast; toggles go straight through with an optimistic update + undo toast.
   * - Success feedback → non-blocking toast (showAlert with type 'success'/'info' routes here).
   * - Blocking dialogs are reserved for confirmations and errors only.
   */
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
      const targetEl = e.target as HTMLElement | null;
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(targetEl) &&
        !targetEl?.closest?.('[data-notifications-drawer="true"]')
      ) {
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
          setCaregivers(data.data.map(mapCaregiverData));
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
    localStorage.removeItem('admin_email');
    // Clear the httpOnly session cookie server-side too.
    fetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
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
          <p className="text-3xs font-bold uppercase text-white/50 tracking-widest mt-1">Superadmin Console</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 custom-scrollbar pb-4">
        <nav className="space-y-1">
          {visibleMenuStructure.map((item) => (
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
          <button
            type="button"
            onClick={() => setActiveMenu('my_profile')}
            title="My Profile"
            aria-label="Open My Profile"
            className="flex items-center gap-2.5 min-w-0 flex-1 rounded-xl text-left hover:bg-white/10 transition-colors -mx-1 px-1 py-0.5"
          >
            <div className="w-8 h-8 rounded-xl bg-white/20 border border-white/15 flex items-center justify-center font-bold text-xs text-white shrink-0">
              {adminInitials}
            </div>
            <div className={cn("min-w-0", !sidebarOpen && !mobileSidebarOpen && "lg:hidden")}>
              <p className="text-xs font-bold text-white truncate leading-tight">{adminDisplayName}</p>
              <p className="text-2xs font-medium text-white/60 truncate leading-tight mt-0.5">Superadmin</p>
            </div>
          </button>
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
    <div className="admin-shell flex bg-slate-50 min-h-screen items-start">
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
        <AdminHeader
          activePath={activePath}
          setMobileSidebarOpen={setMobileSidebarOpen}
          expandedMenus={expandedMenus}
          setExpandedMenus={setExpandedMenus}
          globalSearch={globalSearch}
          setGlobalSearch={setGlobalSearch}
          showGlobalSearchResults={showGlobalSearchResults}
          setShowGlobalSearchResults={setShowGlobalSearchResults}
          globalSearchRef={globalSearchRef}
          globalSearchInputRef={globalSearchInputRef}
          notificationsRef={notificationsRef}
          showNotificationsDropdown={showNotificationsDropdown}
          setShowNotificationsDropdown={setShowNotificationsDropdown}
          hasUnreadNotifications={hasUnreadNotifications}
          setHasUnreadNotifications={setHasUnreadNotifications}
          dbStatus={dbStatus}
          searchableSections={searchableSections}
          caregivers={caregivers}
          dropdownNotifications={dropdownNotifications}
          fetchDropdownNotifications={fetchDropdownNotifications}
          setActiveMenu={setActiveMenu}
          setIsAddingCaregiver={setIsAddingCaregiver}
          setEditingCaregiverId={setEditingCaregiverId}
        />

        {/* Dynamic Canvas Area */}
        <main className="w-full flex-1 overflow-x-hidden">
          <div className="max-w-7xl mx-auto p-4 md:p-6">
            <SectionErrorBoundary
              key={`${activeMenu}-${isAddingCaregiver ? 'add' : editingCaregiverId ? 'edit' : 'view'}`}
              label={activeMenu === 'verification' ? 'Verification Queue' : activeMenu === 'caregivers' ? 'Caregivers' : activeMenu}
            >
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
                        setCaregivers(data.data.map(mapCaregiverData));
                      }
                    });
                }}
                editingId={editingCaregiverId}
                showConfirm={showConfirm}
                showAlert={showAlert}
                triggerEmail={triggerEmail}
              />
            ) : activeMenu === 'verification' ? (
              <AdminDashboard
                stats={stats}
                caregivers={caregivers}
                dbStatus={dbStatus}
                settings={settings}
                adminDisplayName={adminDisplayName}
                handshakeSearch={handshakeSearch}
                setHandshakeSearch={setHandshakeSearch}
                filteredPendingHandshakes={filteredPendingHandshakes}
                verifyingId={verifyingId}
                dashboardError={dashboardError}
                errorMessage={errorMessage}
                toggleVerify={toggleVerify}
                fetchDashboardStats={fetchDashboardStats}
                setActiveMenu={setActiveMenu}
                setIsAddingCaregiver={setIsAddingCaregiver}
                setEditingCaregiverId={setEditingCaregiverId}
                expandedMenus={expandedMenus}
                setExpandedMenus={setExpandedMenus}
              />
            ) : activeMenu === 'my_profile' ? (
              <MyProfile showAlert={showAlert} />
            ) : activeMenu === 'staff' ? (
              <StaffManager showConfirm={showConfirm} showAlert={showAlert} myEmail={adminEmail} canManage={can('staff.manage')} />
            ) : activeMenu === 'roles' ? (
              <RolesManager showConfirm={showConfirm} showAlert={showAlert} />
            ) : activeMenu === 'org_settings' ? (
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
                <EmptyState
                  icon={Settings}
                  tone="primary"
                  size="lg"
                  title="Coming Soon"
                  description="This section is currently being updated."
                />
                <div className="mt-10 flex gap-3">
                  <div className="w-2 h-2 rounded-full bg-primary animate-bounce delay-75 shadow-lg shadow-primary/40" />
                  <div className="w-2 h-2 rounded-full bg-primary animate-bounce delay-150 shadow-lg shadow-primary/40" />
                  <div className="w-2 h-2 rounded-full bg-primary animate-bounce delay-300 shadow-lg shadow-primary/40" />
                </div>
              </div>
            )}
            </SectionErrorBoundary>
          </div>
        </main>
      </div>

      {/* Compact Minimal Confirmation & Error Dialog */}
      <AdminDialog dialog={dialog} setDialog={setDialog} />

      {/* Non-blocking Feedback & Undo Toast */}
      <AdminToast toast={toast} setToast={setToast} />
    </div>
  );
}




// Admin-only analytics: WhatsApp booking sends, WhatsApp chat opens and phone
// Admin rating moderation: edit, approve/unapprove and remove caregiver ratings.
// Public rating averages only count approved rows.

