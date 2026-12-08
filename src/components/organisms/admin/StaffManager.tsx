/**
 * StaffManager — admin staff accounts: create, edit, reset password,
 * activate/deactivate and remove. Roles are managed in RolesManager.
 */
import { useState, useEffect, useMemo, FormEvent, ChangeEvent } from 'react';
import { Pencil, Save, X, Search, UserPlus, KeyRound, Power, Trash2, Mail } from 'lucide-react';
import { cn, formatDate } from '@/src/lib/utils';
import { Badge, EmptyState } from '@/src/components/atoms/Components';
import { handleAdminUnauthorized, ITEMS_PER_PAGE, Pagination } from './shared';
import { PERMISSION_CATALOG_FALLBACK } from './permissions';

interface StaffManagerProps {
  showConfirm: (title: string, message: string, onConfirm: () => void, type?: 'danger' | 'info') => void;
  showAlert: (title: string, message: string, type?: 'success' | 'info' | 'danger') => void;
  myEmail: string;
  canManage: boolean;
}

const emptyForm = {
  id: 0, name: '', email: '', password: '', role_id: '',
  phone: '', designation: '', department: '', joined_on: '', address: '', photo: '',
};

export default function StaffManager({ showConfirm, showAlert, myEmail, canManage }: StaffManagerProps) {
  const [staff, setStaff] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [resetTarget, setResetTarget] = useState<any>(null);
  const [resetPassword, setResetPassword] = useState('');

  const fetchStaff = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/staff');
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const json = await res.json();
      if (json.status === 'success') {
        setStaff(json.data || []);
        setRoles(json.roles || []);
      } else {
        setError(json.message || 'Failed to load staff');
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load staff');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStaff(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((s) =>
      [s.name, s.email, s.role_name, s.designation, s.department].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [staff, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paged = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const openAdd = () => { setForm({ ...emptyForm }); setShowForm(true); };
  const openEdit = (s: any) => {
    setForm({
      id: s.id, name: s.name || '', email: s.email || '', password: '',
      role_id: s.role_id ? String(s.role_id) : '',
      phone: s.phone || '', designation: s.designation || '', department: s.department || '',
      joined_on: s.joined_on ? String(s.joined_on).slice(0, 10) : '', address: s.address || '',
      photo: s.photo || '',
    });
    setShowForm(true);
  };

  const handleFormChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handlePhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showAlert('Image Too Large', 'Please pick an image under 2 MB.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((prev) => ({ ...prev, photo: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = form.id > 0;
      const body: any = {
        name: form.name, email: form.email, role_id: form.role_id || null,
        phone: form.phone || null, designation: form.designation || null,
        department: form.department || null, joined_on: form.joined_on || null,
        address: form.address || null, photo: form.photo || null,
      };
      if (!isEdit) body.password = form.password;
      const res = await fetch(isEdit ? `/api/admin/staff/${form.id}` : '/api/admin/staff', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const json = await res.json();
      if (json.status === 'success') {
        showAlert(isEdit ? 'Staff Updated' : 'Staff Added', isEdit ? 'The staff account has been updated.' : 'The staff account was created and an invitation email is on its way.', 'success');
        setShowForm(false);
        fetchStaff();
      } else {
        showAlert('Error', json.message || 'Something went wrong.', 'danger');
      }
    } catch (e: any) {
      showAlert('Error', e.message || 'Something went wrong.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = (s: any) => {
    const next = !s.is_active;
    showConfirm(
      next ? 'Activate Staff' : 'Deactivate Staff',
      next
        ? `${s.name || s.email} will regain access to the admin panel.`
        : `${s.name || s.email} will immediately lose access to the admin panel.`,
      async () => {
        const res = await fetch(`/api/admin/staff/${s.id}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_active: next }),
        });
        if (res.status === 401) { handleAdminUnauthorized(); return; }
        const json = await res.json();
        if (json.status === 'success') {
          showAlert(next ? 'Staff Activated' : 'Staff Deactivated', json.message || 'Done.', next ? 'success' : 'info');
          fetchStaff();
        } else {
          showAlert('Error', json.message || 'Something went wrong.', 'danger');
        }
      },
      next ? 'info' : 'danger'
    );
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/staff/${resetTarget.id}/reset-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: resetPassword || undefined }),
      });
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const json = await res.json();
      if (json.status === 'success') {
        showAlert('Password Reset', 'The new password has been set and emailed to the staff member.', 'success');
        setResetTarget(null);
        setResetPassword('');
      } else {
        showAlert('Error', json.message || 'Something went wrong.', 'danger');
      }
    } catch (e: any) {
      showAlert('Error', e.message || 'Something went wrong.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const removeStaff = (s: any) => {
    showConfirm(
      'Remove Staff',
      `This permanently deletes ${s.name || s.email} and their profile. This cannot be undone.`,
      async () => {
        const res = await fetch(`/api/admin/staff/${s.id}`, { method: 'DELETE' });
        if (res.status === 401) { handleAdminUnauthorized(); return; }
        const json = await res.json();
        if (json.status === 'success') {
          showAlert('Staff Removed', 'The staff account has been deleted.', 'success');
          fetchStaff();
        } else {
          showAlert('Error', json.message || 'Something went wrong.', 'danger');
        }
      }
    );
  };

  const genPassword = () => {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < 10; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    setResetPassword(out + '!7');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight">Staff Management</h2>
          <p className="text-xs font-medium text-slate-500 mt-0.5">Admin accounts, roles and access to this panel.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search staff..."
              className="h-9 w-52 pl-9 pr-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="h-9 px-4 inline-flex items-center gap-1.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary/90 transition-all active:scale-95 shadow-xs"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add Staff
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3">
          {[...Array(3)].map((_, i) => <div key={i} className="h-16 bg-slate-100 rounded-2xl animate-pulse" />)}
        </div>
      ) : error ? (
        <div className="p-4 rounded-2xl bg-emergency/5 border border-emergency/20 text-xs font-bold text-emergency">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center min-h-[30vh] text-center">
          <EmptyState icon={UserPlus} title="No staff found" description={search ? 'No staff match your search.' : 'Add your first staff member to get started.'} />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100">
                  {['Staff', 'Role', 'Contact', 'Joined', 'Status', 'Actions'].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-2xs font-black uppercase tracking-wider text-slate-400">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map((s) => {
                  const isSelf = String(s.email || '').toLowerCase() === String(myEmail || '').toLowerCase();
                  return (
                    <tr key={s.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xs font-black shrink-0 overflow-hidden">
                            {s.photo ? <img src={s.photo} alt={s.name} className="w-full h-full object-cover" /> : (s.name || '?').slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {s.name || 'Unnamed'}
                              {isSelf && <span className="ml-1.5 text-2xs font-black text-primary">(you)</span>}
                            </p>
                            <p className="text-2xs font-medium text-slate-500 truncate">{s.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={s.role_name === 'Super Admin' ? 'emergency' : 'primary'}>{s.role_name || 'Super Admin'}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-slate-700">{s.phone || '—'}</p>
                        <p className="text-2xs font-medium text-slate-400">{s.designation || s.department || ''}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-600">{s.joined_on ? formatDate(s.joined_on) : '—'}</td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-bold', s.is_active ? 'bg-success/10 text-success' : 'bg-slate-100 text-slate-400')}>
                          <span className={cn('w-1.5 h-1.5 rounded-full', s.is_active ? 'bg-success' : 'bg-slate-300')} />
                          {s.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {canManage ? (
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => openEdit(s)} aria-label="Edit" className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-all"><Pencil className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => { setResetTarget(s); setResetPassword(''); }} aria-label="Reset password" className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-all"><KeyRound className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => toggleActive(s)} disabled={isSelf} aria-label={s.is_active ? 'Deactivate' : 'Activate'} className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-all disabled:opacity-30 disabled:pointer-events-none"><Power className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => removeStaff(s)} disabled={isSelf} aria-label="Delete" className="p-1.5 rounded-lg text-slate-400 hover:text-emergency hover:bg-emergency/10 transition-all disabled:opacity-30 disabled:pointer-events-none"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <span className="text-2xs font-bold text-slate-300">View only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && <Pagination currentPage={page} totalItems={filtered.length} onPageChange={setPage} />}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200" onClick={() => setShowForm(false)}>
          <form onSubmit={handleSave} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-lg max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">{form.id ? 'Edit Staff' : 'Add Staff'}</h3>
                <p className="text-2xs font-medium text-slate-500 mt-0.5">{form.id ? 'Update the account details and profile.' : 'An invitation email with the password will be sent.'}</p>
              </div>
              <button type="button" onClick={() => setShowForm(false)} aria-label="Close" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 transition-all"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Photo</label>
                <div className="flex items-center gap-2">
                  <label className="h-9 px-3 inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer">
                    Choose image
                    <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                  </label>
                  {form.photo && (
                    <button type="button" onClick={() => setForm((p) => ({ ...p, photo: '' }))} aria-label="Remove photo" className="p-1.5 rounded-lg text-slate-400 hover:text-emergency hover:bg-emergency/10 transition-all"><X className="w-3.5 h-3.5" /></button>
                  )}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Name *</label>
                <input name="name" required value={form.name} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Email *</label>
                <input name="email" type="email" required value={form.email} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
              </div>
              {!form.id && (
                <div className="sm:col-span-2">
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Temporary Password *</label>
                  <input name="password" type="text" required minLength={6} value={form.password} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                </div>
              )}
              <div>
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Role</label>
                <select name="role_id" value={form.role_id} onChange={handleFormChange} className="w-full h-9 px-2 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all">
                  <option value="">Super Admin (full access)</option>
                  {roles.filter((r) => r.name !== 'Super Admin').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Phone</label>
                <input name="phone" value={form.phone} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
              </div>
              <div>
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Designation</label>
                <input name="designation" value={form.designation} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
              </div>
              <div>
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Department</label>
                <input name="department" value={form.department} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
              </div>
              <div>
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Joined On</label>
                <input name="joined_on" type="date" value={form.joined_on} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Address</label>
                <textarea name="address" rows={2} value={form.address} onChange={handleFormChange} className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none" />
              </div>
            </div>
            <div className="px-5 py-3.5 flex items-center justify-end gap-2 bg-slate-50/70 border-t border-slate-100 sticky bottom-0">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-100 transition-all">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 h-9 inline-flex items-center gap-1.5 bg-primary text-white rounded-xl font-bold text-xs hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50">
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Staff'}
              </button>
            </div>
          </form>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200" onClick={() => setResetTarget(null)}>
          <form onSubmit={handleResetPassword} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-sm animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 tracking-tight">Reset Password</h3>
              <p className="text-2xs font-medium text-slate-500 mt-0.5">Set a new password for {resetTarget.name || resetTarget.email}. Leave empty to auto-generate one. It will be emailed to the staff member.</p>
            </div>
            <div className="p-5 space-y-3">
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} placeholder="Auto-generate" className="w-full h-9 pl-9 pr-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
              </div>
              <button type="button" onClick={genPassword} className="text-2xs font-bold text-primary hover:underline">Generate a strong password</button>
            </div>
            <div className="px-5 py-3.5 flex items-center justify-end gap-2 bg-slate-50/70 border-t border-slate-100">
              <button type="button" onClick={() => setResetTarget(null)} className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-100 transition-all">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 h-9 bg-primary text-white rounded-xl font-bold text-xs hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50">{saving ? 'Resetting...' : 'Reset Password'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
