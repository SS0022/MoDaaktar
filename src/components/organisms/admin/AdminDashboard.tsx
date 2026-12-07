/**
 * AdminDashboard — the 'verification' menu screen: KPI header, pending
 * verifications queue, network mix and quick launchpad.
 */
import * as Icons from 'lucide-react';
import { AlertTriangle, Bell, MapPin, Plus, RotateCcw, Search, Settings, ShieldAlert, ShieldCheck, Stethoscope, UserCircle, Users, X } from 'lucide-react';
import { Button, EmptyState } from '@/src/components/atoms/Components';
import { cn, formatDate, percent, resolveTypeIcon } from '@/src/lib/utils';
import { DbStatusBadge, StatCard } from './shared';

export interface AdminDashboardProps {
  stats: any;
  caregivers: any[];
  dbStatus: 'checking' | 'connected' | 'error' | 'not_configured';
  settings: any;
  adminDisplayName: string;
  handshakeSearch: string;
  setHandshakeSearch: (v: string) => void;
  filteredPendingHandshakes: any[];
  verifyingId: string | null;
  dashboardError: string | null;
  errorMessage: string;
  toggleVerify: (id: string, isUndo?: boolean) => void;
  fetchDashboardStats: () => void;
  setActiveMenu: (id: string) => void;
  setIsAddingCaregiver: (v: boolean) => void;
  setEditingCaregiverId: (v: number | null) => void;
  expandedMenus: string[];
  setExpandedMenus: React.Dispatch<React.SetStateAction<string[]>>;
}

export function AdminDashboard({
  stats, caregivers, dbStatus, settings, adminDisplayName,
  handshakeSearch, setHandshakeSearch, filteredPendingHandshakes,
  verifyingId, dashboardError, errorMessage, toggleVerify, fetchDashboardStats,
  setActiveMenu, setIsAddingCaregiver, setEditingCaregiverId, expandedMenus, setExpandedMenus
}: AdminDashboardProps) {
              const caregiverTypes = stats?.caregiverTypes || [];
              const totalCaregivers = caregiverTypes.reduce((sum: number, t: any) => sum + (Number(t.total) || 0), 0);
              const verifiedCaregivers = caregiverTypes.reduce((sum: number, t: any) => sum + (Number(t.verified) || 0), 0);
              const activeCaregivers = caregiverTypes.reduce((sum: number, t: any) => sum + (Number(t.active) || 0), 0);
              const verificationRate = percent(verifiedCaregivers, totalCaregivers);
              const pendingCount = caregivers.filter((c: any) => !c.isVerified && !c.is_deleted).length;
              const hour = new Date().getHours();
              const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

              return (
                <div className="space-y-5">
                  {/* Minimal Command Header */}
                  <div className="relative bg-gradient-to-r from-primary to-[#2DD4BF] rounded-2xl px-6 py-4 overflow-hidden shadow-md shadow-primary/15">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-white/10 rounded-full blur-2xl -mr-16 -mt-16" />
                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-white/80 text-2xs font-semibold mb-0.5">
                          <DbStatusBadge status={dbStatus} dark />
                          <span>•</span>
                          <span>{formatDate(new Date())}</span>
                          <span>•</span>
                          <span>{settings?.org_name || 'MoDaaktar'}</span>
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
                            <p className="text-2xs font-bold uppercase text-slate-400 mb-1">Host Error Code</p>
                            <code className="text-xs font-mono text-emergency font-bold">{errorMessage}</code>
                          </div>
                        </div>

                        <div className="bg-white rounded-3xl p-8 border border-emergency/10 shadow-sm">
                          <h4 className="text-2xs font-bold uppercase tracking-[0.3em] text-slate-800 mb-6 border-b border-slate-100 pb-4">Hostinger Resolution Steps</h4>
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
                                  <span className="text-3xs font-bold text-slate-400">Location IP:</span>
                                  <code className="text-2xs font-mono text-slate-900 font-black">2600:1900:0:3e02::400</code>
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
                                "px-2 py-0.5 rounded-full text-2xs font-bold",
                                pendingCount > 0 ? "bg-emergency/10 text-emergency" : "bg-success/10 text-success"
                              )}>
                                {filteredPendingHandshakes.length}
                              </span>
                            </div>
                            <p className="text-2xs text-slate-500">Review provider details or approve directly</p>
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
                          <Button onClick={() => setActiveMenu('caregivers')} variant="primary" className="h-8 px-3 text-2xs rounded-lg shrink-0">
                            View All
                          </Button>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="text-left bg-slate-50/70 border-b border-slate-100">
                              <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Provider</th>
                              <th className="px-3 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Category</th>
                              <th className="px-3 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Mobile</th>
                              <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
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
                                      <p className="text-2xs text-slate-400">{row.type || 'Provider'}</p>
                                    </div>
                                  </button>
                                </td>
                                <td className="px-3 py-2.5">
                                  <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-2xs font-semibold">
                                    {row.profession || 'Awaiting Data'}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-2xs font-mono text-slate-600">{row.mobile || '—'}</td>
                                <td className="px-5 py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => { setEditingCaregiverId(Number(row.id)); setIsAddingCaregiver(true); }}
                                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-2xs font-bold hover:bg-slate-200 transition-all"
                                    >
                                      Review
                                    </button>
                                    <Button
                                      type="button"
                                      disabled={verifyingId === row.id}
                                      onClick={() => toggleVerify(row.id)}
                                      variant="primary" className="px-2.5 py-1 rounded-lg text-2xs"
                                    >
                                      {verifyingId === row.id ? 'Verifying...' : 'Verify'}
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                            {filteredPendingHandshakes.length === 0 && (
                              <tr>
                                <td colSpan={4} className="px-6 py-10">
                                  <EmptyState
                                    icon={Icons.ShieldCheck}
                                    tone="success"
                                    title={handshakeSearch ? 'No matching providers in queue' : 'All caught up!'}
                                    description={handshakeSearch ? 'Try another name, category, or mobile number.' : 'Every registered provider is currently verified.'}
                                  />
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
                            <p className="text-2xs text-slate-500">By category</p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-2xs font-bold">
                            {totalCaregivers} Total
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {caregiverTypes.length === 0 ? (
                            <p className="text-xs text-slate-400 py-4 text-center">Loading category breakdown...</p>
                          ) : (
                            caregiverTypes.map((type: any) => {
                              const TypeImg = type.icon_image;
                              const IconComp = resolveTypeIcon(type) || Stethoscope;
                              const count = Number(type.total) || 0;
                              const verified = Number(type.verified) || 0;
                              const pct = percent(count, totalCaregivers);
                              return (
                                <button
                                  key={type.id}
                                  type="button"
                                  onClick={() => setActiveMenu('caregivers')}
                                  className="w-full text-left group"
                                >
                                  <div className="flex items-center justify-between mb-1">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="w-7 h-7 rounded-lg bg-primary/5 text-primary flex items-center justify-center shrink-0 group-hover:bg-primary group-hover:text-white transition-colors overflow-hidden">
                                        {TypeImg ? (
                                          <img src={TypeImg} alt="" className="w-full h-full object-contain" />
                                        ) : (
                                          <IconComp className="w-3.5 h-3.5" />
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-800 truncate">{type.name}</p>
                                        <p className="text-2xs text-slate-400">{verified} verified • {type.active || 0} active</p>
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
                        <p className="text-2xs text-slate-500 mb-3">Frequent admin workflows</p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveMenu('notifications')}
                            className="p-2.5 rounded-xl bg-slate-50 hover:bg-primary/5 border border-slate-100 hover:border-primary/20 text-left transition-all group"
                          >
                            <Bell className="w-3.5 h-3.5 text-primary mb-1" />
                            <p className="text-xs font-bold text-slate-800 group-hover:text-primary">Broadcast</p>
                            <p className="text-2xs text-slate-400">Send alert</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveMenu('beneficiaries')}
                            className="p-2.5 rounded-xl bg-slate-50 hover:bg-success/5 border border-slate-100 hover:border-success/20 text-left transition-all group"
                          >
                            <UserCircle className="w-3.5 h-3.5 text-success mb-1" />
                            <p className="text-xs font-bold text-slate-800 group-hover:text-success">Beneficiaries</p>
                            <p className="text-2xs text-slate-400">User directory</p>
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
                            <p className="text-2xs text-slate-400">Branding & keys</p>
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
                            <p className="text-2xs text-slate-400">Snapshot</p>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
}
