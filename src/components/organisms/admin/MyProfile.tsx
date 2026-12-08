/**
 * MyProfile — self-service for the logged-in admin: edit their own staff
 * profile and change their own password. Visible to every admin regardless
 * of role permissions.
 */
import { useState, useEffect, ChangeEvent, FormEvent } from 'react';
import { Save, KeyRound, X, ShieldCheck } from 'lucide-react';
import { handleAdminUnauthorized } from './shared';

interface MyProfileProps {
  showAlert: (title: string, message: string, type?: 'success' | 'info' | 'danger') => void;
}

export default function MyProfile({ showAlert }: MyProfileProps) {
  const [me, setMe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', designation: '', department: '', address: '', photo: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    fetch('/api/admin/me')
      .then((res) => res.json())
      .then((j) => {
        if (j?.status === 'success' && j.data) {
          setMe(j.data);
          const p = j.data.profile || {};
          setForm({
            name: j.data.name || '', phone: p.phone || '', designation: p.designation || '',
            department: p.department || '', address: p.address || '', photo: p.photo || '',
          });
        } else if (j?.message) {
          setError(j.message);
        }
        setLoading(false);
      })
      .catch((e) => { setError(e.message || 'Failed to load profile'); setLoading(false); });
  }, []);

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

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/admin/me/profile', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name, phone: form.phone || null, designation: form.designation || null,
          department: form.department || null, address: form.address || null, photo: form.photo || null,
        }),
      });
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const j = await res.json();
      if (j.status === 'success') {
        showAlert('Profile Saved', 'Your profile has been updated.', 'success');
      } else {
        showAlert('Error', j.message || 'Something went wrong.', 'danger');
      }
    } catch (e: any) {
      showAlert('Error', e.message || 'Something went wrong.', 'danger');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pwd.next !== pwd.confirm) {
      showAlert('Password Mismatch', 'The new password and confirmation do not match.', 'danger');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await fetch('/api/admin/me/change-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: pwd.current, new_password: pwd.next }),
      });
      if (res.status === 401) { handleAdminUnauthorized(); return; }
      const j = await res.json();
      if (j.status === 'success') {
        showAlert('Password Changed', 'Your password has been updated. Use it the next time you sign in.', 'success');
        setPwd({ current: '', next: '', confirm: '' });
      } else {
        showAlert('Error', j.message || 'Something went wrong.', 'danger');
      }
    } catch (e: any) {
      showAlert('Error', e.message || 'Something went wrong.', 'danger');
    } finally {
      setSavingPwd(false);
    }
  };

  if (loading) {
    return <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />;
  }
  if (error || !me) {
    return <div className="p-4 rounded-2xl bg-emergency/5 border border-emergency/20 text-xs font-bold text-emergency">{error || 'Failed to load profile'}</div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-900 tracking-tight">My Profile</h2>
        <p className="text-xs font-medium text-slate-500 mt-0.5">Your account details and password. Signed in as {me.email}.</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2 items-start">
        <form onSubmit={saveProfile} className="bg-white rounded-2xl border border-slate-200/70 shadow-xs">
          <div className="p-5 border-b border-slate-100 flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-base font-black shrink-0 overflow-hidden">
              {form.photo ? <img src={form.photo} alt={me.name} className="w-full h-full object-cover" /> : (me.name || '?').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-black text-slate-900 tracking-tight truncate">{me.name || 'Unnamed'}</p>
              <p className="text-2xs font-medium text-slate-500 truncate">{me.email} · {me.role || 'Staff'}</p>
            </div>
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
            <div>
              <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Name</label>
              <input name="name" value={form.name} onChange={handleFormChange} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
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
            <div className="sm:col-span-2">
              <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Address</label>
              <textarea name="address" rows={2} value={form.address} onChange={handleFormChange} className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none" />
            </div>
          </div>
          <div className="px-5 py-3.5 flex items-center justify-end bg-slate-50/70 border-t border-slate-100 rounded-b-2xl">
            <button type="submit" disabled={savingProfile} className="h-9 px-4 inline-flex items-center gap-1.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        <form onSubmit={changePassword} className="bg-white rounded-2xl border border-slate-200/70 shadow-xs">
          <div className="p-5 border-b border-slate-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5" /></div>
            <div>
              <p className="text-sm font-black text-slate-900 tracking-tight">Change Password</p>
              <p className="text-2xs font-medium text-slate-500">You'll need your current password.</p>
            </div>
          </div>
          <div className="p-5 space-y-3">
            <div>
              <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Current Password</label>
              <input type="password" required autoComplete="current-password" value={pwd.current} onChange={(e) => setPwd((p) => ({ ...p, current: e.target.value }))} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
            </div>
            <div>
              <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">New Password</label>
              <input type="password" required minLength={6} autoComplete="new-password" value={pwd.next} onChange={(e) => setPwd((p) => ({ ...p, next: e.target.value }))} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
            </div>
            <div>
              <label className="block text-2xs font-black uppercase tracking-wider text-slate-400 mb-1">Confirm New Password</label>
              <input type="password" required minLength={6} autoComplete="new-password" value={pwd.confirm} onChange={(e) => setPwd((p) => ({ ...p, confirm: e.target.value }))} className="w-full h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
            </div>
          </div>
          <div className="px-5 py-3.5 flex items-center justify-end bg-slate-50/70 border-t border-slate-100 rounded-b-2xl">
            <button type="submit" disabled={savingPwd} className="h-9 px-4 inline-flex items-center gap-1.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50">
              <KeyRound className="w-3.5 h-3.5" /> {savingPwd ? 'Updating...' : 'Change Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
