/**
 * StaffProfileManager — extended profile editor for staff members:
 * phone, designation, department, joined date, address and photo.
 */
import { useState, useEffect, ChangeEvent } from 'react';
import { Save, X, IdCard } from 'lucide-react';
import { EmptyState } from '@/src/components/atoms/Components';
import { handleAdminUnauthorized } from './shared';

interface StaffProfileManagerProps {
  showConfirm: (title: string, message: string, onConfirm: () => void, type?: 'danger' | 'info') => void;
  showAlert: (title: string, message: string, type?: 'success' | 'info' | 'danger') => void;
  canManage: boolean;
}

const emptyForm = {
  phone: '', designation: '', department: '', joined_on: '', address: '', photo: '',
};

export default function StaffProfileManager({ showAlert, canManage }: StaffProfileManagerProps) {
  const [staff, setStaff] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const fetchStaff = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/staff');
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const json = await res.json();
      if (json.status === 'success') {
        setStaff(json.data || []);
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

  const selected = staff.find((s) => s.id === selectedId) || null;

  const selectStaff = (s: any) => {
    setSelectedId(s.id);
    setForm({
      phone: s.phone || '', designation: s.designation || '', department: s.department || '',
      joined_on: s.joined_on ? String(s.joined_on).slice(0, 10) : '', address: s.address || '',
      photo: s.photo || '',
    });
  };

  const handleFormChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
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

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/staff/${selected.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: form.phone || null, designation: form.designation || null,
          department: form.department || null, joined_on: form.joined_on || null,
          address: form.address || null, photo: form.photo || null,
        }),
      });
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const json = await res.json();
      if (json.status === 'success') {
        showAlert('Profile Saved', 'The staff profile has been updated.', 'success');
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

  const filtered = staff.filter((s) =>
    [s.name, s.email].some((v) => String(v || '').toLowerCase().includes(search.trim().toLowerCase()))
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-900 tracking-tight">Staff Profile</h2>
        <p className="text-xs font-medium text-slate-500 mt-0.5">Contact details, designation and photo for each staff member.</p>
      </div>

      {loading ? (
        <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
          <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
          <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-4 rounded-2xl bg-emergency/5 border border-emergency/20 text-xs font-bold text-emergency">{error}</div>
      ) : staff.length === 0 ? (
        <div className="flex flex-col items-center justify-center min-h-[30vh] text-center">
          <EmptyState icon={IdCard} title="No staff yet" description="Add staff members first to manage their profiles." />
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[280px_1fr] items-start">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-3 space-y-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search staff..."
              className="w-full h-9 px-3 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
            <div className="max-h-[60vh] overflow-y-auto custom-scrollbar space-y-1">
              {filtered.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectStaff(s)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-all ${selectedId === s.id ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-slate-50'}`}
                >
                  <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xs font-black shrink-0 overflow-hidden">
                    {s.photo ? <img src={s.photo} alt={s.name} className="w-full h-full object-cover" /> : (s.name || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{s.name || 'Unnamed'}</p>
                    <p className="text-2xs font-medium text-slate-500 truncate">{s.email}</p>
                  </div>
                </button>
              ))}
              {filtered.length === 0 && <p className="text-2xs font-bold text-slate-300 text-center py-4">No staff match your search.</p>}
            </div>
          </div>

          {selected ? (
            <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-base font-black shrink-0 overflow-hidden">
                    {form.photo ? <img src={form.photo} alt={selected.name} className="w-full h-full object-cover" /> : (selected.name || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 tracking-tight truncate">{selected.name || 'Unnamed'}</p>
                    <p className="text-2xs font-medium text-slate-500 truncate">{selected.email}</p>
                  </div>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="h-9 px-4 inline-flex items-center gap-1.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50 shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Profile'}
                  </button>
                )}
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Photo</label>
                  {canManage ? (
                    <div className="flex items-center gap-2">
                      <label className="h-9 px-3 inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer">
                        Choose image
                        <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                      </label>
                      {form.photo && (
                        <button type="button" onClick={() => setForm((p) => ({ ...p, photo: '' }))} aria-label="Remove photo" className="p-1.5 rounded-lg text-slate-400 hover:text-emergency hover:bg-emergency/10 transition-all"><X className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs font-medium text-slate-400">{form.photo ? 'Photo on file' : 'No photo'}</p>
                  )}
                </div>
                <div>
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Phone</label>
                  <input name="phone" value={form.phone} onChange={handleFormChange} disabled={!canManage} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:bg-slate-50 disabled:text-slate-500" />
                </div>
                <div>
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Designation</label>
                  <input name="designation" value={form.designation} onChange={handleFormChange} disabled={!canManage} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:bg-slate-50 disabled:text-slate-500" />
                </div>
                <div>
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Department</label>
                  <input name="department" value={form.department} onChange={handleFormChange} disabled={!canManage} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:bg-slate-50 disabled:text-slate-500" />
                </div>
                <div>
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Joined On</label>
                  <input name="joined_on" type="date" value={form.joined_on} onChange={handleFormChange} disabled={!canManage} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:bg-slate-50 disabled:text-slate-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Address</label>
                  <textarea name="address" rows={2} value={form.address} onChange={handleFormChange} disabled={!canManage} className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none disabled:bg-slate-50 disabled:text-slate-500" />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center min-h-[30vh] text-center">
              <EmptyState icon={IdCard} title="Select a staff member" description="Pick someone from the list to view and edit their profile." />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
