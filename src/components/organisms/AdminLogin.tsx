import React, { useState } from 'react';
import { BrandAssetImage, Button } from '@/src/components/atoms/Components';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useOrg } from '@/src/contexts/OrgContext';

export default function AdminLogin() {
  const { settings } = useOrg();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (data.success) {
        // Session rides the httpOnly `admin_session` cookie — the raw token is
        // deliberately NOT stored in localStorage (XSS would read it).
        localStorage.setItem('admin_email', data.user.email);
        navigate('/admin/verify');
      } else {
        setError(data.message || 'Invalid credentials');
      }
    } catch (err: any) {
      console.error(err);
      setError('Connection to auth server failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 flex flex-col items-center justify-center min-h-screen bg-slate-50 relative overflow-hidden">
      {/* Background accents */}
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-emergency to-success" />
      <div className="absolute -top-24 -left-24 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
      <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-success/5 rounded-full blur-3xl" />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white rounded-3xl shadow-2xl shadow-slate-200/60 border border-slate-200/50 p-10 md:p-12">
          {settings?.admin_logo ? (
            <BrandAssetImage
              src={settings.admin_logo}
              alt="Logo"
              className="w-20 h-20 object-contain rounded-3xl mx-auto mb-10 shadow-xl shadow-slate-900/10"
            />
          ) : (
            <div className="w-20 h-20 bg-slate-900 rounded-3xl flex items-center justify-center mb-10 mx-auto shadow-xl shadow-slate-900/20 rotate-3">
              <ShieldAlert className="w-10 h-10 text-white" />
            </div>
          )}

          <div className="text-center mb-10">
            <h1 className="text-3xl font-black text-slate-900 tracking-tighter italic">{settings?.org_name || 'MoDaaktar'} Access</h1>
            <p className="text-slate-400 text-2xs font-bold uppercase tracking-[0.3em] mt-2">Security Verification Required</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-8">
            <div className="space-y-3">
              <label className="block text-2xs font-bold text-slate-500 uppercase tracking-widest pl-1">Superadmin Identity <span className="text-emergency">*</span></label>
              <div className="relative">
                <input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@modaaktar.com" 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary transition-all font-bold text-sm text-slate-700"
                  required
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="block text-2xs font-bold text-slate-500 uppercase tracking-widest pl-1">Pass-Key Signature <span className="text-emergency">*</span></label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••" 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary transition-all font-bold text-sm text-slate-700"
                required
              />
            </div>
            
            <Button
              fullWidth
              type="submit"
              loading={loading}
              variant="primary"
              className="h-16 text-2xs font-bold uppercase tracking-[0.3em] rounded-2xl shadow-xl shadow-primary/20 transition-all active:scale-[0.98]"
            >
              Verify Credentials <ArrowRight className="w-4 h-4 ml-3" />
            </Button>
          </form>

          {error && (
            <div className="mt-10 p-5 bg-emergency/5 border border-emergency/20 rounded-2xl animate-shake">
              <p className="text-emergency text-2xs font-bold uppercase tracking-wider text-center leading-relaxed italic">{error}</p>
            </div>
          )}
        </div>

        <div className="mt-12 text-center px-12">
          <p className="text-2xs font-bold text-slate-400 leading-relaxed italic opacity-60">
            Internal administrative surface for MoDaaktar Odisha. All access events are cryptographically logged for audit.
          </p>
        </div>
      </div>
    </div>
  );
}
