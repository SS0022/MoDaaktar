/**
 * CaregiverManager — verification queue, caregiver list, verify/activate toggles and delete flows.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { AlertCircle, CheckCircle, CheckCircle2, Download, Hospital, Microscope, Pencil, Phone, Pill, Plus, Power, RotateCcw, Search, ShieldCheck, Skull, Trash2, Truck, UserCheck, UserCircle, Users, X } from 'lucide-react';
import { CaregiverForm } from './CaregiverForm';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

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
  const [togglingVerifyId, setTogglingVerifyId] = useState<number | null>(null);
  const [togglingActiveId, setTogglingActiveId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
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
    setTogglingVerifyId(id);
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
    } finally {
      setTogglingVerifyId(null);
    }
  };

  const toggleActiveCaregiver = async (id: number, current: number) => {
    setTogglingActiveId(id);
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
    } finally {
      setTogglingActiveId(null);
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
        setDeletingId(id);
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
        } finally {
          setDeletingId(null);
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
        setDeletingId(id);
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
        } finally {
          setDeletingId(null);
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
        <Button
          type="button"
          onClick={() => setIsAdding(true)}
          variant="primary" className="flex items-center gap-1.5 px-4 h-9 text-xs shadow-xs hover:brightness-110 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Caregiver
        </Button>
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
              className="flex items-center gap-1.5 h-8 px-3 bg-white border border-slate-200 rounded-xl font-bold text-2xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all"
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
                    onClick={() => handleBulkActive(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-primary/30 text-primary text-2xs font-bold hover:bg-primary/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkActive(false)}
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
                                className="inline-flex items-center gap-1 text-2xs font-mono text-slate-600 hover:text-primary transition-colors"
                              >
                                <Phone className="w-3 h-3 text-primary shrink-0" />
                                <span>{caregiver.mobile}</span>
                              </a>
                            ) : (
                              <span className="text-2xs font-mono text-slate-400">—</span>
                            )}
                            {caregiver.whatsapp && (
                              <a
                                href={`https://wa.me/91${String(caregiver.whatsapp).replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-2xs font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                <span>{caregiver.whatsapp}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                      <Badge variant={caregiver.is_verified ? 'success' : 'warning'} className="shrink-0">
                        {caregiver.is_verified ? 'Verified' : 'Pending'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="neutral" className="h-6 font-bold text-2xs px-2.5 rounded-lg bg-slate-100 text-slate-700 inline-flex items-center gap-1.5 w-max">
                        {caregiver.type_name?.includes('Diagnostic') ? <Microscope className="w-3 h-3" /> :
                          caregiver.type_name?.includes('Hospital') || caregiver.type_name?.includes('Clinic') ? <Hospital className="w-3 h-3" /> :
                            caregiver.type_name?.includes('Drug') || caregiver.type_name?.includes('Pharmacy') ? <Pill className="w-3 h-3" /> :
                              caregiver.type_name?.includes('Ambulance') ? <Truck className="w-3 h-3" /> :
                                caregiver.type_name?.includes('Mortuary') ? <Skull className="w-3 h-3" /> :
                                  <UserCircle className="w-3 h-3" />}
                        {caregiver.type_name}
                      </Badge>
                      {caregiver.last_seen && new Date(caregiver.last_seen).getTime() > Date.now() - 5 * 60000 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-success/10 rounded-md text-2xs font-bold text-success">
                          <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                          Online
                        </span>
                      )}
                    </div>

                    {metrics[caregiver.id] && (
                      <div className="flex flex-wrap items-center gap-1.5" title="Analytics: impressions, page views, booking clicks, map clicks">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/5 text-primary text-2xs font-bold">
                          <Icons.Eye className="w-3 h-3" /> {metrics[caregiver.id].impressions || 0}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/5 text-indigo-600 text-2xs font-bold">
                          <Icons.FileText className="w-3 h-3" /> {metrics[caregiver.id].page_views || 0}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/5 text-blue-600 text-2xs font-bold">
                          <Icons.CalendarPlus className="w-3 h-3" /> {metrics[caregiver.id].booking_clicks || 0}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-500/5 text-orange-600 text-2xs font-bold">
                          <Icons.MapPin className="w-3 h-3" /> {metrics[caregiver.id].map_clicks || 0}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <VerifySwitch
                          checked={!!caregiver.is_verified}
                          onChange={() => toggleVerify(caregiver.id, caregiver.is_verified)}
                          loading={togglingVerifyId === caregiver.id}
                          label="Verify"
                          title={caregiver.is_verified ? "Revoke Verification" : "Approve Provider"}
                        />
                        <VerifySwitch
                          checked={!!caregiver.is_active}
                          onChange={() => toggleActiveCaregiver(caregiver.id, caregiver.is_active)}
                          loading={togglingActiveId === caregiver.id}
                          label="Active"
                          color="primary"
                          title={caregiver.is_active ? "Set as Hidden" : "Set as Visible"}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        {showTrash ? (
                          <>
                            <button type="button" aria-label="Restore provider" onClick={() => handleRestore(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-success"><RotateCcw className="w-3.5 h-3.5" /></button>
                            <button type="button" aria-label="Permanently delete provider" disabled={deletingId === caregiver.id} onClick={() => handlePermanentDelete(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-emergency disabled:opacity-50">{deletingId === caregiver.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}</button>
                          </>
                        ) : (
                          <>
                            <button type="button" aria-label="Edit provider" onClick={() => handleEdit(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-primary"><Pencil className="w-3.5 h-3.5" /></button>
                            <button type="button" aria-label="Delete provider" disabled={deletingId === caregiver.id} onClick={() => handleDelete(caregiver.id)} className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-emergency disabled:opacity-50">{deletingId === caregiver.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}</button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredCaregivers.length === 0 && (
                <div className="col-span-full py-12">
                  <EmptyState icon={Users} title="No providers found" />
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
                    <th className="px-3 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Provider</th>
                    <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Category</th>
                    <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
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
                                    className="inline-flex items-center gap-1 text-2xs font-mono text-slate-600 hover:text-primary transition-colors"
                                  >
                                    <Phone className="w-3 h-3 text-primary shrink-0" />
                                    <span>{caregiver.mobile}</span>
                                  </a>
                                ) : (
                                  <span className="text-2xs font-mono text-slate-400">—</span>
                                )}
                                {caregiver.whatsapp && (
                                  <a
                                    href={`https://wa.me/91${String(caregiver.whatsapp).replace(/\D/g, '')}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-2xs font-bold shadow-sm shadow-[#25D366]/30 hover:brightness-105 active:scale-95 transition-all"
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
                            <Badge variant="neutral" className="h-6 font-bold text-2xs px-2.5 rounded-lg bg-slate-100 text-slate-700 inline-flex items-center gap-1.5 w-max">
                              {caregiver.type_name?.includes('Diagnostic') ? <Microscope className="w-3 h-3" /> :
                                caregiver.type_name?.includes('Hospital') || caregiver.type_name?.includes('Clinic') ? <Hospital className="w-3 h-3" /> :
                                  caregiver.type_name?.includes('Drug') || caregiver.type_name?.includes('Pharmacy') ? <Pill className="w-3 h-3" /> :
                                    caregiver.type_name?.includes('Ambulance') ? <Truck className="w-3 h-3" /> :
                                      caregiver.type_name?.includes('Mortuary') ? <Skull className="w-3 h-3" /> :
                                        <UserCircle className="w-3 h-3" />}
                              {caregiver.type_name}
                            </Badge>
                            <Badge variant={caregiver.is_verified ? 'success' : 'warning'} className="!rounded-md inline-flex items-center gap-1">
                              {caregiver.is_verified ? <CheckCircle className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                              {caregiver.is_verified ? 'Verified' : 'Pending'}
                            </Badge>
                            {caregiver.last_seen && new Date(caregiver.last_seen).getTime() > Date.now() - 5 * 60000 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-success/10 rounded-md text-2xs font-bold text-success">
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
                              loading={togglingVerifyId === caregiver.id}
                              label="Verified"
                              title={caregiver.is_verified ? "Revoke Verification" : "Approve Provider"}
                            />
                            <VerifySwitch
                              checked={!!caregiver.is_active}
                              onChange={() => toggleActiveCaregiver(caregiver.id, caregiver.is_active)}
                              loading={togglingActiveId === caregiver.id}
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
                                  disabled={deletingId === caregiver.id}
                                  onClick={() => handlePermanentDelete(caregiver.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-emergency hover:border-emergency/30 transition-all disabled:opacity-50"
                                  title="Delete Permanently"
                                >
                                  {deletingId === caregiver.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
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
                                  disabled={deletingId === caregiver.id}
                                  onClick={() => handleDelete(caregiver.id)}
                                  className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-emergency hover:border-emergency/30 transition-all disabled:opacity-50"
                                  title="Delete Provider"
                                >
                                  {deletingId === caregiver.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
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
                      <td colSpan={5} className="px-6 py-12">
                        <EmptyState
                          icon={Users}
                          title="No providers found"
                          description={searchTerm ? `No results match "${searchTerm}".` : showTrash ? 'Trash bin is empty.' : 'Click "Add Caregiver" to register a provider.'}
                        />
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

export { CaregiverManager };
