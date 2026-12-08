/**
 * RolesManager — role cards with a grouped permission matrix.
 * The 'Super Admin' role is locked: it always keeps '*' and cannot be
 * renamed or deleted.
 */
import { useState, useEffect, useMemo, FormEvent, ChangeEvent } from 'react';
import { Pencil, Save, X, Plus, Trash2, ShieldCheck, Lock } from 'lucide-react';
import { Badge, EmptyState } from '@/src/components/atoms/Components';
import { handleAdminUnauthorized } from './shared';
import { PERMISSION_CATALOG_FALLBACK, PERMISSION_LABELS } from './permissions';

interface RolesManagerProps {
  showConfirm: (title: string, message: string, onConfirm: () => void, type?: 'danger' | 'info') => void;
  showAlert: (title: string, message: string, type?: 'success' | 'info' | 'danger') => void;
}

const emptyForm = { id: 0, name: '', description: '', permissions: [] as string[] };

export default function RolesManager({ showConfirm, showAlert }: RolesManagerProps) {
  const [roles, setRoles] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<Record<string, string[]>>(PERMISSION_CATALOG_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);

  const fetchRoles = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/roles');
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const json = await res.json();
      if (json.status === 'success') {
        setRoles(json.data || []);
        if (json.permissionCatalog && Object.keys(json.permissionCatalog).length > 0) setCatalog(json.permissionCatalog);
      } else {
        setError(json.message || 'Failed to load roles');
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load roles');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRoles(); }, []);

  const openAdd = () => { setForm({ ...emptyForm }); setShowForm(true); };
  const openEdit = (r: any) => {
    let perms: string[] = [];
    try { perms = JSON.parse(r.permissions || '[]'); } catch { perms = []; }
    setForm({ id: r.id, name: r.name || '', description: r.description || '', permissions: perms });
    setShowForm(true);
  };

  const allPermissionKeys = useMemo(() => Object.values(catalog).flat(), [catalog]);
  const isWildcard = form.permissions.includes('*');

  const togglePerm = (perm: string) => {
    setForm((prev) => {
      if (perm === '*') {
        return prev.permissions.includes('*')
          ? { ...prev, permissions: [] }
          : { ...prev, permissions: ['*'] };
      }
      const withoutStar = prev.permissions.filter((p) => p !== '*');
      return prev.permissions.includes(perm)
        ? { ...prev, permissions: withoutStar.filter((p) => p !== perm) }
        : { ...prev, permissions: [...withoutStar, perm] };
    });
  };

  const toggleGroup = (group: string) => {
    const keys = catalog[group] || [];
    setForm((prev) => {
      const withoutStar = prev.permissions.filter((p) => p !== '*');
      const allSelected = keys.every((k) => withoutStar.includes(k));
      return {
        ...prev,
        permissions: allSelected
          ? withoutStar.filter((p) => !keys.includes(p))
          : Array.from(new Set([...withoutStar, ...keys])),
      };
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = form.id > 0;
      const res = await fetch(isEdit ? `/api/admin/roles/${form.id}` : '/api/admin/roles', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, description: form.description, permissions: form.permissions }),
      });
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const json = await res.json();
      if (json.status === 'success') {
        showAlert(isEdit ? 'Role Updated' : 'Role Created', 'The role has been saved.', 'success');
        setShowForm(false);
        fetchRoles();
      } else {
        showAlert('Error', json.message || 'Something went wrong.', 'danger');
      }
    } catch (e: any) {
      showAlert('Error', e.message || 'Something went wrong.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const removeRole = (r: any) => {
    showConfirm(
      'Delete Role',
      `This permanently deletes the "${r.name}" role. This cannot be undone.`,
      async () => {
        const res = await fetch(`/api/admin/roles/${r.id}`, { method: 'DELETE' });
        if (res.status === 401) { handleAdminUnauthorized(); return; }
        const json = await res.json();
        if (json.status === 'success') {
          showAlert('Role Deleted', 'The role has been deleted.', 'success');
          fetchRoles();
        } else {
          showAlert('Error', json.message || 'Something went wrong.', 'danger');
        }
      }
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight">Role &amp; Permission</h2>
          <p className="text-xs font-medium text-slate-500 mt-0.5">Define what each staff role can access in the admin panel.</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="h-9 px-4 inline-flex items-center gap-1.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary/90 transition-all active:scale-95 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" /> Add Role
        </button>
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[...Array(2)].map((_, i) => <div key={i} className="h-32 bg-slate-100 rounded-2xl animate-pulse" />)}
        </div>
      ) : error ? (
        <div className="p-4 rounded-2xl bg-emergency/5 border border-emergency/20 text-xs font-bold text-emergency">{error}</div>
      ) : roles.length === 0 ? (
        <div className="flex flex-col items-center justify-center min-h-[30vh] text-center">
          <EmptyState icon={ShieldCheck} title="No roles yet" description="Create a role to start assigning permissions." />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {roles.map((r) => {
            let perms: string[] = [];
            try { perms = JSON.parse(r.permissions || '[]'); } catch { perms = []; }
            const isSuper = r.name === 'Super Admin';
            return (
              <div key={r.id} className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-4 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={cnWrap(isSuper)}>
                      {isSuper ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-900 tracking-tight truncate">{r.name}</p>
                      <p className="text-2xs font-medium text-slate-400">{r.staff_count || 0} staff member{(r.staff_count || 0) === 1 ? '' : 's'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => openEdit(r)} aria-label="Edit role" className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-all"><Pencil className="w-3.5 h-3.5" /></button>
                    {!isSuper && (
                      <button type="button" onClick={() => removeRole(r)} aria-label="Delete role" className="p-1.5 rounded-lg text-slate-400 hover:text-emergency hover:bg-emergency/10 transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                </div>
                {r.description && <p className="text-2xs font-medium text-slate-500 leading-relaxed">{r.description}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {perms.includes('*') ? (
                    <Badge variant="emergency">Full access</Badge>
                  ) : perms.length === 0 ? (
                    <span className="text-2xs font-bold text-slate-300">No permissions</span>
                  ) : (
                    perms.map((p) => <Badge key={p} variant="primary">{PERMISSION_LABELS[p] || p}</Badge>)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200" onClick={() => setShowForm(false)}>
          <form onSubmit={handleSave} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-xl max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">{form.id ? 'Edit Role' : 'Add Role'}</h3>
                <p className="text-2xs font-medium text-slate-500 mt-0.5">Pick the permissions this role grants.</p>
              </div>
              <button type="button" onClick={() => setShowForm(false)} aria-label="Close" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 transition-all"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Role Name *</label>
                  <input required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                </div>
                <div>
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Description</label>
                  <input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={isWildcard} onChange={() => togglePerm('*')} className="w-4 h-4 accent-[var(--color-primary)]" />
                  <div>
                    <p className="text-xs font-black text-slate-900">Full access</p>
                    <p className="text-2xs font-medium text-slate-500">Grants every permission, including ones added later.</p>
                  </div>
                </label>
              </div>

              {!isWildcard && (
                <div className="space-y-2">
                  {Object.entries(catalog).map(([group, keys]) => {
                    const allSelected = keys.every((k) => form.permissions.includes(k));
                    return (
                      <div key={group} className="rounded-2xl border border-slate-200 p-3">
                        <button type="button" onClick={() => toggleGroup(group)} className="flex items-center justify-between w-full mb-2 group">
                          <p className="text-2xs font-black uppercase tracking-wider text-slate-500">{group}</p>
                          <span className="text-2xs font-bold text-primary group-hover:underline">{allSelected ? 'Unselect all' : 'Select all'}</span>
                        </button>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {keys.map((k) => (
                            <label key={k} className="flex items-center gap-2 cursor-pointer">
                              <input type="checkbox" checked={form.permissions.includes(k)} onChange={() => togglePerm(k)} className="w-3.5 h-3.5 accent-[var(--color-primary)]" />
                              <span className="text-xs font-semibold text-slate-700">{PERMISSION_LABELS[k] || k}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 flex items-center justify-between gap-2 bg-slate-50/70 border-t border-slate-100 sticky bottom-0">
              <p className="text-2xs font-bold text-slate-400">
                {isWildcard ? 'Full access granted' : `${form.permissions.length} of ${allPermissionKeys.length} permissions selected`}
              </p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowForm(false)} className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-100 transition-all">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 h-9 inline-flex items-center gap-1.5 bg-primary text-white rounded-xl font-bold text-xs hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50">
                  <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Role'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function cnWrap(isSuper: boolean) {
  return `w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isSuper ? 'bg-emergency/10 text-emergency' : 'bg-primary/10 text-primary'}`;
}
