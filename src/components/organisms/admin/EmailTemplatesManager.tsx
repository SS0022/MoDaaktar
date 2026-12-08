/**
 * EmailTemplatesManager — email template editor with variable placeholders and preview.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Pencil, Save, X } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

function EmailTemplatesManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [editingTemplate, setEditingTemplate] = useState<any>(null);

  const defaultTemplates = [
    {
      id: 'welcome_mail',
      name: 'Beneficiary Welcome Mail',
      subject: 'Welcome to [OrgName] - Let\'s get started!',
      body: 'Hi {{name}},\n\nWelcome to [OrgName]. Your patient/beneficiary account has been created successfully.\n\nYou can now sign in with your mobile number via OTP and book verified doctors, clinics, and diagnostic services near you.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to new beneficiaries upon website registration.'
    },
    {
      id: 'caregiver_welcome_mail',
      name: 'Caregiver Registration Mail',
      subject: 'Welcome to [OrgName] - Registration Received!',
      body: 'Hello {{name}},\n\nThank you for registering as a {{type}} on [OrgName]. Our team is reviewing your profile and documents.\n\nOnce verified, your profile will be visible to patients in your area. You can sign in anytime using your registered mobile number via OTP.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to new caregivers/facilities upon website registration.'
    },
    {
      id: 'verified_mail',
      name: 'Caregiver Verified Mail',
      subject: 'Profile Verified - [OrgName]',
      body: 'Hello {{name}},\n\nYour profile has been successfully verified by our administration team. You are now a trusted provider in our network.\n\nKeep providing excellent care!\n\nBest,\n[OrgName] Verification Team',
      description: 'Sent when a caregiver is approved by admin.'
    },
    {
      id: 'booking_confirmation',
      name: 'Booking Confirmation',
      subject: 'Appointment Confirmed - [OrgName]',
      body: 'Hi {{name}},\n\nYour appointment with {{provider}} on {{date}} ({{slot}}) is confirmed.\n\nThank you for choosing [OrgName].\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to patients when an appointment booking is confirmed.'
    },
    {
      id: 'password_reset',
      name: 'Password Reset',
      subject: 'Reset Your Password',
      body: 'Hello {{name}},\n\nYou requested a password reset. Click the link below to set a new password:\n\n{{reset_link}}\n\nIf you didn\'t request this, please ignore this email.',
      description: 'Standard security mail for password recovery.'
    },
    {
      id: 'staff_invitation',
      name: 'Staff Invitation',
      subject: 'You have been added to [OrgName] - Admin Panel',
      body: 'Hello {{name}},\n\nAn account has been created for you on the [OrgName] admin panel.\n\nRole: {{role}}\nEmail: {{email}}\nTemporary password: {{password}}\n\nPlease sign in and change your password from your staff profile.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to new staff members when an admin creates their account.'
    },
    {
      id: 'staff_password_reset',
      name: 'Staff Password Reset',
      subject: 'Your Admin Panel Password Was Reset',
      body: 'Hello {{name}},\n\nYour admin panel password has been reset by an administrator.\n\nEmail: {{email}}\nTemporary password: {{password}}\n\nIf you did not expect this, contact your administrator immediately.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to staff when an admin resets their password.'
    },
    {
      id: 'staff_role_updated',
      name: 'Staff Role Updated',
      subject: 'Your Role Has Been Updated - [OrgName]',
      body: 'Hello {{name}},\n\nYour role on the [OrgName] admin panel has been updated to: {{role}}.\n\nYour access has changed accordingly. Sign in to review your new permissions.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to staff when their role or permissions change.'
    },
    {
      id: 'staff_deactivated',
      name: 'Staff Deactivated',
      subject: 'Your Admin Panel Access Has Been Deactivated',
      body: 'Hello {{name}},\n\nYour access to the [OrgName] admin panel has been deactivated by an administrator.\n\nIf you believe this is a mistake, please contact your administrator.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to staff when their account is deactivated.'
    }
  ];

  useEffect(() => {
    fetch('/api/email-templates')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && json.data && json.data.length > 0) {
          setTemplates(json.data);
        } else {
          setTemplates(defaultTemplates);
        }
        setLoading(false);
      })
      .catch(() => {
        setTemplates(defaultTemplates);
        setLoading(false);
      });
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/email-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingTemplate)
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.status === 'success') {
        setTemplates(prev => prev.map(t => t.id === editingTemplate.id ? editingTemplate : t));
        setEditingTemplate(null);
        showAlert('Success', 'Email template saved.', 'success');
      } else {
        showAlert('Error', json?.message || 'Failed to save the email template. Please try again.', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to save the email template. Please try again.', 'danger');
    }
    setSaving(false);
  };

  if (loading) return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-1/4"></div>
      <div className="h-4 bg-slate-200 rounded w-1/3"></div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-10">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} className="bg-white rounded-3xl p-6 h-48 border border-slate-100" />
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      <div>
        <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Email Templates</h2>
        <p className="text-slate-500 text-xs font-medium mt-0.5">Customize automated emails sent to users and providers.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.map(template => (
          <div key={template.id} className="bg-white rounded-2xl border border-slate-200/70 shadow-xs p-5 group transition-all hover:shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Mail className="w-4 h-4 text-primary" />
                </div>
                <h3 className="text-sm font-black text-slate-900">{template.name}</h3>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">{template.description}</p>
            </div>
            <button
              type="button"
              onClick={() => setEditingTemplate({ ...template })}
              className="w-full h-9 bg-transparent border border-primary/30 text-primary rounded-xl font-bold text-xs hover:bg-primary/5 hover:border-primary/50 transition-all flex items-center justify-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Template
            </button>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {editingTemplate && (
          <FocusTrap onClose={() => setEditingTemplate(null)}>
            <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setEditingTemplate(null)}
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
              >
                <form onSubmit={handleSave} className="flex flex-col max-h-[90vh]">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                    <div>
                      <h3 className="text-base font-black text-slate-900">Edit Email Template</h3>
                      <p className="text-2xs font-semibold text-slate-400">{editingTemplate.name}</p>
                    </div>
                    <button type="button" aria-label="Close modal" onClick={() => setEditingTemplate(null)} className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 transition-all flex items-center justify-center">
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 p-6 overflow-y-auto custom-scrollbar space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-2xs font-bold text-slate-500">Email Subject</label>
                      <input
                        type="text"
                        required
                        value={editingTemplate.subject || ''}
                        onChange={e => setEditingTemplate({ ...editingTemplate, subject: e.target.value })}
                        className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/15"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-2xs font-bold text-slate-500">Email Body (HTML Supported)</label>
                        <span className="text-2xs font-semibold text-primary">Tokens: {'{{name}}, {{date}}, {{time}}, {{otp}}'}</span>
                      </div>
                      <textarea
                        required value={editingTemplate.body}
                        onChange={e => setEditingTemplate({ ...editingTemplate, body: e.target.value })}
                        className="w-full h-56 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all resize-none"
                      />
                    </div>
                  </div>

                  <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0 flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingTemplate(null)} className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50">
                      Cancel
                    </button>
                    <Button
                      type="submit" disabled={saving}
                      variant="primary" className="px-5 h-9 text-xs flex items-center justify-center gap-2"
                    >
                      {saving ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save Template
                    </Button>
                  </div>
                </form>
              </motion.div>
            </div>
          </FocusTrap>
        )}
      </AnimatePresence>
    </div>
  );
}

export { EmailTemplatesManager };
