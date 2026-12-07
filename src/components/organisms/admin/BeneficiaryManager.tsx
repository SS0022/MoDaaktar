/**
 * BeneficiaryManager — beneficiary accounts, care circles and associations.
 */
import { useState, useEffect, useRef } from 'react';
import { PvTile } from './shared';
import { AlertCircle, Calendar, CalendarCheck, CheckCircle2, Download, Droplets, Eye, Mail, MapPin, Pencil, Phone, Plus, Power, RotateCcw, Search, ShieldCheck, Smartphone, Trash2, UserCheck, UserCircle, X } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';
import { BeneficiaryForm } from './BeneficiaryForm';

function BeneficiaryManager({ showConfirm, showAlert, triggerEmail, onRefreshStats, onShowUndoToast }: {
  showConfirm: any,
  showAlert: any,
  triggerEmail?: (templateId: string, recipientEmail: string, data: any) => Promise<void>,
  onRefreshStats?: () => void,
  onShowUndoToast?: (message: string, undo: () => void) => void
}) {
  const formRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<any[]>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<any>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [togglingVerifyId, setTogglingVerifyId] = useState<number | null>(null);
  const [togglingActiveId, setTogglingActiveId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const beneficiariesRes = await fetch(`/api/beneficiaries${showTrash ? '?trashed=true' : ''}`);
      if (beneficiariesRes.status === 401) {
        handleAdminUnauthorized();
        return;
      }
      const beneficiariesJson = await beneficiariesRes.json();
      if (beneficiariesJson.status === 'success') setItems(beneficiariesJson.data);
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


  const handleToggleStatus = async (id: number, currentStatus: number) => {
    setTogglingId(id);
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
    } finally {
      setTogglingId(null);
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
    setTogglingVerifyId(id);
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
    } finally {
      setTogglingVerifyId(null);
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
    setEditingId(item.id);
    setIsAdding(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      {previewItem && (
        <FocusTrap onClose={() => setPreviewItem(null)}>
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setPreviewItem(null)} />
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="h-2 bg-primary" />
            <div className="max-h-[calc(90vh-0.5rem)] overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-2xs font-bold uppercase tracking-widest text-primary">Live Preview</p>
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
                <p className="text-2xs text-slate-500 mt-0.5">Beneficiary · ID #B-{String(previewItem.id).padStart(4, '0')}</p>
              </div>

              <div className="flex flex-wrap justify-center gap-1.5">
                <Badge variant={previewItem.is_active ? 'success' : 'neutral'}>
                  {previewItem.is_active ? 'Active' : 'Archived'}
                </Badge>
                {previewItem.blood_group_name && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-3xs font-black bg-slate-100 text-slate-800">
                    <Droplets className="w-3 h-3 text-emergency" /> {previewItem.blood_group_name}
                  </span>
                )}
                {(() => {
                  const d = previewItem.dob ? new Date(previewItem.dob) : null;
                  if (!d || isNaN(d.getTime())) return null;
                  const age = Math.max(0, Math.floor((Date.now() - d.getTime()) / 31557600000));
                  return <span className="px-2 py-0.5 rounded-full text-3xs font-black bg-amber-100 text-amber-700">{age} years</span>;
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
                    <p className="text-2xs font-normal text-slate-400">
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
                    <p className="text-3xs font-bold uppercase tracking-wider text-slate-400">Total Bookings</p>
                    <p className="text-base font-black text-slate-900 leading-tight">{previewItemBookings ?? '—'}</p>
                  </div>
                </div>
                <div className="flex items-end gap-1 pb-0.5">
                  <span className="w-1.5 h-3 rounded-sm bg-blue-200" />
                  <span className="w-1.5 h-4 rounded-sm bg-blue-300" />
                  <span className="w-1.5 h-5 rounded-sm bg-primary" />
                </div>
              </div>

              <Button
                type="button"
                onClick={() => setPreviewItem(null)}
                variant="primary" className="w-full h-10 text-xs"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
        </FocusTrap>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Beneficiaries</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Manage registered beneficiaries and their health profiles.</p>
        </div>
        <button
          type="button"
          onClick={() => { setIsAdding(!isAdding); setEditingId(null); }}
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
        <div ref={formRef}>
          <BeneficiaryForm
            editingId={editingId}
            onClose={() => { setIsAdding(false); setEditingId(null); }}
            onSaved={() => { fetchData(); onRefreshStats?.(); }}
            showConfirm={showConfirm}
            showAlert={showAlert}
            triggerEmail={triggerEmail}
          />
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
                "h-8 px-3 rounded-lg flex items-center gap-1.5 transition-all font-bold text-2xs border",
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
              className="flex items-center gap-1.5 h-8 px-3 bg-white border border-slate-200 rounded-xl font-bold text-2xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all"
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
                  className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-2xs font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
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
                    className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-2xs font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkVerify(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-amber-200 text-amber-700 text-2xs font-bold hover:bg-amber-50 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    Unverify
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkStatus(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-primary/30 text-primary text-2xs font-bold hover:bg-primary/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkStatus(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-2xs font-bold hover:bg-slate-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Power className="w-3.5 h-3.5" />
                    Deactivate
                  </button>
                </>
              )}
              <Button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkDelete}
                variant="emergency" className="h-8 px-3 rounded-lg text-2xs hover:brightness-110 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {showTrash ? 'Delete Permanently' : 'Move to Trash'}
              </Button>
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
                              className="inline-flex items-center gap-1 text-2xs font-mono text-slate-600 hover:text-primary transition-colors"
                            >
                              <Phone className="w-3 h-3 text-primary shrink-0" />
                              <span>{item.mobile}</span>
                            </a>
                            {item.whatsapp && (
                              <a
                                href={`https://wa.me/91${String(item.whatsapp).replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-2xs font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                <span>{item.whatsapp}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className={cn(
                        "text-2xs font-bold px-2.5 py-0.5 rounded-full shrink-0",
                        item.is_verified ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700"
                      )}>
                        {item.is_verified ? 'Verified' : 'Pending'}
                      </span>
                    </div>

                    {/* Metadata Chips */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="h-6 inline-flex items-center gap-1 font-bold text-2xs text-slate-700 bg-slate-100 px-2.5 rounded-lg">
                        <Droplets className="w-3 h-3 text-emergency shrink-0" />
                        <span>{item.blood_group_name || 'N/A'}</span>
                      </span>
                      <span className="h-6 inline-flex items-center gap-1 font-semibold text-2xs text-slate-600 bg-slate-100/80 px-2.5 rounded-lg">
                        <Calendar className="w-3 h-3 text-primary shrink-0" />
                        <span>{item.dob ? formatDate(item.dob) : 'Unset'}</span>
                      </span>
                      {item.city && (
                        <span className="h-6 inline-flex items-center gap-1 font-semibold text-2xs text-slate-600 bg-slate-100/80 px-2.5 rounded-lg max-w-[140px]">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate capitalize">{item.city.toLowerCase()}</span>
                        </span>
                      )}
                      {item.last_seen && new Date(item.last_seen).getTime() > Date.now() - 5 * 60000 && (
                        <span className="h-6 inline-flex items-center gap-1 px-2 bg-success/10 rounded-lg text-2xs font-bold text-success">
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
                          loading={togglingVerifyId === item.id}
                          label="Verify"
                          title={item.is_verified ? "Revoke Verification" : "Verify Identity"}
                        />
                        <VerifySwitch
                          checked={!!item.is_active}
                          onChange={() => handleToggleStatus(item.id, item.is_active)}
                          loading={togglingId === item.id}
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
                <div className="col-span-full py-12">
                  <EmptyState icon={UserCircle} title={searchTerm ? 'No matching beneficiaries' : 'No beneficiaries found'} />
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
                    <th className="px-3 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Beneficiary</th>
                    <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Contact</th>
                    <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Vitals</th>
                    <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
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
                                <span className="text-2xs font-semibold text-slate-400">#{item.id.toString().padStart(6, '0')}</span>
                                {showTrash && item.deleted_at && (
                                  <span className="text-2xs font-bold text-emergency bg-emergency/10 px-1.5 py-0.5 rounded">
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
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-2xs font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                  {item.whatsapp}
                                </a>
                              )}
                            </div>
                            {item.email && (
                              <a href={`mailto:${item.email}`} className="text-2xs text-slate-500 hover:text-slate-800 truncate max-w-[180px] inline-flex items-center gap-1.5">
                                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                {item.email}
                              </a>
                            )}
                            {(item.city || item.address) && (
                              <a
                                href={`https://maps.google.com/?q=${encodeURIComponent([item.address, item.city, item.district, item.state, item.pincode].filter(Boolean).join(', '))}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-2xs text-slate-400 hover:text-slate-700 truncate max-w-[200px] inline-flex items-center gap-1"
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
                            <span className="text-2xs text-slate-500">DOB: {item.dob ? formatDate(item.dob) : 'Unset'}</span>
                            {item.last_seen && new Date(item.last_seen).getTime() > Date.now() - 5 * 60000 && (
                              <span className="inline-flex items-center gap-1 text-2xs font-bold text-success">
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
                              loading={togglingVerifyId === item.id}
                              label="Verified"
                              title={item.is_verified ? "Revoke Verification" : "Verify Identity"}
                            />
                            <VerifySwitch
                              checked={!!item.is_active}
                              onChange={() => handleToggleStatus(item.id, item.is_active)}
                              loading={togglingId === item.id}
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
                      <td colSpan={6} className="py-12">
                        <EmptyState icon={UserCircle} title={searchTerm ? 'No matching beneficiaries' : 'No beneficiaries found'} />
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

export { BeneficiaryManager };
