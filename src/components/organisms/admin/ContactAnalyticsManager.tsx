/**
 * ContactAnalyticsManager — WhatsApp/phone contact analytics dashboard.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Phone, RotateCcw, Search, Trash2 } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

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
      <p className="text-2xs font-bold text-slate-400 uppercase tracking-widest">{label}</p>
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
            <p className="text-2xs text-slate-500 font-medium">Permanently deletes recorded events (impressions, views, clicks, WhatsApp/call logs). Bookings and ratings are not touched.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider mb-1">Scope</label>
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
                <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider mb-1">Caregiver</label>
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
              <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider mb-1">From (optional)</label>
              <input
                type="date"
                value={cleanFrom}
                max={cleanTo || undefined}
                onChange={e => { setCleanFrom(e.target.value); setCleanPreview(null); }}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </div>
            <div>
              <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider mb-1">To (optional)</label>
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
            <p className="text-2xs font-semibold text-slate-600">
              Target: <span className="font-bold text-slate-900">{scopeLabel}</span> · <span className="text-slate-500">{rangeLabel}</span>
              {cleanPreview !== null && <> · <span className="font-bold text-emergency">{cleanPreview.toLocaleString('en-IN')} event(s) will be deleted</span></>}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cleanBusy || (cleanScope === 'caregiver' && !cleanCaregiverId)}
                onClick={previewClean}
                className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-2xs font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                {cleanBusy && cleanPreview !== null ? 'Checking…' : 'Preview count'}
              </button>
              <Button
                type="button"
                disabled={cleanBusy || (cleanScope === 'caregiver' && !cleanCaregiverId) || cleanPreview === null || cleanPreview === 0}
                onClick={() => setConfirmClean(true)}
                variant="emergency" className="h-8 px-4 rounded-lg text-2xs hover:brightness-110"
              >
                Delete Events
              </Button>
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
              <span className="text-2xs font-semibold text-slate-400">{filteredTotals.length} of {totals.length} · Click a column to sort</span>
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
                  className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-2xs font-bold hover:bg-slate-50 transition-colors"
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
                    <tr><td colSpan={14} className="px-4 py-8"><EmptyState title={totals.length === 0 ? 'No analytics events recorded yet.' : 'No caregivers match the filters.'} /></td></tr>
                  )}
                  {sortRows(filteredTotals, cgSort.key, cgSort.dir)
                    .slice((cgPage - 1) * CG_PAGE_SIZE, cgPage * CG_PAGE_SIZE)
                    .map((row: any) => (
                    <tr key={row.caregiver_id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-slate-800">
                        {row.caregiver_name || `Caregiver #${row.caregiver_id}`}
                        {row.is_active === 0 && <span className="ml-1.5 text-2xs font-bold text-amber-600">(inactive)</span>}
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
                        {row.first_event_at ? formatDateTime(row.first_event_at) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 font-semibold whitespace-nowrap">
                        {row.last_event_at ? formatDateTime(row.last_event_at) : '—'}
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
              <span className="text-2xs font-semibold text-slate-400">{recentTotal.toLocaleString('en-IN')} total · Click a column to sort</span>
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
              <span className="text-2xs font-bold text-slate-400">to</span>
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
                  className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-2xs font-bold hover:bg-slate-50 transition-colors"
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
                    <tr><td colSpan={7} className="px-4 py-8"><EmptyState title="Nothing recorded yet." /></td></tr>
                  )}
                  {sortRows(recent, evSort.key, evSort.dir).map((ev: any) => {
                    const meta = eventMeta[ev.event_type] || { label: ev.event_type, cls: 'bg-slate-100 text-slate-600' };
                    return (
                      <tr key={ev.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-500 font-semibold whitespace-nowrap">
                          {formatDateTime(ev.created_at)}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-800">
                          {ev.caregiver_name || `Caregiver #${ev.caregiver_id}`}
                          <span className="ml-1.5 text-2xs font-semibold text-slate-400">{ev.caregiver_type}</span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-2xs', meta.cls)}>
                            {ev.event_type === 'phone_call' ? <Phone className="w-3 h-3" /> : <WhatsAppIcon className="w-3 h-3" />}
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-600">{ev.phone_number || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-500 font-semibold">
                          {ev.beneficiary_name ? `${ev.beneficiary_name} · ${ev.beneficiary_mobile || ''}` : 'Guest'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-2xs text-slate-600 whitespace-nowrap">{ev.ip_address || '—'}</td>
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
        <FocusTrap onClose={() => setConfirmClean(false)}>
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200" onClick={() => setConfirmClean(false)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-3 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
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
                className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-2xs font-bold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <Button
                type="button"
                disabled={cleanBusy}
                onClick={runClean}
                variant="emergency" className="h-8 px-4 rounded-lg text-2xs hover:brightness-110"
              >
                {cleanBusy ? 'Deleting…' : 'Yes, Delete'}
              </Button>
            </div>
          </div>
        </div>
        </FocusTrap>,
        document.body
      )}
    </div>
  );
}

export { ContactAnalyticsManager };
