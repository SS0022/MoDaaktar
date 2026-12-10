/**
 * SMTPSettingsManager — SMTP configuration, credentials and test connection.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { AlertCircle, CheckCircle2, Mail, RotateCcw, Server, Zap } from 'lucide-react';
import { Lock } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

function SMTPSettingsManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [data, setData] = useState<any>({
    host: '', port: 587, username: '', password: '', encryption: 'TLS', from_name: '', from_email: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  useEffect(() => {
    fetch('/api/smtp-settings')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && json.data) setData(json.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // The server never returns the stored password; only send a new one
      // when the admin actually typed one, so saving never wipes it.
      const { password, ...rest } = data;
      const payload = String(password || '').trim() ? data : rest;
      const res = await fetch('/api/smtp-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if ((await res.json()).status === 'success') {
        showAlert('Success', 'SMTP settings saved.', 'success');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to save SMTP settings.', 'danger');
    }
    setSaving(false);
  };

  const handleTestConnection = async () => {
    if (!String(data.host || '').trim() || !data.port) {
      setTestResult({ ok: false, message: 'Enter SMTP Host and Port before testing.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/smtp-settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, testEmail })
      });
      const json = await res.json();
      if (json.status === 'success') {
        setTestResult({ ok: true, message: json.message || 'SMTP connection verified.' });
      } else {
        setTestResult({ ok: false, message: json.message || 'SMTP connection failed.' });
      }
    } catch (e) {
      console.error(e);
      setTestResult({ ok: false, message: 'Network error while testing SMTP connection.' });
    } finally {
      setTesting(false);
    }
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
      <div>
        <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">SMTP Settings</h2>
        <p className="text-slate-500 text-xs font-medium mt-0.5">Configure outgoing email server and sender details.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-4 max-w-3xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-2xs font-bold text-slate-500">SMTP Host <span className="text-emergency">*</span></label>
            <input
              type="text" required value={data.host || ''}
              onChange={e => setData({ ...data, host: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 font-mono"
              placeholder="smtp.example.com"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-2xs font-bold text-slate-500">SMTP Port <span className="text-emergency">*</span></label>
            <input
              type="number" required value={data.port ?? ''}
              onChange={e => setData({ ...data, port: parseInt(e.target.value, 10) || 0 })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-2xs font-bold text-slate-500">Username / Email</label>
            <input
              type="text" value={data.username || ''}
              onChange={e => setData({ ...data, username: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-2xs font-bold text-slate-500">Password</label>
            <div className="relative">
              <input
                type="password" value={data.password || ''}
                onChange={e => setData({ ...data, password: e.target.value })}
                className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 pr-9 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-2xs font-bold text-slate-500">Encryption</label>
            <select
              value={data.encryption || ''}
              onChange={e => setData({ ...data, encryption: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="none">None</option>
              <option value="SSL">SSL</option>
              <option value="TLS">TLS</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-2xs font-bold text-slate-500">Sender Name</label>
            <input
              type="text" value={data.from_name || ''}
              onChange={e => setData({ ...data, from_name: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700"
            />
          </div>
          <div className="md:col-span-2 space-y-1.5">
            <label className="text-2xs font-bold text-slate-500">Sender Email</label>
            <input
              type="email" value={data.from_email || ''}
              pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$"
              onChange={e => setData({ ...data, from_email: e.target.value })}
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700"
            />
          </div>
        </div>

        {/* Test Connection Strip */}
        <div className="p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="email"
                value={testEmail}
                onChange={e => setTestEmail(e.target.value)}
                placeholder="Optional: recipient email to send a test message"
                className="w-full h-9 bg-white border border-slate-200 rounded-lg pl-9 pr-3 text-xs font-medium text-slate-700 focus:outline-none focus:border-primary"
              />
            </div>
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="h-9 px-4 bg-white border border-primary/30 text-primary rounded-lg font-bold text-xs hover:bg-primary/5 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              {testing ? <RotateCcw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
          {testResult && (
            <div className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border",
              testResult.ok
                ? "bg-success/10 border-success/25 text-success"
                : "bg-emergency/10 border-emergency/25 text-emergency"
            )}>
              {testResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        <Button
          type="submit" disabled={saving}
          variant="primary" className="px-6 h-10 text-xs flex items-center justify-center gap-2"
        >
          {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Server className="w-3.5 h-3.5" />}
          {saving ? 'Saving...' : 'Save SMTP Settings'}
        </Button>
      </form>
    </div>
  );
}

export { SMTPSettingsManager };
