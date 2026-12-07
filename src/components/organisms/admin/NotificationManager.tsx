/**
 * NotificationManager — admin notification composer and history.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { SmartAIAssistant } from '@/src/components/molecules/SmartAIAssistant';
import { History } from 'lucide-react';
import { AlertTriangle, Bell, CheckCircle2, Download, Eye, Info, Link2, Plus, Power, RotateCcw, Search, ShieldCheck, Trash2, X, Zap } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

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
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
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
    setTogglingId(id);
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
    } finally {
      setTogglingId(null);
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
        setDeletingId(id);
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
        } finally {
          setDeletingId(null);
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
                <p className="text-2xs text-slate-500">Compose a notification and verify how users will see it.</p>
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
                  <label className="text-2xs font-bold text-slate-600">
                    Title <span className="text-emergency">*</span>
                  </label>
                  <span className="text-2xs text-slate-400">{formData.title.length}/80</span>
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
                  <p className="text-2xs font-medium text-emergency">Title is required.</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-2xs font-bold text-slate-600">Notification Type</label>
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
                          "h-9 px-3 border rounded-xl text-2xs font-bold transition-all flex items-center justify-center gap-1.5",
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
                  <label className="text-2xs font-bold text-slate-600">
                    Message <span className="text-emergency">*</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowLinkInput(prev => !prev)}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1 rounded-lg text-2xs font-bold transition-colors",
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
                    <Button
                      type="button"
                      onClick={insertLink}
                      variant="primary" className="h-8 px-3 rounded-lg text-2xs hover:brightness-110"
                    >
                      Insert
                    </Button>
                    <button
                      type="button"
                      onClick={() => { setShowLinkInput(false); setLinkUrl(''); }}
                      className="h-8 px-2 text-slate-400 hover:text-slate-600 text-2xs font-semibold"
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
                  <p className="text-2xs font-medium text-emergency">Message is required.</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-2xs font-bold text-slate-600">Audience</label>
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
                          "h-10 border rounded-xl text-2xs font-bold transition-all px-2 truncate",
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
                  <label className="text-2xs font-bold text-slate-600">Expires At (Optional)</label>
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
                <span className="text-2xs font-bold text-slate-600 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-slate-400" />
                  Live Preview
                </span>
                <span className="text-2xs font-semibold text-slate-400">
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
                        "text-2xs font-bold px-2 py-0.5 rounded-full capitalize shrink-0",
                        formData.type === 'alert' ? "bg-emergency/10 text-emergency" :
                          formData.type === 'promotion' ? "bg-amber-100 text-amber-700" :
                            formData.type === 'system' ? "bg-slate-100 text-slate-700" :
                              "bg-primary/10 text-primary"
                      )}>
                        {formData.type}
                      </span>
                    </div>
                    <div
                      className="text-2xs font-medium text-slate-600 mt-1 leading-relaxed break-words [&_a]:text-primary [&_a]:underline hover:[&_a]:opacity-80"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(formData.message.trim() || 'Your broadcast message will appear here...') }}
                    />
                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-2xs text-slate-400">
                      <span>Just now</span>
                      {formData.expiresAt && (
                        <span>Expires {formatDate(formData.expiresAt)}</span>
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
            <Button
              type="submit"
              disabled={saving}
              variant="primary" className="px-5 h-9 text-xs shadow-xs hover:brightness-110 flex items-center gap-2"
            >
              {saving ? <RotateCcw className="w-3.5 h-3.5 animate-spin" /> : <Icons.Send className="w-3.5 h-3.5" />}
              {saving ? 'Sending...' : 'Send Broadcast'}
            </Button>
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
              className="flex items-center gap-1.5 h-8 px-3 bg-white border border-slate-200 rounded-xl font-bold text-2xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all"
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
                "px-3 h-8 rounded-xl border text-2xs font-bold transition-all flex items-center gap-1.5",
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
                    onClick={() => handleBulkState(true)}
                    className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-2xs font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkState(false)}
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
                        <Badge variant="neutral" className="text-2xs font-bold shrink-0">{n.target_type}</Badge>
                      </div>
                      <p className="text-2xs text-slate-500 mt-1 line-clamp-2">
                        {String(n.message || '').replace(/<[^>]*>/g, '')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                    <span className="text-2xs text-slate-400 font-medium">Sent: {formatDate(n.created_at)}</span>
                    <div className="flex items-center gap-1.5">
                      {showTrash ? (
                        <>
                          <Tooltip content="Restore broadcast">
                            <button
                              type="button"
                              aria-label={`Restore ${n.title}`}
                              onClick={() => handleRestore(n.id)}
                              className="p-2 bg-slate-50 text-success rounded-lg hover:bg-success/10 transition-all"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                          <Tooltip content="Delete permanently">
                            <button
                              type="button"
                              aria-label={`Permanently delete ${n.title}`}
                              disabled={deletingId === n.id}
                              onClick={() => handleDelete(n.id)}
                              className="p-2 bg-slate-50 text-emergency rounded-lg hover:bg-emergency/10 transition-all disabled:opacity-50"
                            >
                              {deletingId === n.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                            </button>
                          </Tooltip>
                        </>
                      ) : (
                        <>
                          <Tooltip content={n.is_active ? 'Active — click to deactivate' : 'Inactive — click to activate'}>
                            <VerifySwitch
                              checked={!!n.is_active}
                              onChange={() => toggleNotification(n.id, n.is_active)}
                              loading={togglingId === n.id}
                              label={n.is_active ? 'Active' : 'Inactive'}
                              title={n.is_active ? 'Deactivate' : 'Activate'}
                              color="primary"
                            />
                          </Tooltip>
                          <Tooltip content="Move to trash">
                            <button
                              type="button"
                              aria-label={`Move ${n.title} to trash`}
                              disabled={deletingId === n.id}
                              onClick={() => handleDelete(n.id)}
                              className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all disabled:opacity-50"
                            >
                              {deletingId === n.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                            </button>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            }) : (
              <div className="col-span-full py-12">
                <EmptyState icon={Bell} title={showTrash ? 'Trash is empty.' : 'No broadcasts sent yet.'} />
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
                  <th className="px-3 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Message</th>
                  <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Target</th>
                  <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Dates</th>
                  <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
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
                            <p className="text-2xs text-slate-500 mt-0.5 line-clamp-1">
                              {String(n.message || '').replace(/<[^>]*>/g, '')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral" className="text-2xs font-bold">{n.target_type}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-2xs text-slate-500 space-y-0.5">
                          <p>Sent: {formatDate(n.created_at)}</p>
                          {n.expires_at && <p className="text-emergency">Expires: {formatDate(n.expires_at)}</p>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {showTrash ? (
                          <Badge variant="emergency" className="text-2xs font-bold">Trashed</Badge>
                        ) : (
                          <Tooltip content={n.is_active ? 'Active — click to deactivate' : 'Inactive — click to activate'}>
                            <VerifySwitch
                              checked={!!n.is_active}
                              onChange={() => toggleNotification(n.id, n.is_active)}
                              loading={togglingId === n.id}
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
                                  className="p-2 bg-slate-50 text-success rounded-lg hover:bg-success/10 transition-all"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip content="Delete permanently" side="left">
                                <button
                                  type="button"
                                  aria-label={`Permanently delete ${n.title}`}
                                  disabled={deletingId === n.id}
                                  onClick={() => handleDelete(n.id)}
                                  className="p-2 bg-slate-50 text-emergency rounded-lg hover:bg-emergency/10 transition-all disabled:opacity-50"
                                >
                                  {deletingId === n.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                </button>
                              </Tooltip>
                            </>
                          ) : (
                            <Tooltip content="Move to trash" side="left">
                              <button
                                type="button"
                                aria-label={`Move ${n.title} to trash`}
                                disabled={deletingId === n.id}
                                onClick={() => handleDelete(n.id)}
                                className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all disabled:opacity-50"
                              >
                                {deletingId === n.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                              </button>
                            </Tooltip>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={6} className="px-6 py-12">
                      <EmptyState icon={Bell} title={showTrash ? 'Trash is empty.' : 'No broadcasts sent yet.'} />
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

export { NotificationManager };
