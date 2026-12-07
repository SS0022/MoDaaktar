/**
 * AdminHeader — sticky top bar: breadcrumbs, global search, DB status,
 * notifications dropdown and quick actions.
 */
import { Fragment, useEffect } from 'react';
import { Bell, ChevronRight, Menu, Search, X } from 'lucide-react';
import { Badge, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { cn, formatDate } from '@/src/lib/utils';
import { DbStatusBadge, ITEMS_PER_PAGE } from './shared';
import { MenuItem } from './AdminSidebar';

export interface AdminHeaderProps {
  activePath: MenuItem[];
  setMobileSidebarOpen: (v: boolean) => void;
  expandedMenus: string[];
  setExpandedMenus: React.Dispatch<React.SetStateAction<string[]>>;
  globalSearch: string;
  setGlobalSearch: (v: string) => void;
  showGlobalSearchResults: boolean;
  setShowGlobalSearchResults: (v: boolean) => void;
  globalSearchRef: React.RefObject<HTMLDivElement | null>;
  globalSearchInputRef: React.RefObject<HTMLInputElement | null>;
  notificationsRef: React.RefObject<HTMLDivElement | null>;
  showNotificationsDropdown: boolean;
  setShowNotificationsDropdown: (v: boolean) => void;
  hasUnreadNotifications: boolean;
  setHasUnreadNotifications: (v: boolean) => void;
  dbStatus: 'checking' | 'connected' | 'error' | 'not_configured';
  searchableSections: any[];
  caregivers: any[];
  dropdownNotifications: any[];
  fetchDropdownNotifications: () => void;
  setActiveMenu: (id: string) => void;
  setIsAddingCaregiver: (v: boolean) => void;
  setEditingCaregiverId: (v: number | null) => void;
}

export function AdminHeader({
  activePath, setMobileSidebarOpen, expandedMenus, setExpandedMenus,
  globalSearch, setGlobalSearch, showGlobalSearchResults, setShowGlobalSearchResults,
  globalSearchRef, globalSearchInputRef, notificationsRef,
  showNotificationsDropdown, setShowNotificationsDropdown, hasUnreadNotifications, setHasUnreadNotifications,
  dbStatus, searchableSections, caregivers, dropdownNotifications, fetchDropdownNotifications,
  setActiveMenu, setIsAddingCaregiver, setEditingCaregiverId
}: AdminHeaderProps) {
  return (
        <header className="h-14 bg-slate-50/85 backdrop-blur-md border-b border-slate-200/60 flex items-center justify-between px-4 md:px-6 sticky top-0 z-50">
          <div className="flex items-center gap-3 flex-1">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
            >
              <Menu className="w-4 h-4" />
            </button>
            {/* Breadcrumb / current section indicator */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 flex-1 md:flex-none">
              {activePath.map((crumb, i) => {
                const isLast = i === activePath.length - 1;
                const CrumbIcon = crumb.icon;
                return (
                  <Fragment key={crumb.id}>
                    {i > 0 && <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />}
                    {isLast ? (
                      <span className="flex items-center gap-1.5 min-w-0">
                        {CrumbIcon && <CrumbIcon className="w-3.5 h-3.5 text-primary shrink-0" />}
                        <span className="text-xs font-bold text-slate-900 truncate">{crumb.label}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (crumb.subItems && !expandedMenus.includes(crumb.id)) {
                            setExpandedMenus(prev => [...prev, crumb.id]);
                          }
                          if (window.innerWidth < 1024) setMobileSidebarOpen(true);
                        }}
                        className="text-xs font-semibold text-slate-500 hover:text-primary transition-colors truncate hidden sm:block"
                        title={`Show ${crumb.label} in sidebar`}
                      >
                        {crumb.label}
                      </button>
                    )}
                  </Fragment>
                );
              })}
            </nav>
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
                className="w-full pl-9 pr-16 py-1.5 bg-white border border-slate-200/80 rounded-full text-xs focus:ring-2 focus:ring-primary/15 transition-all placeholder:text-slate-400"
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
                <kbd className="hidden lg:inline-flex items-center gap-0.5 px-2 py-0.5 text-2xs font-bold text-slate-400 bg-slate-50 border border-slate-200 rounded-md absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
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
                        <p className="px-3 py-1.5 text-3xs font-bold uppercase tracking-widest text-slate-400">Sections</p>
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
                              {sec.group && <span className="text-2xs font-semibold text-slate-400">{sec.group}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {matchedCaregivers.length > 0 && (
                      <div className="p-2">
                        <p className="px-3 py-1.5 text-3xs font-bold uppercase tracking-widest text-slate-400">Providers</p>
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
                              <p className="text-2xs text-slate-400">{cg.profession} {cg.mobile ? `• ${cg.mobile}` : ''}</p>
                            </div>
                            <Badge variant={cg.isVerified ? 'success' : 'warning'} className="!text-3xs !px-2 shrink-0">
                              {cg.isVerified ? 'Verified' : 'Pending'}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    )}
                    {matchedSections.length === 0 && matchedCaregivers.length === 0 && (
                      <div className="px-4 py-6">
                        <EmptyState icon={Search} title={`No sections or providers match "${globalSearch}"`} />
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center mr-2">
              <DbStatusBadge status={dbStatus} />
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
                      <span className="absolute top-0 right-0 w-3 h-3 bg-emergency rounded-full border-2 border-white animate-pulse" aria-hidden="true" />
                    )}
                    {hasUnreadNotifications && <span className="sr-only">Unread notifications</span>}
                  </button>
                </Tooltip>
                {showNotificationsDropdown && (
                  <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-slate-100 rounded-3xl shadow-2xl overflow-hidden z-[80]">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">Notifications</p>
                        <p className="text-2xs font-semibold text-slate-400">Recent system broadcasts</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotificationsDropdown(false);
                          setIsAddingCaregiver(false);
                          setActiveMenu('notifications');
                        }}
                        className="text-2xs font-bold uppercase tracking-widest text-primary hover:underline"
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
                              <span className="text-3xs font-bold text-slate-400 shrink-0">
                                {n.created_at ? formatDate(n.created_at) : ''}
                              </span>
                            </div>
                            <p className="text-2xs text-slate-500 mt-1 line-clamp-2">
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

  );
}
