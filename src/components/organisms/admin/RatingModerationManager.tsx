/**
 * RatingModerationManager — caregiver rating moderation queue.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { Pencil, RotateCcw, Save, Trash2, X } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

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
                'px-3 h-9 text-2xs font-bold capitalize transition-colors',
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
                  <tr><td colSpan={7} className="px-4 py-8"><EmptyState title="No ratings found for this filter." /></td></tr>
                )}
                {rows.map((row: any) => {
                  const eligible = Number(row.booking_count) > 0 || Number(row.contact_count) > 0;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-slate-800">{row.caregiver_name || `Caregiver #${row.caregiver_id}`}</p>
                        <p className="text-2xs font-semibold text-slate-400">{row.caregiver_type}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-700">{row.beneficiary_name?.trim() || `Beneficiary #${row.beneficiary_id}`}</p>
                        <p className="text-2xs font-semibold text-slate-400">{row.beneficiary_mobile || ''}</p>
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
                          'inline-flex px-2 py-0.5 rounded-full text-2xs font-bold',
                          eligible ? 'bg-success/10 text-success' : 'bg-amber-50 text-amber-700'
                        )}>
                          {eligible ? 'Called / Booked' : 'No contact'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={row.is_approved ? 'success' : 'neutral'}>
                          {row.is_approved ? 'Approved' : 'Pending'}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => toggleApproval(row)}
                            className={cn(
                              'px-2.5 h-7 rounded-lg text-2xs font-bold transition-colors',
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
        <FocusTrap onClose={() => setEditing(null)}>
        <div className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={() => setEditing(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">Edit Rating</h3>
              <button onClick={() => setEditing(null)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-2xs font-semibold text-slate-500">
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
              <Button
                onClick={saveEdit}
                disabled={saving || editRating < 1}
                variant="primary" className="flex-1 h-10 text-xs flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Changes'}
              </Button>
              <button onClick={() => setEditing(null)} className="px-4 h-10 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">
                Cancel
              </button>
            </div>
          </div>
        </div>
        </FocusTrap>
      )}
    </div>
  );
}

export { RatingModerationManager };
